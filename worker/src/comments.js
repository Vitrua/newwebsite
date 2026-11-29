// Guestbook: visitors leave a short message; each visible message gives the traveler a burst of speed.
import { boost } from './journey.js';
import { travelerById, TRAVELERS } from './travelers.js';
import { callerId, clean, json, verifyTurnstile } from './util.js';

const LINKS = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|top|ru|info|biz|link|click|shop|site|online|app)\b)/i;
const RATE_MINUTES = 10;

const out = (c) => ({ id: c.id, traveler: c.traveler, name: c.name, message: c.message, createdAt: c.created_at });

export async function listComments(req, env) {
  const url = new URL(req.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 30));
  const { results } = await env.DB.prepare("SELECT * FROM comments WHERE status = 'visible' ORDER BY created_at DESC LIMIT ?").bind(limit).all();
  return json({ comments: results.map(out) }, 200, req, env, { 'Cache-Control': 'public, max-age=20' });
}

export async function postComment(req, env) {
  const body = await req.json().catch(() => ({}));
  const name = clean(body.name, 24) || 'Anonymous duck';
  const message = clean(body.message, 200);
  const traveler = travelerById(body.traveler) ? body.traveler : TRAVELERS[0].id;
  if (message.length < 2) return json({ error: 'Write a little something first!' }, 400, req, env);
  if (LINKS.test(message) || LINKS.test(name)) return json({ error: 'Links are not allowed in the guestbook.' }, 400, req, env);
  if (!(await verifyTurnstile(body.turnstileToken, req, env))) return json({ error: 'Bot check failed, please try again.' }, 403, req, env);

  const author = await callerId(req, env, 'comment');
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT 1 FROM comments WHERE author = ? AND created_at > ?').bind(author, now - RATE_MINUTES * 60e3).first();
  if (recent) return json({ error: `Kugo is still out of breath! You can sign again in a few minutes.` }, 429, req, env);

  const moderated = env.COMMENTS_MODERATION === 'true';
  const status = moderated ? 'pending' : 'visible';
  const row = await env.DB.prepare('INSERT INTO comments (traveler, name, message, created_at, status, author) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
    .bind(traveler, name, message, now, status, author)
    .first();
  let boostedMs = 0;
  if (!moderated) {
    boostedMs = await boost(env.DB, env, traveler, now);
    await env.DB.prepare('UPDATE comments SET boosted = 1 WHERE id = ?').bind(row.id).run();
  }
  return json({ ok: true, pending: moderated, comment: out(row), boostedMinutes: Math.round(boostedMs / 60e3 * 10) / 10 }, 200, req, env);
}

// ───────── admin ─────────
export async function adminListComments(req, env) {
  const { results } = await env.DB.prepare('SELECT * FROM comments ORDER BY created_at DESC LIMIT 100').all();
  return json({ comments: results.map((c) => ({ ...out(c), status: c.status })) }, 200, req, env);
}

export async function adminSetComment(req, env, id) {
  const body = await req.json().catch(() => ({}));
  if (!['visible', 'hidden'].includes(body.status)) return json({ error: 'status must be visible or hidden' }, 400, req, env);
  const c = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!c) return json({ error: 'Not found' }, 404, req, env);
  await env.DB.prepare('UPDATE comments SET status = ? WHERE id = ?').bind(body.status, id).run();
  if (body.status === 'visible' && !c.boosted) {
    await boost(env.DB, env, c.traveler);
    await env.DB.prepare('UPDATE comments SET boosted = 1 WHERE id = ?').bind(id).run();
  }
  return json({ ok: true }, 200, req, env);
}
