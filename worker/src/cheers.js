// Cheers: visitors send a short cheer; each visible cheer gives the traveler a burst of speed.
// Bad words are masked (see profanity.js), links are refused.
import { boost, config } from './journey.js';
import { censor } from './profanity.js';
import { travelerById, TRAVELERS } from './travelers.js';
import { count } from './stats.js';
import { callerId, clean, json, verifyTurnstile } from './util.js';

const LINKS = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|xyz|top|ru|info|biz|link|click|shop|site|online|app)\b)/i;
const RATE_MINUTES = 10;
const SPRINT_MS = 6000;

const out = (c) => ({ id: c.id, traveler: c.traveler, name: c.name, message: c.message, createdAt: c.created_at });

// Latest cheers, cached per Worker instance for 15 s and cleared when someone cheers here.
let cheersCache = { at: 0, list: [] };
export async function latestCheers(env) {
  if (Date.now() - cheersCache.at < 15e3) return cheersCache.list;
  const { results } = await env.DB.prepare("SELECT * FROM comments WHERE status = 'visible' ORDER BY created_at DESC LIMIT 20").all();
  cheersCache = { at: Date.now(), list: results.map(out) };
  return cheersCache.list;
}

export async function listCheers(req, env) {
  const url = new URL(req.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 20));
  const { results } = await env.DB.prepare("SELECT * FROM comments WHERE status = 'visible' ORDER BY created_at DESC LIMIT ?").bind(limit).all();
  return json({ cheers: results.map(out) }, 200, req, env, { 'Cache-Control': 'public, max-age=15' });
}

async function cheerBoost(env, c) {
  const cfg = config(env);
  await boost(env.DB, env, c.traveler, { kind: 'cheer', name: c.name, minutes: cfg.boostMinutes, maxShare: cfg.maxBoostShare, windowMs: SPRINT_MS });
  await env.DB.prepare('UPDATE comments SET boosted = 1 WHERE id = ?').bind(c.id).run();
}

export async function postCheer(req, env) {
  const body = await req.json().catch(() => ({}));
  const rawName = clean(body.name, 24);
  const rawMessage = clean(body.message, 140);
  const traveler = travelerById(body.traveler) ? body.traveler : TRAVELERS[0].id;
  if (rawMessage.length < 2) return json({ error: 'Write a little something first!' }, 400, req, env);
  if (LINKS.test(rawMessage) || LINKS.test(rawName)) return json({ error: 'No links, please.' }, 400, req, env);
  if (!(await verifyTurnstile(body.turnstileToken, req, env))) return json({ error: 'Bot check failed, please try again.' }, 403, req, env);

  const author = await callerId(req, env, 'comment');
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT 1 FROM comments WHERE author = ? AND created_at > ?').bind(author, now - RATE_MINUTES * 60e3).first();
  if (recent) return json({ error: 'Kugo is still out of breath! Cheer again in a few minutes.' }, 429, req, env);

  const name = censor(rawName) || 'Anonymous';
  const message = censor(rawMessage);
  const moderated = env.COMMENTS_MODERATION === 'true';
  const row = await env.DB.prepare('INSERT INTO comments (traveler, name, message, created_at, status, author) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
    .bind(traveler, name, message, now, moderated ? 'pending' : 'visible', author)
    .first();
  if (!moderated) await cheerBoost(env, row);
  await count(env.DB, 'cheer', req);
  cheersCache.at = 0;
  return json({ ok: true, pending: moderated, cheer: out(row) }, 200, req, env);
}

// ───────── admin ─────────
export async function adminListCheers(req, env) {
  const { results } = await env.DB.prepare('SELECT * FROM comments ORDER BY created_at DESC LIMIT 100').all();
  return json({ cheers: results.map((c) => ({ ...out(c), status: c.status })) }, 200, req, env);
}

export async function adminSetCheer(req, env, id) {
  const body = await req.json().catch(() => ({}));
  if (!['visible', 'hidden'].includes(body.status)) return json({ error: 'status must be visible or hidden' }, 400, req, env);
  const c = await env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first();
  if (!c) return json({ error: 'Not found' }, 404, req, env);
  await env.DB.prepare('UPDATE comments SET status = ? WHERE id = ?').bind(body.status, id).run();
  if (body.status === 'visible' && !c.boosted) await cheerBoost(env, c);
  cheersCache.at = 0;
  return json({ ok: true }, 200, req, env);
}
