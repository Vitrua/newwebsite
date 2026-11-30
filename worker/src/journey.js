// Journey state machine, stored in D1. One independent journey per traveler.
// The journey is advanced "lazily": every request (and the cron) calls advance(), which closes any
// leg whose arrival time has passed and starts the next one. All choices are deterministic for a
// given database state, so two requests advancing at the same moment produce identical rows and
// `INSERT OR IGNORE` (on the unique traveler+seq) makes the second one a no-op.
import { CITIES, pickCandidates, routeBetween, seededRandom } from './geo.js';
import { TRAVELERS } from './travelers.js';

export function config(env, traveler = {}) {
  const n = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
  return {
    startCityId: traveler.startCityId ?? n(env.START_CITY_ID, 3164603),
    walkKmh: traveler.walkKmh ?? n(env.WALK_KMH, 4.8),
    swimKmh: traveler.swimKmh ?? n(env.SWIM_KMH, 2.5),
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

async function visitedSet(db, travelerId) {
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

/** Decide where the traveler goes after `leg`. Returns { cityId, by }. */
async function decideNext(db, leg, cfg) {
  if (leg.override_city_id && CITIES.has(leg.override_city_id)) return { cityId: leg.override_city_id, by: 'admin' };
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
export async function advanceTraveler(db, env, t, now = Date.now()) {
  const cfg = config(env, t);
  let leg = await ensureStarted(db, t, cfg, now);
  for (let i = 0; i < MAX_STEPS && leg && leg.arrive_at <= now; i++) {
    const { cityId, by } = await decideNext(db, leg, cfg);
    const from = CITIES.get(leg.to_id);
    const to = CITIES.get(cityId);
    const route = routeBetween(from, to, cfg);
    const depart = leg.arrive_at;
    const arrive = depart + Math.max(60e3, Math.round(route.hours * 3600e3));
    const visited = await visitedSet(db, t.id);
    visited.add(to.id);
    const cands = pickCandidates(to, from, visited, cfg);
    const seq = leg.seq + 1;
    await db.batch([
      db.prepare("UPDATE legs SET status = 'done' WHERE id = ? AND status = 'active'").bind(leg.id),
      db
        .prepare("INSERT OR IGNORE INTO legs (traveler, seq, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(t.id, seq, from.id, to.id, depart, arrive, Math.round(route.distanceKm * 10) / 10, by),
      ...optionInserts(db, t.id, seq, cands),
    ]);
    leg = await activeLeg(db, t.id);
  }
  return leg;
}

export async function advanceAll(db, env, now = Date.now()) {
  const legs = [];
  for (const t of TRAVELERS) legs.push({ traveler: t, leg: await advanceTraveler(db, env, t, now) });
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
