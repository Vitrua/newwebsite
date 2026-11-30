// Country leaderboards for cheers and votes. Only the visitor's country code (from Cloudflare) is counted:
// one running total per country per week, plus an all-time total. Reading a board touches ~1 row per
// country, so it stays cheap however many cheers and votes there are.
import { json } from './util.js';

/** Two-letter country of the request, or null (unknown, Tor, …). */
export function countryOf(req) {
  const c = req.cf?.country;
  return typeof c === 'string' && /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1' ? c : null;
}

/** Monday (UTC) of the week, as YYYY-MM-DD. */
export function weekOf(t = Date.now()) {
  const d = new Date(t);
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Statements that add 1 to this country's weekly and all-time totals (run them in a batch). */
export function countStatements(db, kind, cc, now = Date.now()) {
  if (!cc) return [];
  const sql = 'INSERT INTO country_stats (kind, period, cc, n) VALUES (?, ?, ?, 1) ON CONFLICT(kind, period, cc) DO UPDATE SET n = n + 1';
  return [db.prepare(sql).bind(kind, 'all', cc), db.prepare(sql).bind(kind, weekOf(now), cc)];
}

export async function count(db, kind, req) {
  const st = countStatements(db, kind, countryOf(req));
  if (st.length) await db.batch(st).catch((e) => console.error('count', e));
}

const cache = { at: 0, week: '', data: null };
const TOP = 10;

export async function leaderboard(req, env) {
  const now = Date.now();
  const week = weekOf(now);
  if (!cache.data || cache.week !== week || now - cache.at > 5 * 60e3) {
    const q = (kind, period) => env.DB.prepare('SELECT cc, n FROM country_stats WHERE kind = ? AND period = ? ORDER BY n DESC, cc LIMIT ?').bind(kind, period, TOP).all();
    const [cw, ca, vw, va] = await Promise.all([q('cheer', week), q('cheer', 'all'), q('vote', week), q('vote', 'all')]);
    cache.data = { week, cheers: { week: cw.results, all: ca.results }, votes: { week: vw.results, all: va.results } };
    cache.at = now;
    cache.week = week;
  }
  return json(cache.data, 200, req, env, { 'Cache-Control': 'public, max-age=300' });
}
