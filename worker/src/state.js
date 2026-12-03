// Builds the public JSON for each traveler: current leg (with walk/swim/fly segments), poll, stops, stats.
import { CITIES, bearing, compass, distanceKm, isSeaTrip, routeBetween } from './geo.js';

const STREET_FACTOR = 1.25;
import { config, legPlan, pollClosesAt } from './journey.js';
import { legRoute, pointAlong } from './routing.js';
import { terrainAt } from './terrain.js';
import { weatherFor } from './weather.js';
import { callerId } from './util.js';

export const cityOut = (c) => (c ? { id: c.id, name: c.name, cc: c.cc, lat: c.lat, lon: c.lon, pop: c.pop } : null);

const historyCache = new Map();
export const clearHistoryCache = () => historyCache.clear();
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

function knownHist(req, travelerId) {
  const h = new URL(req.url).searchParams.get('h');
  if (!h) return null;
  for (const part of h.split(',')) {
    const [id, key] = part.split('~');
    if (id === travelerId) return key;
  }
  return null;
}

export async function travelerState(req, env, t, leg, { admin = false, ctx = null } = {}) {
  const db = env.DB;
  const cfg = config(env, t);
  const voter = await callerId(req, env, `vote|${leg.id}`);
  const since = Date.now() - 15 * 60e3;
  // Past legs only change when a leg completes, so they are cached per Worker instance (keeps D1 reads tiny).
  const histKey = `${t.id}:${leg.id}`;
  let past = historyCache.get(histKey);
  if (past && Date.now() - past.at > 10 * 60e3) past = null; // refresh now and then (e.g. after an admin redraw)
  const [opts, history, mine, totals, boosts] = await Promise.all([
    db.prepare('SELECT city_id, votes FROM options WHERE leg_id = ?').bind(leg.id).all(),
    past ? null : db.prepare("SELECT from_id, to_id, depart_at, arrive_at, chosen_by, trail FROM legs WHERE traveler = ? AND status = 'done' ORDER BY seq").bind(t.id).all(),
    db.prepare('SELECT city_id FROM votes WHERE leg_id = ? AND voter = ?').bind(leg.id, voter).first(),
    past ? null : db.prepare("SELECT COALESCE(SUM(distance_km), 0) AS km FROM legs WHERE traveler = ? AND status = 'done'").bind(t.id).first(),
    db.prepare('SELECT id, leg_id, kind, name, ms, window_ms, created_at FROM boosts WHERE traveler = ? AND created_at > ? ORDER BY created_at').bind(t.id, since).all(),
  ]);
  const from = CITIES.get(leg.from_id);
  const dest = CITIES.get(leg.to_id);
  const waiting = leg.from_id === leg.to_id;
  const route = waiting ? null : legRoute(leg, from, dest, cfg);

  const options = opts.results
    .map((o) => ({ c: CITIES.get(o.city_id), votes: o.votes }))
    .filter((o) => o.c)
    .map(({ c, votes }) => {
      const b = bearing(dest, c);
      const r = routeBetween(dest, c, cfg, true);
      const crow = distanceKm(dest, c);
      const sea = isSeaTrip(r);
      // land trips follow the streets: estimate ~25% longer than the straight line until the route is planned
      const est = sea ? r : { hours: (crow * STREET_FACTOR) / cfg.walkKmh, km: { walk: crow * STREET_FACTOR } };
      return {
        city: cityOut(c),
        distanceKm: Math.round(crow),
        bearing: Math.round(b),
        compass: compass(b),
        hours: Math.round(est.hours * 10) / 10,
        crossing: sea,
        modes: Object.fromEntries(Object.entries(est.km).filter(([, v]) => v > 0.5).map(([k, v]) => [k, Math.round(v)])),
        votes,
      };
    })
    .sort((a, b) => a.bearing - b.bearing);

  if (!past) {
    const list = [];
    for (const h of history.results) {
      if (list.length === 0) list.push({ city: cityOut(CITIES.get(h.from_id)), arrivedAt: h.depart_at });
      if (h.from_id !== h.to_id) list.push({ city: cityOut(CITIES.get(h.to_id)), arrivedAt: h.arrive_at, chosenBy: h.chosen_by, ...(h.trail ? { trail: h.trail } : {}) });
    }
    // a short fingerprint of the trip so far: browsers that already have it don't download it again
    const txt = JSON.stringify(list);
    let h = 5381;
    for (let i = 0; i < txt.length; i++) h = ((h * 33) ^ txt.charCodeAt(i)) >>> 0;
    past = { stops: list, km: totals.km, at: Date.now(), key: `${leg.id}.${h.toString(36)}` };
    if (historyCache.size > 20) historyCache.clear();
    historyCache.set(histKey, past);
  }
  const { stops } = past;

  const now = Date.now();
  const closesAt = pollClosesAt(leg, cfg);
  const plan = legPlan(leg);
  const closedNext = now >= closesAt && plan ? cityOut(CITIES.get(plan.to)) : null;
  const progress = leg.arrive_at > leg.depart_at ? Math.min(1, Math.max(0, (now - leg.depart_at) / (leg.arrive_at - leg.depart_at))) : 1;
  // roughly where he is now: along the street route if there is one, else on the straight line
  const here = route?.path ? pointAlong(route.path, progress) : [from.lat + (dest.lat - from.lat) * progress, from.lon + (dest.lon - from.lon) * progress];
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
      // street route as an encoded polyline (precision 5); null = straight line
      path: route?.path ?? null,
    },
    progress,
    // recent boosts: the site spreads each one over `windowMs` so the traveler visibly speeds up
    boosts: boosts.results.map((b) => ({ id: b.id, legId: b.leg_id, kind: b.kind, name: b.name, ms: b.ms, windowMs: b.window_ms, at: b.created_at })),
    poll: { closesAt, closed: now >= closesAt, next: closedNext, options, totalVotes: options.reduce((a, o) => a + o.votes, 0), myVote: mine ? mine.city_id : null },
    // null = unchanged since the version the browser said it has (?h=traveler~key)
    stops: knownHist(req, t.id) === past.key ? null : stops,
    histKey: past.key,
    // weather + daylight roughly where he is now (for the live cam)
    weather: await weatherFor(here[0], here[1], ctx),
    // climate kind, sea nearby, lake or river nearby (for the live cam's scenery)
    terrain: terrainAt(here[0], here[1]),
    stats: { kmTravelledBefore: Math.round(past.km * 10) / 10, citiesVisited: stops.length || 1 },
  };
  if (admin) out.admin = { override: cityOut(CITIES.get(leg.override_city_id)), plan: plan ? { to: cityOut(CITIES.get(plan.to)), by: plan.by, src: plan.route?.src ?? 'straight', km: plan.route?.km ?? null } : null, routeSrc: route?.src ?? null };
  return out;
}
