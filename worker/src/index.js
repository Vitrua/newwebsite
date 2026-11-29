// Kugo API — Cloudflare Worker + D1.
//   GET  /api/state            journey + current poll (public)
//   POST /api/vote             { legId, cityId, turnstileToken? }
//   POST /api/hit              visitor counter, returns { count }
//   GET  /api/admin/state      (Bearer ADMIN_TOKEN) state + override
//   POST /api/admin/override   (Bearer) { cityId: number | null }
//   POST /api/admin/arrive-now (Bearer) make Kugo arrive immediately (testing / speeding up)
//   GET  /api/admin/cities?q=  (Bearer) search any city for an override
import { CITIES, bearing, compass, distanceKm, searchCities } from './geo.js';
import { advance, config } from './journey.js';

const enc = new TextEncoder();

function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowed.includes(origin)) h['Access-Control-Allow-Origin'] = origin;
  return h;
}

function json(data, status, req, env, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(req, env), ...extra },
  });
}

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function voterId(req, env, legId) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  return sha256Hex(`${env.VOTE_SALT || 'dev-salt'}|${legId}|${ip}`);
}

async function isAdmin(req, env) {
  if (!env.ADMIN_TOKEN || env.ADMIN_TOKEN.length < 16) return false;
  const given = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  // Compare hashes so lengths match and the comparison is constant-time.
  const [a, b] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(given)),
    crypto.subtle.digest('SHA-256', enc.encode(env.ADMIN_TOKEN)),
  ]);
  return crypto.subtle.timingSafeEqual(a, b);
}

async function verifyTurnstile(token, req, env) {
  if (!env.TURNSTILE_SECRET) return true; // not configured yet
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  const ip = req.headers.get('CF-Connecting-IP');
  if (ip) body.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const out = await r.json();
  return out.success === true;
}

const cityOut = (c) => (c ? { id: c.id, name: c.name, cc: c.cc, lat: c.lat, lon: c.lon, pop: c.pop } : null);

async function buildState(req, env, leg, { admin = false } = {}) {
  const db = env.DB;
  const [opts, history, mine, totals] = await Promise.all([
    db.prepare('SELECT city_id, votes FROM options WHERE leg_id = ?').bind(leg.id).all(),
    db.prepare("SELECT id, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by FROM legs WHERE status = 'done' ORDER BY id").all(),
    voterId(req, env, leg.id).then((v) => db.prepare('SELECT city_id FROM votes WHERE leg_id = ? AND voter = ?').bind(leg.id, v).first()),
    db.prepare("SELECT COALESCE(SUM(distance_km), 0) AS km, COUNT(*) AS n FROM legs WHERE status = 'done'").first(),
  ]);
  const counts = new Map(opts.results.map((o) => [o.city_id, o.votes]));
  const dest = CITIES.get(leg.to_id);
  const options = opts.results
    .map((o) => CITIES.get(o.city_id))
    .filter(Boolean)
    .map((c) => {
      const b = bearing(dest, c);
      return { city: cityOut(c), distanceKm: Math.round(distanceKm(dest, c)), bearing: Math.round(b), compass: compass(b), votes: counts.get(c.id) || 0 };
    })
    .sort((a, b) => a.bearing - b.bearing);

  // The list of places Kugo has been, in order (start city first).
  const stops = [];
  for (const h of history.results) {
    if (stops.length === 0) stops.push({ city: cityOut(CITIES.get(h.from_id)), arrivedAt: h.depart_at });
    if (h.from_id !== h.to_id) stops.push({ city: cityOut(CITIES.get(h.to_id)), arrivedAt: h.arrive_at, chosenBy: h.chosen_by });
  }

  const now = Date.now();
  const progress = leg.arrive_at > leg.depart_at ? Math.min(1, Math.max(0, (now - leg.depart_at) / (leg.arrive_at - leg.depart_at))) : 1;
  const out = {
    now,
    speedKmh: config(env).speedKmh,
    leg: {
      id: leg.id,
      from: cityOut(CITIES.get(leg.from_id)),
      to: cityOut(dest),
      departAt: leg.depart_at,
      arriveAt: leg.arrive_at,
      distanceKm: leg.distance_km,
      chosenBy: leg.chosen_by,
      waiting: leg.from_id === leg.to_id,
    },
    progress,
    poll: { closesAt: leg.arrive_at, options, totalVotes: [...counts.values()].reduce((a, b) => a + b, 0), myVote: mine ? mine.city_id : null },
    stops,
    stats: {
      kmTravelled: Math.round((totals.km + (leg.distance_km || 0) * progress) * 10) / 10,
      citiesVisited: stops.length || 1,
    },
    turnstile: Boolean(env.TURNSTILE_SECRET),
  };
  if (admin) out.admin = { override: cityOut(CITIES.get(leg.override_city_id)) };
  return out;
}

async function handle(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req, env) });

  const cfg = config(env);

  if (path === '/api/state' && req.method === 'GET') {
    const leg = await advance(env.DB, cfg);
    return json(await buildState(req, env, leg), 200, req, env);
  }

  if (path === '/api/vote' && req.method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const legId = Number(body.legId);
    const cityId = Number(body.cityId);
    const leg = await advance(env.DB, cfg);
    if (leg.id !== legId) return json({ error: 'This round just ended. Refresh to see where Kugo went!' }, 409, req, env);
    const ok = await env.DB.prepare('SELECT 1 FROM options WHERE leg_id = ? AND city_id = ?').bind(legId, cityId).first();
    if (!ok) return json({ error: 'That city is not on the ballot.' }, 400, req, env);
    if (!(await verifyTurnstile(body.turnstileToken, req, env))) return json({ error: 'Bot check failed, please try again.' }, 403, req, env);
    const voter = await voterId(req, env, legId);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO votes (leg_id, voter, city_id, created_at) VALUES (?, ?, ?, ?)')
      .bind(legId, voter, cityId, Date.now())
      .run();
    if (r.meta.changes) {
      await env.DB.prepare('UPDATE options SET votes = votes + 1 WHERE leg_id = ? AND city_id = ?').bind(legId, cityId).run();
    }
    const state = await buildState(req, env, leg);
    if (!r.meta.changes) return json({ error: 'You already voted this round.', state }, 409, req, env);
    return json({ ok: true, state }, 200, req, env);
  }

  if (path === '/api/hit' && req.method === 'POST') {
    const row = await env.DB.prepare(
      "INSERT INTO counters (name, value) VALUES ('visits', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1 RETURNING value",
    ).first();
    return json({ count: row.value }, 200, req, env);
  }

  if (path.startsWith('/api/admin/')) {
    if (!(await isAdmin(req, env))) return json({ error: 'Unauthorized' }, 401, req, env);

    if (path === '/api/admin/state' && req.method === 'GET') {
      const leg = await advance(env.DB, cfg);
      return json(await buildState(req, env, leg, { admin: true }), 200, req, env);
    }
    if (path === '/api/admin/override' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const cityId = body.cityId === null ? null : Number(body.cityId);
      if (cityId !== null && !CITIES.has(cityId)) return json({ error: 'Unknown city' }, 400, req, env);
      const leg = await advance(env.DB, cfg);
      if (cityId === leg.to_id) return json({ error: 'Kugo is already heading there.' }, 400, req, env);
      await env.DB.prepare('UPDATE legs SET override_city_id = ? WHERE id = ?').bind(cityId, leg.id).run();
      const fresh = await env.DB.prepare('SELECT * FROM legs WHERE id = ?').bind(leg.id).first();
      return json(await buildState(req, env, fresh, { admin: true }), 200, req, env);
    }
    if (path === '/api/admin/arrive-now' && req.method === 'POST') {
      const leg = await advance(env.DB, cfg);
      await env.DB.prepare('UPDATE legs SET arrive_at = ? WHERE id = ?').bind(Date.now(), leg.id).run();
      const next = await advance(env.DB, cfg);
      return json(await buildState(req, env, next, { admin: true }), 200, req, env);
    }
    if (path === '/api/admin/cities' && req.method === 'GET') {
      return json({ results: searchCities(url.searchParams.get('q') || '').map(cityOut) }, 200, req, env);
    }
  }

  return json({ error: 'Not found' }, 404, req, env);
}

export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (err) {
      console.error(err);
      return json({ error: 'Something went quack. Try again in a moment.' }, 500, req, env);
    }
  },
  async scheduled(_event, env) {
    await advance(env.DB, config(env));
  },
};
