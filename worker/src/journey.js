// Journey state machine, stored in D1.
// The journey is advanced "lazily": every request (and the cron) calls advance(), which closes any
// leg whose arrival time has passed and starts the next one. All choices are deterministic for a
// given database state, so two requests advancing at the same moment produce identical rows and
// `INSERT OR IGNORE` makes the second one a no-op.
import { CITIES, distanceKm, pickCandidates, seededRandom } from './geo.js';

export function config(env) {
  const n = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));
  return {
    startCityId: n(env.START_CITY_ID, 3164603),
    speedKmh: n(env.SPEED_KMH, 2),
    startWaitHours: n(env.START_WAIT_HOURS, 24),
    minHopKm: n(env.MIN_HOP_KM, 20),
    maxHopKm: n(env.MAX_HOP_KM, 120),
    backConeDeg: n(env.BACK_CONE_DEG, 60),
    candidates: 5,
  };
}

const ACTIVE_SQL = "SELECT * FROM legs WHERE status = 'active' ORDER BY id DESC LIMIT 1";

function optionInserts(db, legId, cands) {
  return cands.map((p) => db.prepare('INSERT OR IGNORE INTO options (leg_id, city_id) VALUES (?, ?)').bind(legId, p.city.id));
}

async function visitedSet(db) {
  const { results } = await db.prepare('SELECT from_id, to_id FROM legs').all();
  const s = new Set();
  for (const r of results) {
    s.add(r.from_id);
    s.add(r.to_id);
  }
  return s;
}

export async function ensureStarted(db, cfg, now) {
  let leg = await db.prepare(ACTIVE_SQL).first();
  if (leg) return leg;
  const start = CITIES.get(cfg.startCityId);
  if (!start) throw new Error(`START_CITY_ID ${cfg.startCityId} is not in cities.json`);
  const cands = pickCandidates(start, null, new Set([start.id]), cfg);
  await db.batch([
    db
      .prepare("INSERT OR IGNORE INTO legs (id, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by, status) VALUES (1, ?, ?, ?, ?, 0, 'start', 'active')")
      .bind(start.id, start.id, now, now + cfg.startWaitHours * 3600e3),
    ...optionInserts(db, 1, cands),
  ]);
  return db.prepare(ACTIVE_SQL).first();
}

/** Decide where Kugo goes after `leg`. Returns { cityId, by }. */
async function decideNext(db, leg, cfg) {
  if (leg.override_city_id && CITIES.has(leg.override_city_id)) return { cityId: leg.override_city_id, by: 'admin' };

  const { results: opts } = await db.prepare('SELECT city_id, votes FROM options WHERE leg_id = ? ORDER BY city_id').bind(leg.id).all();
  let optionIds = opts.map((o) => o.city_id).filter((id) => CITIES.has(id));
  if (optionIds.length === 0) {
    // Should not happen, but never get stuck: compute fresh candidates.
    const here = CITIES.get(leg.to_id);
    optionIds = pickCandidates(here, CITIES.get(leg.from_id), await visitedSet(db), cfg).map((p) => p.city.id);
  }
  const rnd = seededRandom(leg.id * 7919 + leg.to_id);

  const valid = opts.filter((o) => o.votes > 0 && CITIES.has(o.city_id)).map((o) => ({ city_id: o.city_id, n: o.votes }));
  if (valid.length) {
    const max = Math.max(...valid.map((t) => t.n));
    const top = valid.filter((t) => t.n === max).map((t) => t.city_id).sort((a, b) => a - b);
    return { cityId: top[Math.floor(rnd() * top.length)], by: 'vote' };
  }
  return { cityId: optionIds[Math.floor(rnd() * optionIds.length)], by: 'random' };
}

/**
 * Bring the journey up to date with `now`. Returns the active leg.
 * The free plan allows 50 D1 queries per request and each step uses ~5, so one request catches up at most
 * MAX_STEPS legs. If Kugo is further behind (site offline for weeks), the next requests/cron continue.
 */
const MAX_STEPS = 6;
export async function advance(db, cfg, now = Date.now()) {
  let leg = await ensureStarted(db, cfg, now);
  for (let i = 0; i < MAX_STEPS && leg && leg.arrive_at <= now; i++) {
    const { cityId, by } = await decideNext(db, leg, cfg);
    const from = CITIES.get(leg.to_id);
    const to = CITIES.get(cityId);
    const dist = distanceKm(from, to);
    const depart = leg.arrive_at;
    const arrive = depart + Math.max(60e3, Math.round((dist / cfg.speedKmh) * 3600e3));
    const visited = await visitedSet(db);
    visited.add(to.id);
    const cands = pickCandidates(to, from, visited, cfg);
    const nextId = leg.id + 1;
    await db.batch([
      db.prepare("UPDATE legs SET status = 'done' WHERE id = ? AND status = 'active'").bind(leg.id),
      db
        .prepare("INSERT OR IGNORE INTO legs (id, from_id, to_id, depart_at, arrive_at, distance_km, chosen_by, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')")
        .bind(nextId, from.id, to.id, depart, arrive, Math.round(dist * 10) / 10, by),
      ...optionInserts(db, nextId, cands),
    ]);
    leg = await db.prepare(ACTIVE_SQL).first();
  }
  return leg;
}
