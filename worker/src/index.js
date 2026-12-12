// Vitrua API: Cloudflare Worker + D1.
//
// Public
//   GET  /api/state                 all travelers: journey, current poll + latest cheers
//   POST /api/vote                  { legId, cityId, turnstileToken? }
//   GET  /api/cheers                latest cheers
//   POST /api/cheers                { name?, message, traveler?, turnstileToken? }  → speed boost
//   GET  /api/supporters            supporters pond (chick / turtle stickers, big = member)
//   GET  /api/leaderboard           countries that cheered / voted the most (this week + all time)
//   POST /api/hit                   visitor counter
// Webhooks (payment providers)
//   POST /api/webhooks/kofi         Ko-fi (verification token)
//   POST /api/webhooks/github       GitHub Sponsors (X-Hub-Signature-256)
//   POST /api/webhooks/polar        Polar (Standard Webhooks signature)
// Admin (Authorization: Bearer ADMIN_TOKEN)
//   GET  /api/admin/state           POST /api/admin/override { traveler, cityId|null }
//   POST /api/admin/arrive-now { traveler }   POST /api/admin/redraw { traveler }   GET /api/admin/cities?q=
//   GET  /api/admin/cheers          POST /api/admin/cheers/:id { status }
//   GET  /api/admin/supporters      POST /api/admin/supporters { name, months, showName, thank }
//   POST /api/admin/supporters/:id  { name?, showName?, hidden?, memberUntil? }
import { adminListCheers, adminSetCheer, latestCheers, listCheers, postCheer } from './cheers.js';
import { CITIES, searchCities } from './geo.js';
import { activeLeg, advanceAll, advanceTraveler, config, planNext, pollClosesAt, redrawRoutes, visitedSet } from './journey.js';
import { clearHistoryCache, cityOut, travelerState } from './state.js';
import { adminAddSupporter, adminEditSupporter, adminListSupporters, githubWebhook, kofiWebhook, listSupporters, polarWebhook } from './supporters.js';
import { count, leaderboard } from './stats.js';
import { TRAVELERS, travelerById } from './travelers.js';
import { callerId, corsHeaders, isAdmin, json, verifyTurnstile } from './util.js';

async function fullState(req, env, { admin = false, ctx = null } = {}) {
  const legs = await advanceAll(env.DB, env, Date.now(), ctx);
  const travelers = [];
  for (const { traveler, leg } of legs) travelers.push(await travelerState(req, env, traveler, leg, { admin, ctx }));
  const cheers = await latestCheers(env);
  return { now: Date.now(), travelers, cheers, turnstile: Boolean(env.TURNSTILE_SECRET), moderation: env.COMMENTS_MODERATION === 'true' };
}

async function handle(req, env, ctx) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  const m = req.method;
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req, env) });

  if (path === '/api/state' && m === 'GET') return json(await fullState(req, env, { ctx }), 200, req, env);

  if (path === '/api/vote' && m === 'POST') {
    const body = await req.json().catch(() => ({}));
    const legId = Number(body.legId);
    const cityId = Number(body.cityId);
    const legRow = await env.DB.prepare('SELECT traveler FROM legs WHERE id = ?').bind(legId).first();
    const t = legRow && travelerById(legRow.traveler);
    if (!t) return json({ error: 'Unknown round.' }, 400, req, env);
    const leg = await advanceTraveler(env.DB, env, t, Date.now(), ctx);
    if (leg.id !== legId) return json({ error: 'This round just ended. Refresh to see where Kugo went!' }, 409, req, env);
    if (Date.now() >= pollClosesAt(leg, config(env, t))) return json({ error: `Votes are closed: ${t.name} is already planning the route. A new round opens when he arrives!`, traveler: await travelerState(req, env, t, leg) }, 409, req, env);
    const ok = await env.DB.prepare('SELECT 1 FROM options WHERE leg_id = ? AND city_id = ?').bind(legId, cityId).first();
    if (!ok) return json({ error: 'That city is not on the ballot.' }, 400, req, env);
    if (!(await verifyTurnstile(body.turnstileToken, req, env))) return json({ error: 'Bot check failed, please try again.' }, 403, req, env);
    const voter = await callerId(req, env, `vote|${legId}`);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO votes (leg_id, voter, city_id, created_at) VALUES (?, ?, ?, ?)').bind(legId, voter, cityId, Date.now()).run();
    if (r.meta.changes) {
      await env.DB.prepare('UPDATE options SET votes = votes + 1 WHERE leg_id = ? AND city_id = ?').bind(legId, cityId).run();
      await count(env.DB, 'vote', req);
    }
    const traveler = await travelerState(req, env, t, leg);
    if (!r.meta.changes) return json({ error: 'You already voted this round.', traveler }, 409, req, env);
    return json({ ok: true, traveler }, 200, req, env);
  }

  if (path === '/api/cheers' && m === 'GET') return listCheers(req, env);
  if (path === '/api/cheers' && m === 'POST') return postCheer(req, env);
  if (path === '/api/supporters' && m === 'GET') return listSupporters(req, env);
  if (path === '/api/leaderboard' && m === 'GET') return leaderboard(req, env);

  if (path === '/api/hit' && m === 'POST') {
    const row = await env.DB.prepare("INSERT INTO counters (name, value) VALUES ('visits', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value").first();
    return json({ count: row.value }, 200, req, env);
  }

  if (path === '/api/webhooks/kofi' && m === 'POST') return kofiWebhook(req, env);
  if (path === '/api/webhooks/polar' && m === 'POST') return polarWebhook(req, env);
  if (path === '/api/webhooks/github' && m === 'POST') return githubWebhook(req, env);

  if (path.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env))) return json({ error: 'Unauthorized' }, 401, req, env);
    const body = m === 'POST' ? await req.clone().json().catch(() => ({})) : {};
    const t = travelerById(body.traveler) ?? TRAVELERS[0];

    if (path === '/api/admin/state' && m === 'GET') return json(await fullState(req, env, { admin: true }), 200, req, env);
    if (path === '/api/admin/override' && m === 'POST') {
      const cityId = body.cityId === null ? null : Number(body.cityId);
      if (cityId !== null && !CITIES.has(cityId)) return json({ error: 'Unknown city' }, 400, req, env);
      const leg = await advanceTraveler(env.DB, env, t);
      if (cityId === leg.to_id) return json({ error: `${t.name} is already heading there.` }, 400, req, env);
      if (cityId !== null && (await visitedSet(env.DB, t.id)).has(cityId)) return json({ error: `${t.name} has already been to ${CITIES.get(cityId).name}: he never goes back.` }, 400, req, env);
      await env.DB.prepare('UPDATE legs SET override_city_id = ? WHERE id = ?').bind(cityId, leg.id).run();
      // votes already closed: plan the route to the new choice right away
      if (Date.now() >= pollClosesAt(leg, config(env, t))) await planNext(env.DB, env, t, await activeLeg(env.DB, t.id), { force: true });
      return json(await fullState(req, env, { admin: true }), 200, req, env);
    }
    if (path === '/api/admin/arrive-now' && m === 'POST') {
      const leg = await activeLeg(env.DB, t.id);
      if (leg && leg.from_id !== leg.to_id) await planNext(env.DB, env, t, leg); // make sure the next route is ready
      if (leg) await env.DB.prepare('UPDATE legs SET arrive_at = ? WHERE id = ?').bind(Date.now(), leg.id).run();
      return json(await fullState(req, env, { admin: true }), 200, req, env);
    }
    if (path === '/api/admin/redraw' && m === 'POST') {
      const result = await redrawRoutes(env.DB, env, t, { all: body.all === true, current: body.current === true, after: Number(body.after) || 0 });
      clearHistoryCache();
      return json({ ...result, state: await fullState(req, env, { admin: true }) }, 200, req, env);
    }
    if (path === '/api/admin/cities' && m === 'GET') return json({ results: searchCities(url.searchParams.get('q') || '').map(cityOut) }, 200, req, env);
    if (path === '/api/admin/cheers' && m === 'GET') return adminListCheers(req, env);
    const cm = path.match(/^\/api\/admin\/cheers\/(\d+)$/);
    if (cm && m === 'POST') return adminSetCheer(req, env, Number(cm[1]));
    if (path === '/api/admin/supporters' && m === 'GET') return adminListSupporters(req, env);
    if (path === '/api/admin/supporters' && m === 'POST') return adminAddSupporter(req, env);
    const sm = path.match(/^\/api\/admin\/supporters\/(\d+)$/);
    if (sm && m === 'POST') return adminEditSupporter(req, env, Number(sm[1]));
  }

  return json({ error: 'Not found' }, 404, req, env);
}

export default {
  async fetch(req, env, ctx) {
    try {
      return await handle(req, env, ctx);
    } catch (err) {
      console.error(err);
      return json({ error: 'Something went quack. Try again in a moment.' }, 500, req, env);
    }
  },
  async scheduled(_event, env) {
    await advanceAll(env.DB, env, Date.now(), null); // the cron waits for route planning itself
  },
};
