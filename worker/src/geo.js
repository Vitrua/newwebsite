// Pure geography + selection helpers. No I/O here, so it is easy to test.
import RAW from './cities.json';

/** @typedef {{id:number,name:string,cc:string,lat:number,lon:number,pop:number}} City */

/** @type {City[]} */
export const CITY_LIST = RAW.rows.map(([id, name, cc, lat, lon, pop]) => ({ id, name, cc, lat, lon, pop }));
/** @type {Map<number, City>} */
export const CITIES = new Map(CITY_LIST.map((c) => [c.id, c]));
// Sorted by latitude so a search only scans a narrow band of cities.
const BY_LAT = [...CITY_LIST].sort((a, b) => a.lat - b.lat);
function firstIndexAtLat(lat) {
  let lo = 0;
  let hi = BY_LAT.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (BY_LAT[mid].lat < lat) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

const R = 6371.0088;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial compass bearing from a to b, 0..360 (0 = north). */
export function bearing(a, b) {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

export function angleDiff(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** Small deterministic PRNG, so concurrent requests always make the same "random" choice. */
export function seededRandom(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Choose up to `count` destinations around `here`.
 * - never the way Kugo came from (a cone of ±backConeDeg around the bearing back to `cameFrom`)
 * - never a city already visited
 * - spread over the remaining directions (one per sector), preferring big & close cities (pop / distance²)
 */
export function pickCandidates(here, cameFrom, visited, cfg) {
  const count = cfg.candidates ?? 5;
  const back = cameFrom && cameFrom.id !== here.id ? bearing(here, cameFrom) : null;
  const cone = back === null ? 0 : cfg.backConeDeg;

  let pool = [];
  for (let radius = cfg.maxHopKm; radius <= 20000; radius *= 2) {
    pool = [];
    const dLat = radius / 110; // 1° latitude ≈ 111 km
    const dLon = radius / (111 * Math.max(0.05, Math.cos(rad(here.lat)))) + 1;
    const end = firstIndexAtLat(here.lat + dLat);
    for (let i = firstIndexAtLat(here.lat - dLat); i < end; i++) {
      const c = BY_LAT[i];
      if (c.id === here.id || visited.has(c.id)) continue;
      if (dLon < 180 && angleDiff(c.lon, here.lon) > dLon) continue;
      const d = distanceKm(here, c);
      if (d < cfg.minHopKm || d > radius) continue;
      const b = bearing(here, c);
      if (back !== null && angleDiff(b, back) <= cone) continue;
      pool.push({ city: c, distanceKm: d, bearing: b, score: c.pop / (d * d) });
    }
    if (pool.length >= count * 2) break;
  }

  const start = back === null ? 0 : (back + cone) % 360;
  const span = 360 - 2 * cone;
  const sectors = Array.from({ length: count }, () => null);
  for (const p of pool) {
    const off = (p.bearing - start + 360) % 360;
    const s = Math.min(count - 1, Math.floor(off / (span / count)));
    const cur = sectors[s];
    if (!cur || p.score > cur.score || (p.score === cur.score && p.city.id < cur.city.id)) sectors[s] = p;
  }
  const chosen = sectors.filter(Boolean);
  const taken = new Set(chosen.map((p) => p.city.id));
  pool.sort((a, b) => b.score - a.score || a.city.id - b.city.id);
  for (const p of pool) {
    if (chosen.length >= count) break;
    if (!taken.has(p.city.id)) {
      chosen.push(p);
      taken.add(p.city.id);
    }
  }
  return chosen.sort((a, b) => a.bearing - b.bearing);
}

export function compass(b) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(b / 45) % 8];
}

export function searchCities(q, limit = 10) {
  const n = q.trim().toLowerCase();
  if (n.length < 2) return [];
  const starts = [];
  const contains = [];
  for (const c of CITY_LIST) {
    const name = c.name.toLowerCase();
    if (name.startsWith(n)) starts.push(c);
    else if (name.includes(n)) contains.push(c);
  }
  const byPop = (a, b) => b.pop - a.pop;
  return [...starts.sort(byPop), ...contains.sort(byPop)].slice(0, limit);
}
