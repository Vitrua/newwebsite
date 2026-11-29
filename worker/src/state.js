// Builds the public JSON for each traveler: current leg (with walk/swim/fly segments), poll, stops, stats.
import { CITIES, bearing, compass, distanceKm, routeBetween } from './geo.js';
import { config } from './journey.js';
import { callerId } from './util.js';

export const cityOut = (c) => (c ? { id: c.id, name: c.name, cc: c.cc, lat: c.lat, lon: c.lon, pop: c.pop } : null);

const SPEED = (cfg, mode) => (mode === 'fly' ? cfg.flyKmh : mode === 'swim' ? cfg.swimKmh : cfg.walkKmh);

/** Segments with distance fractions (d0,d1) AND time fractions (t0,t1), so the browser can place the traveler. */
function timedSegments(route, cfg) {
  const hours = route.segments.map((s) => ((s.d1 - s.d0) * route.distanceKm) / SPEED(cfg, s.mode));
  const total = hours.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  return route.segments.map((s, i) => {
    const t0 = acc / total;
    acc += hours[i];
    return { mode: s.mode, d0: s.d0, d1: s.d1, t0, t1: acc / total };
  });
}

export async function travelerState(req, env, t, leg, { admin = false } = {}) {
  const db = env.DB;
  const cfg = config(env, t);
  const voter = await callerId(req, env, `vote|${leg.id}`);
  const since = Date.now() - 15 * 60e3;
  const [opts, history, mine, totals, boosts] = await Promise.all([
    db.prepare('SELECT city_id, votes FROM options WHERE leg_id = ?').bind(leg.id).all(),
    db.prepare("SELECT from_id, to_id, depart_at, arrive_at, chosen_by FROM legs WHERE traveler = ? AND status = 'done' ORDER BY seq").bind(t.id).all(),
    db.prepare('SELECT city_id FROM votes WHERE leg_id = ? AND voter = ?').bind(leg.id, voter).first(),
    db.prepare("SELECT COALESCE(SUM(distance_km), 0) AS km FROM legs WHERE traveler = ? AND status = 'done'").bind(t.id).first(),
    db.prepare('SELECT id, leg_id, kind, name, ms, window_ms, created_at FROM boosts WHERE traveler = ? AND created_at > ? ORDER BY created_at').bind(t.id, since).all(),
  ]);
  const from = CITIES.get(leg.from_id);
  const dest = CITIES.get(leg.to_id);
  const waiting = leg.from_id === leg.to_id;
  const route = waiting ? null : routeBetween(from, dest, cfg);

  const options = opts.results
    .map((o) => ({ c: CITIES.get(o.city_id), votes: o.votes }))
    .filter((o) => o.c)
    .map(({ c, votes }) => {
      const b = bearing(dest, c);
      const r = routeBetween(dest, c, cfg, true);
      return {
        city: cityOut(c),
        distanceKm: Math.round(distanceKm(dest, c)),
        bearing: Math.round(b),
        compass: compass(b),
        hours: Math.round(r.hours * 10) / 10,
        crossing: r.km.fly > 0,
        modes: Object.fromEntries(Object.entries(r.km).filter(([, v]) => v > 0.5).map(([k, v]) => [k, Math.round(v)])),
        votes,
      };
    })
    .sort((a, b) => a.bearing - b.bearing);

  const stops = [];
  for (const h of history.results) {
    if (stops.length === 0) stops.push({ city: cityOut(CITIES.get(h.from_id)), arrivedAt: h.depart_at });
    if (h.from_id !== h.to_id) stops.push({ city: cityOut(CITIES.get(h.to_id)), arrivedAt: h.arrive_at, chosenBy: h.chosen_by });
  }

  const now = Date.now();
  const progress = leg.arrive_at > leg.depart_at ? Math.min(1, Math.max(0, (now - leg.depart_at) / (leg.arrive_at - leg.depart_at))) : 1;
  const out = {
    id: t.id,
    name: t.name,
    speeds: { walk: cfg.walkKmh, swim: cfg.swimKmh, fly: cfg.flyKmh },
    leg: {
      id: leg.id,
      from: cityOut(from),
      to: cityOut(dest),
      departAt: leg.depart_at,
      arriveAt: leg.arrive_at,
      boostMs: leg.boost_ms,
      distanceKm: leg.distance_km,
      chosenBy: leg.chosen_by,
      waiting,
      segments: route ? timedSegments(route, cfg) : [],
    },
    progress,
    // recent boosts: the site spreads each one over `windowMs` so the traveler visibly speeds up
    boosts: boosts.results.map((b) => ({ id: b.id, legId: b.leg_id, kind: b.kind, name: b.name, ms: b.ms, windowMs: b.window_ms, at: b.created_at })),
    poll: { closesAt: leg.arrive_at, options, totalVotes: options.reduce((a, o) => a + o.votes, 0), myVote: mine ? mine.city_id : null },
    stops,
    stats: { kmTravelledBefore: Math.round(totals.km * 10) / 10, citiesVisited: stops.length || 1 },
  };
  if (admin) out.admin = { override: cityOut(CITIES.get(leg.override_city_id)) };
  return out;
}
