// Journey state machine, stored in D1. One independent journey per traveler.
// The journey is advanced "lazily": every request (and the cron) calls advance(), which closes any
// leg whose arrival time has passed and starts the next one. All choices are deterministic for a
// given database state, so two requests advancing at the same moment produce identical rows and
// `INSERT OR IGNORE` (on the unique traveler+seq) makes the second one a no-op.
import { CITIES, isSeaTrip, pickCandidates, routeBetween, seededRandom } from './geo.js';
import { streetRoute } from './routing.js';
import { TRAVELERS } from './travelers.js';

export function config(env, traveler = {}) {
  const n = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
  return {
    startCityId: traveler.startCityId ?? n(env.START_CITY_ID, 3164603),
    walkKmh: traveler.walkKmh ?? n(env.WALK_KMH, 4.8),
    swimKmh: traveler.swimKmh ?? n(env.SWIM_KMH, 6),
    flyKmh: traveler.flyKmh ?? n(env.FLY_KMH, 35),
    flyMinWaterKm: n(env.FLY_MIN_WATER_KM, 25),
    startWaitHours: traveler.startWaitHours ?? n(env.START_WAIT_HOURS, 24),
    minHopKm: n(env.MIN_HOP_KM, 20),
    maxHopKm: n(env.MAX_HOP_KM, 120),
    maxCrossingKm: n(env.MAX_CROSSING_KM, 450),
    backConeDeg: n(env.BACK_CONE_DEG, 60),
    boostMinutes: n(env.BOOST_MINUTES, 5),
    maxBoostShare: n(env.MAX_BOOST_SHARE, 0.25),
    supportBoostMinutesTip: n(env.SUPPORT_BOOST_MINUTES_TIP, 30),
    supportBoostMinutesMember: n(env.SUPPORT_BOOST_MINUTES_MEMBER, 60),
    supportBoostWindowMin: n(env.SUPPORT_BOOST_WINDOW_MIN, 10),
    candidates: 5,
    restMin: n(env.REST_MIN, 5), // he stays in each city this long before setting off again
    routeLockMin: n(env.ROUTE_LOCK_MIN, 3), // polls close this many minutes before arrival, to plan the street route
    maxRouteRatio: n(env.MAX_ROUTE_RATIO, 2.5), // a street route longer than 2.5× the straight line is ignored
  };
}

const ACTIVE_SQL = "SELECT * FROM legs WHERE traveler = ? AND status = 'active' ORDER BY seq DESC LIMIT 1";
export const activeLeg = (db, travelerId) => db.prepare(ACTIVE_SQL).bind(travelerId).first();

function optionInserts(db, travelerId, seq, cands) {
  return cands.map((p) =>
    db
      .prepare('INSERT OR IGNORE INTO options (leg_id, city_id) SELECT id, ? FROM legs WHERE traveler = ? AND seq = ?')
      .bind(p.city.id, travelerId, seq),
  );
}

export async function visitedSet(db, travelerId) {
  const { results } = await db.prepare('SELECT from_id, to_id FROM legs WHERE traveler = ?').bind(travelerId).all();
  const s = new Set();
  for (const r of results) {
    s.add(r.from_id);
    s.add(r.to_id);
  }
  return s;
}

async function ensureStarted(db, t, cfg, now) {
  const leg = await activeLeg(db, t.id);
  if (leg) return leg;
  const start = CITIES.get(cfg.startCityId);
  if (!start) throw new Error(`start city ${cfg.startCityId} for ${t.id} is not in cities.json`);
  const first = t.firstDestinationId ? CITIES.get(t.firstDestinationId) : null;
  if (first) {
    // Set off straight away towards a fixed first destination; the first vote is for the city after it.
    const route = routeBetween(start, first, cfg);
    const cands = pickCandidates(first, start, new Set([start.id, first.id]), cfg);
    await db.batch([
      db
        .prepare("INSERT OR IGNORE INTO legs (traveler, seq, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by) VALUES (?, 1, ?, ?, ?, ?, ?, 'start')")
        .bind(t.id, start.id, first.id, now, now + Math.max(60e3, Math.round(route.hours * 3600e3)), Math.round(route.distanceKm * 10) / 10),
      ...optionInserts(db, t.id, 1, cands),
    ]);
    return activeLeg(db, t.id);
  }
  const cands = pickCandidates(start, null, new Set([start.id]), cfg);
  await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO legs (traveler, seq, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by) VALUES (?, 1, ?, ?, ?, ?, 0, 'start')")
      .bind(t.id, start.id, start.id, now, now + cfg.startWaitHours * 3600e3),
    ...optionInserts(db, t.id, 1, cands),
  ]);
  return activeLeg(db, t.id);
}

/** When the vote for the city after `leg` closes: a little before arrival, so the route can be planned. */
export function pollClosesAt(leg, cfg) {
  if (leg.from_id === leg.to_id) return leg.arrive_at; // waiting in the start city: no route to plan yet
  return Math.max(leg.depart_at, leg.arrive_at - cfg.routeLockMin * 60e3);
}

export function legPlan(leg) {
  if (!leg?.plan) return null;
  try {
    const p = JSON.parse(leg.plan);
    // an admin override set after the plan was made wins: the plan is stale
    if (leg.override_city_id && leg.override_city_id !== p.to) return null;
    return p;
  } catch {
    return null;
  }
}

const planning = new Set();
/**
 * The poll is closed: decide the winner and ask a routing service for the street route (once per leg).
 * Stored on the leg as `plan`; the next leg is created from it on arrival.
 */
export async function planNext(db, env, t, leg, { force = false } = {}) {
  const cfg = config(env, t);
  if (planning.has(leg.id)) return;
  if (!force && legPlan(leg)) return;
  planning.add(leg.id);
  try {
    const { cityId, by } = await decideNext(db, leg, cfg);
    const from = CITIES.get(leg.to_id);
    const to = CITIES.get(cityId);
    const r = from && to && from.id !== to.id ? await streetRoute(from, to, cfg, env) : null;
    const plan = r ? { to: cityId, by, route: { src: r.src, km: r.km, segs: r.segs, path: r.path }, trail: r.trail } : { to: cityId, by, route: null };
    await db.prepare("UPDATE legs SET plan = ? WHERE id = ? AND status = 'active'").bind(JSON.stringify(plan), leg.id).run();
  } catch (e) {
    console.error('planNext', e);
  } finally {
    planning.delete(leg.id);
  }
}

/**
 * Admin "Redraw routes": give street routes to trips made with the straight line (older trips, or when the
 * routing services were down). Past trips only get their drawing (`trail`): distances and times stay the same.
 * The current trip gets its full street path but keeps its arrival time. At most `limit` trips per call,
 * one per second, to be gentle with the free routing servers.
 */
export async function redrawRoutes(db, env, t, { limit = 4, all = false, current = false, after = 0 } = {}) {
  const cfg = config(env, t);
  // all = redraw every trip again (e.g. after making routes sharper), `after` = continue from this seq
  // (a few trips per call: each sea trip can need several street lookups, and a call may only make ~50 requests)
  const { results } = await db
    .prepare(
      current
        ? "SELECT * FROM legs WHERE traveler = ? AND from_id != to_id AND seq > ? AND status = 'active'"
        : all
        ? "SELECT * FROM legs WHERE traveler = ? AND from_id != to_id AND seq > ? ORDER BY seq"
        : // trips never drawn, and sea trips that used to be left as a straight line (trail = '')
          "SELECT * FROM legs WHERE traveler = ? AND from_id != to_id AND seq > ? AND ((status = 'done' AND (trail IS NULL OR trail = '')) OR (status = 'active' AND route IS NULL)) ORDER BY seq",
    )
    .bind(t.id, after)
    .all();
  const batch = results.slice(0, limit);
  const out = { redrawn: 0, sea: 0, failed: 0, remaining: Math.max(0, results.length - limit), next: batch.length ? batch[batch.length - 1].seq : after };
  for (const [i, leg] of batch.entries()) {
    const from = CITIES.get(leg.from_id), to = CITIES.get(leg.to_id);
    if (!from || !to) continue;
    // sea trips too: streets to the coast, the crossing, streets again
    if (isSeaTrip(routeBetween(from, to, cfg))) out.sea++;
    if (i > 0) await new Promise((r) => setTimeout(r, 1100));
    const r = await streetRoute(from, to, cfg, env);
    if (!r) {
      out.failed++;
      continue;
    }
    if (leg.status === 'done') {
      await db.prepare('UPDATE legs SET trail = ? WHERE id = ?').bind(r.trail, leg.id).run();
    } else {
      const route = { src: r.src, km: r.km, segs: r.segs, path: r.path };
      await db.prepare("UPDATE legs SET route = ?, trail = ?, distance_km = ? WHERE id = ? AND status = 'active'").bind(JSON.stringify(route), r.trail, r.km, leg.id).run();
    }
    out.redrawn++;
  }
  return out;
}

/** Decide where the traveler goes after `leg`. Returns { cityId, by }. */
async function decideNext(db, leg, cfg) {
  // (never back to a city he has already been to, not even by admin choice)
  if (leg.override_city_id && CITIES.has(leg.override_city_id) && !(await visitedSet(db, leg.traveler)).has(leg.override_city_id))
    return { cityId: leg.override_city_id, by: 'admin' };
  const { results: opts } = await db.prepare('SELECT city_id, votes FROM options WHERE leg_id = ? ORDER BY city_id').bind(leg.id).all();
  let optionIds = opts.map((o) => o.city_id).filter((id) => CITIES.has(id));
  if (optionIds.length === 0) {
    // Should not happen, but never get stuck: compute fresh candidates.
    const here = CITIES.get(leg.to_id);
    optionIds = pickCandidates(here, CITIES.get(leg.from_id), await visitedSet(db, leg.traveler), cfg).map((p) => p.city.id);
  }
  const rnd = seededRandom(leg.id * 7919 + leg.to_id);
  const valid = opts.filter((o) => o.votes > 0 && CITIES.has(o.city_id));
  if (valid.length) {
    const max = Math.max(...valid.map((o) => o.votes));
    const top = valid.filter((o) => o.votes === max).map((o) => o.city_id).sort((a, b) => a - b);
    return { cityId: top[Math.floor(rnd() * top.length)], by: 'vote' };
  }
  return { cityId: optionIds[Math.floor(rnd() * optionIds.length)], by: 'random' };
}

/**
 * Bring one traveler's journey up to date with `now`. Returns the active leg.
 * The free plan allows 50 D1 queries per request and each step uses ~5, so one request catches up at most
 * MAX_STEPS legs per traveler. If it's further behind (site offline for weeks), later requests/cron continue.
 */
const MAX_STEPS = 4;
export async function advanceTraveler(db, env, t, now = Date.now(), ctx = null) {
  const cfg = config(env, t);
  let leg = await ensureStarted(db, t, cfg, now);
  for (let i = 0; i < MAX_STEPS && leg && leg.arrive_at <= now; i++) {
    // nobody planned the route in time (no visitor and the cron hadn't run yet): plan it now, if he only just arrived
    if (i === 0 && !legPlan(leg) && now - leg.arrive_at < 15 * 60e3) {
      await planNext(db, env, t, leg);
      leg = (await db.prepare('SELECT * FROM legs WHERE id = ?').bind(leg.id).first()) ?? leg;
    }
    const plan = legPlan(leg);
    const { cityId, by } = plan && CITIES.has(plan.to) ? { cityId: plan.to, by: plan.by } : await decideNext(db, leg, cfg);
    const from = CITIES.get(leg.to_id);
    const to = CITIES.get(cityId);
    // the planned street route if there is one, otherwise the straight line (walk / swim / fly)
    const street = plan && plan.to === cityId && plan.route ? plan.route : null;
    const route = street ? { distanceKm: street.km, hours: streetHours(street, cfg) } : routeBetween(from, to, cfg);
    const depart = leg.arrive_at + cfg.restMin * 60e3; // a little rest in the city first
    const arrive = depart + Math.max(60e3, Math.round(route.hours * 3600e3));
    const visited = await visitedSet(db, t.id);
    visited.add(to.id);
    const cands = pickCandidates(to, from, visited, cfg);
    const seq = leg.seq + 1;
    await db.batch([
      db.prepare("UPDATE legs SET status = 'done' WHERE id = ? AND status = 'active'").bind(leg.id),
      db
        .prepare('INSERT OR IGNORE INTO legs (traveler, seq, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by, route, trail) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(t.id, seq, from.id, to.id, depart, arrive, Math.round(route.distanceKm * 10) / 10, by, street ? JSON.stringify(street) : null, street ? plan.trail : null),
      ...optionInserts(db, t.id, seq, cands),
    ]);
    leg = await activeLeg(db, t.id);
  }
  // poll closed and no route yet: plan it (in the background for visitors, so their page isn't slowed down)
  if (leg && leg.from_id !== leg.to_id && now >= pollClosesAt(leg, cfg) && now < leg.arrive_at && !legPlan(leg)) {
    const p = planNext(db, env, t, leg);
    if (ctx) ctx.waitUntil(p);
    else await p;
  }
  return leg;
}

function streetHours(street, cfg) {
  let h = 0;
  for (const [mode, d0, d1] of street.segs) h += ((d1 - d0) * street.km) / (mode === 'swim' ? cfg.swimKmh : mode === 'fly' ? cfg.flyKmh : cfg.walkKmh);
  return h;
}

export async function advanceAll(db, env, now = Date.now(), ctx = null) {
  const legs = [];
  for (const t of TRAVELERS) legs.push({ traveler: t, leg: await advanceTraveler(db, env, t, now, ctx) });
  return legs;
}

/**
 * Give a traveler a burst of speed: arrival moves earlier, capped at `maxShare` of the leg's original
 * duration and never earlier than 1 minute from now. Recorded in `boosts` so the site can animate it.
 * opts: { kind: 'cheer'|'supporter', name?, minutes, maxShare, windowMs }
 */
export async function boost(db, env, travelerId, opts, now = Date.now()) {
  const t = TRAVELERS.find((x) => x.id === travelerId) ?? TRAVELERS[0];
  const leg = await activeLeg(db, t.id);
  if (!leg) return 0;
  const original = leg.arrive_at + leg.boost_ms - leg.depart_at;
  const room = Math.max(0, opts.maxShare * original - leg.boost_ms);
  const want = Math.round(Math.min(opts.minutes * 60e3, room, Math.max(0, leg.arrive_at - now - 60e3)));
  let ms = 0;
  if (want > 0) {
    const r = await db
      .prepare("UPDATE legs SET arrive_at = arrive_at - ?, boost_ms = boost_ms + ? WHERE id = ? AND status = 'active' AND boost_ms = ?")
      .bind(want, want, leg.id, leg.boost_ms)
      .run();
    if (r.meta.changes) ms = want;
  }
  await db
    .prepare('INSERT INTO boosts (traveler, leg_id, kind, name, ms, window_ms, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(t.id, leg.id, opts.kind, opts.name ?? null, ms, opts.windowMs, now)
    .run();
  return ms;
}

/** A new supporter: every traveler gets a big boost, spread over a few minutes, and says thank you. */
export async function thankSupporter(db, env, { name, member }) {
  const cfg = config(env);
  for (const t of TRAVELERS) {
    await boost(db, env, t.id, {
      kind: 'supporter',
      name,
      minutes: member ? cfg.supportBoostMinutesMember : cfg.supportBoostMinutesTip,
      maxShare: 0.5,
      windowMs: cfg.supportBoostWindowMin * 60e3,
    });
  }
}
