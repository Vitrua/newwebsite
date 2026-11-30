// Supporters pond: everyone who paid appears as a chick or turtle sticker; active members are big.
// Fed automatically by payment webhooks (Ko-fi, GitHub Sponsors, Polar) and by manual entries from /admin.
// A NEW supporter also gives every traveler a big speed boost and a "thank you" on the map.
import { thankSupporter } from './journey.js';
import { censor } from './profanity.js';
import { clean, firstTimeWebhook, json, safeEqual, sha256Hex, verifyStandardWebhook } from './util.js';

const STICKERS = [...Array.from({ length: 8 }, (_, i) => `chick-${i + 1}`), ...Array.from({ length: 8 }, (_, i) => `turtle-${i + 1}`)];
const stickerFor = (id) => STICKERS[(Math.imul(id, 2654435761) >>> 0) % STICKERS.length];
const FOREVER = 8.64e15; // "until cancelled"

const DAY = 864e5;
const GRACE = 2 * DAY; // renewals can arrive a bit late

async function upsert(db, s) {
  await db
    .prepare(
      `INSERT INTO supporters (source, external_id, name, show_name, first_at, last_payment_at, member_until)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(source, external_id) DO UPDATE SET
         name = COALESCE(excluded.name, supporters.name),
         show_name = MAX(supporters.show_name, excluded.show_name),
         last_payment_at = MAX(supporters.last_payment_at, excluded.last_payment_at),
         member_until = MAX(supporters.member_until, excluded.member_until)`,
    )
    .bind(s.source, s.externalId, s.name ? censor(clean(s.name, 40)) : null, s.showName ? 1 : 0, s.at, s.at, s.memberUntil ?? 0)
    .run();
  await bumpPond(db);
}

/** Any change to supporters bumps a version number, so cached pond pages are rebuilt. */
async function bumpPond(db) {
  await db.prepare("INSERT INTO counters (name, value) VALUES ('pond_version', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1").run();
}

const publicName = (s) => (s.showName && s.name ? censor(clean(s.name, 40)) : null);

// The pond is served in pages (big ones first) and cached in memory per version + hour,
// so thousands of supporters cost one tiny database read per request.
const PAGE_MAX = 500;
const pondCache = new Map();
export async function listSupporters(req, env) {
  const url = new URL(req.url);
  const limit = Math.min(PAGE_MAX, Math.max(1, Number(url.searchParams.get('limit')) || 300));
  const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
  const now = Date.now();
  const v = (await env.DB.prepare("SELECT value FROM counters WHERE name = 'pond_version'").first())?.value ?? 0;
  const key = `${v}:${Math.floor(now / 3600e3)}:${limit}:${offset}`; // hourly refresh catches expired memberships
  let body = pondCache.get(key);
  if (!body) {
    const [page, totals] = await Promise.all([
      env.DB.prepare('SELECT id, name, show_name, member_until, first_at FROM supporters WHERE hidden = 0 ORDER BY (member_until > ?) DESC, first_at, id LIMIT ? OFFSET ?')
        .bind(now, limit, offset)
        .all(),
      env.DB.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(member_until > ?), 0) AS big FROM supporters WHERE hidden = 0').bind(now).first(),
    ]);
    body = {
      total: totals.total,
      big: totals.big,
      offset,
      supporters: page.results.map((s) => ({ name: s.show_name && s.name ? s.name : null, kind: s.member_until > now ? 'big' : 'small', sticker: stickerFor(s.id), since: s.first_at })),
    };
    if (pondCache.size > 50) pondCache.clear();
    pondCache.set(key, body);
  }
  return json(body, 200, req, env, { 'Cache-Control': 'public, max-age=60' });
}

// ───────── Ko-fi ─────────
// Ko-fi POSTs form data with a `data` field holding JSON. Each membership payment extends membership 32 days.
export async function kofiWebhook(req, env) {
  const form = await req.formData().catch(() => null);
  let data;
  try {
    data = JSON.parse(form?.get('data') ?? '');
  } catch {
    return new Response('bad request', { status: 400 });
  }
  if (!env.KOFI_VERIFICATION_TOKEN || data.verification_token !== env.KOFI_VERIFICATION_TOKEN) return new Response('forbidden', { status: 403 });
  if (!(await firstTimeWebhook(env.DB, `kofi:${data.message_id || data.kofi_transaction_id}`))) return new Response('ok');
  const at = Date.parse(data.timestamp) || Date.now();
  const who = data.email ? await sha256Hex(`${env.VOTE_SALT || ''}|${String(data.email).toLowerCase()}`) : data.kofi_transaction_id;
  const sup = {
    source: 'kofi',
    externalId: who,
    name: data.from_name,
    showName: data.is_public === true,
    at,
    memberUntil: data.type === 'Subscription' ? at + 32 * DAY : 0,
  };
  await upsert(env.DB, sup);
  const renewal = data.type === 'Subscription' && data.is_first_subscription_payment === false;
  if (!renewal) await thankSupporter(env.DB, env, { name: publicName(sup), member: data.type === 'Subscription' });
  return new Response('ok');
}

// ───────── Polar ─────────
// Signed with Standard Webhooks. We use: order.paid (any payment), subscription.active/updated (membership
// period), subscription.revoked (membership ended).
export async function polarWebhook(req, env) {
  const body = await req.text();
  if (!(await verifyStandardWebhook(env.POLAR_WEBHOOK_SECRET, req.headers, body))) return new Response('forbidden', { status: 403 });
  if (!(await firstTimeWebhook(env.DB, `polar:${req.headers.get('webhook-id')}`))) return new Response('ok', { status: 202 });
  const evt = JSON.parse(body);
  const d = evt.data || {};
  const customer = d.customer || {};
  const externalId = customer.id || d.customer_id;
  if (!externalId) return new Response('ok', { status: 202 });
  const showName = d.custom_field_data?.show_name === true || d.metadata?.show_name === 'true' || d.metadata?.show_name === true;
  const now = Date.now();
  const periodEnd = (x) => (x?.current_period_end ? Date.parse(x.current_period_end) + GRACE : 0);

  if (evt.type === 'order.paid') {
    const sup = {
      source: 'polar',
      externalId,
      name: customer.name,
      showName,
      at: Date.parse(d.created_at) || now,
      memberUntil: d.subscription ? periodEnd(d.subscription) || now + 32 * DAY : d.subscription_id ? now + 32 * DAY : 0,
    };
    await upsert(env.DB, sup);
    if (d.billing_reason === 'purchase' || d.billing_reason === 'subscription_create') {
      await thankSupporter(env.DB, env, { name: publicName(sup), member: d.billing_reason === 'subscription_create' });
    }
  } else if (evt.type === 'subscription.active' || evt.type === 'subscription.updated' || evt.type === 'subscription.created') {
    if (['active', 'trialing'].includes(d.status)) {
      await upsert(env.DB, { source: 'polar', externalId, name: customer.name, showName, at: now, memberUntil: periodEnd(d) });
    }
  } else if (evt.type === 'subscription.revoked') {
    await env.DB.prepare("UPDATE supporters SET member_until = ? WHERE source = 'polar' AND external_id = ?").bind(now, externalId).run();
    await bumpPond(env.DB);
  }
  return new Response('ok', { status: 202 });
}

// ───────── GitHub Sponsors ─────────
// Sponsors dashboard → Webhooks. Signed with X-Hub-Signature-256 (HMAC-SHA256, hex).
// Monthly sponsors stay "big" until GitHub sends `cancelled`; one-time sponsors are small.
export async function githubWebhook(req, env) {
  const body = await req.text();
  const sig = req.headers.get('X-Hub-Signature-256') || '';
  if (!env.GITHUB_WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.GITHUB_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const expected = 'sha256=' + [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (!(await safeEqual(sig, expected))) return new Response('forbidden', { status: 403 });
  const event = req.headers.get('X-GitHub-Event');
  if (event === 'ping') return new Response('pong');
  if (event !== 'sponsorship') return new Response('ignored', { status: 202 });
  if (!(await firstTimeWebhook(env.DB, `github:${req.headers.get('X-GitHub-Delivery')}`))) return new Response('ok', { status: 202 });
  const p = JSON.parse(body);
  const sp = p.sponsorship || {};
  const sponsor = sp.sponsor || {};
  const externalId = String(sponsor.id ?? sponsor.login ?? '');
  if (!externalId) return new Response('ok', { status: 202 });
  const oneTime = sp.tier?.is_one_time === true;
  const now = Date.now();
  if (p.action === 'created') {
    const sup = { source: 'github', externalId, name: sponsor.name || sponsor.login, showName: sp.privacy_level === 'public', at: now, memberUntil: oneTime ? 0 : FOREVER };
    await upsert(env.DB, sup);
    await thankSupporter(env.DB, env, { name: publicName(sup), member: !oneTime });
  } else if (p.action === 'cancelled') {
    await env.DB.prepare("UPDATE supporters SET member_until = ? WHERE source = 'github' AND external_id = ?").bind(now, externalId).run();
    await bumpPond(env.DB);
  }
  return new Response('ok', { status: 202 });
}

// ───────── admin ─────────
export async function adminListSupporters(req, env) {
  const { results } = await env.DB.prepare('SELECT * FROM supporters ORDER BY last_payment_at DESC LIMIT 500').all();
  return json({ supporters: results }, 200, req, env);
}

/** Add a supporter by hand (e.g. GitHub Sponsors, bank transfer). months > 0 makes them a member (big duckling). */
export async function adminAddSupporter(req, env) {
  const b = await req.json().catch(() => ({}));
  const name = clean(b.name, 40);
  if (!name) return json({ error: 'Name required' }, 400, req, env);
  const now = Date.now();
  const months = Math.max(0, Math.min(999, Number(b.months) || 0));
  const sup = { source: 'manual', externalId: `${now}-${Math.random().toString(36).slice(2, 8)}`, name, showName: b.showName !== false, at: now, memberUntil: months >= 999 ? FOREVER : months ? now + months * 31 * DAY : 0 };
  await upsert(env.DB, sup);
  if (b.thank !== false) await thankSupporter(env.DB, env, { name: publicName(sup), member: months > 0 });
  return json({ ok: true }, 200, req, env);
}

export async function adminEditSupporter(req, env, id) {
  const b = await req.json().catch(() => ({}));
  const s = await env.DB.prepare('SELECT * FROM supporters WHERE id = ?').bind(id).first();
  if (!s) return json({ error: 'Not found' }, 404, req, env);
  if (b.delete === true) {
    await env.DB.prepare('DELETE FROM supporters WHERE id = ?').bind(id).run();
    await bumpPond(env.DB);
    return json({ ok: true }, 200, req, env);
  }
  await env.DB.prepare('UPDATE supporters SET name = ?, show_name = ?, hidden = ?, member_until = ? WHERE id = ?')
    .bind(
      b.name !== undefined ? clean(b.name, 40) || null : s.name,
      b.showName !== undefined ? (b.showName ? 1 : 0) : s.show_name,
      b.hidden !== undefined ? (b.hidden ? 1 : 0) : s.hidden,
      b.memberUntil !== undefined ? Number(b.memberUntil) || 0 : s.member_until,
      id,
    )
    .run();
  await bumpPond(env.DB);
  return json({ ok: true }, 200, req, env);
}
