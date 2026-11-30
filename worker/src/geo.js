// Pure geography + selection helpers. No I/O here, so it is easy to test.
import RAW from './cities.json';
import { isLand } from './land.js';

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

/** Point a fraction t of the way along the great circle from a to b. */
export function interpolate(a, b, t) {
  const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
  const d = distanceKm(a, b) / R;
  if (d < 1e-9) return { lat: a.lat, lon: a.lon };
  const A = Math.sin((1 - t) * d) / Math.sin(d);
  const B = Math.sin(t * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lon: deg(Math.atan2(y, x)) };
}

/** Point `km` away from p in direction `brg`. */
export function destination(p, brg, km) {
  const δ = km / R, θ = rad(brg), φ1 = rad(p.lat), λ1 = rad(p.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: deg(φ2), lon: ((deg(λ2) + 540) % 360) - 180 };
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
 * Split the straight route a → b into walk / swim / fly stretches.
 * Land = walk. Water shorter than flyMinWaterKm = swim (rivers, lagoons, bays). Longer water = fly.
 * Returns { distanceKm, hours, segments: [{ d0, d1, mode }] (d = fraction of distance), km: {walk, swim, fly} }.
 * `coarse` uses fewer samples (for screening many candidates cheaply).
 */
export function classifyRoute(a, b, cfg, coarse = false) {
  const dist = distanceKm(a, b);
  if (dist < 0.01) return { distanceKm: 0, hours: 0, segments: [], km: { walk: 0, swim: 0, fly: 0 } };
  const step = coarse ? Math.max(4, dist / 80) : Math.max(1.5, dist / 500);
  const n = Math.max(2, Math.ceil(dist / step));
  // 1. raw land/water runs
  let runs = [];
  for (let i = 0; i <= n; i++) {
    const p = interpolate(a, b, i / n);
    const land = isLand(p.lat, p.lon);
    const last = runs[runs.length - 1];
    if (last && last.land === land) last.i1 = i;
    else runs.push({ land, i0: i, i1: i });
  }
  // 2. smooth away tiny runs (< 3 km): coastline noise, river mouths, islets
  const minRun = 3 / (dist / n);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < runs.length; k++) {
      const r = runs[k];
      if (runs.length > 1 && r.i1 - r.i0 + 1 < minRun) r.land = !r.land;
    }
    const merged = [];
    for (const r of runs) {
      const last = merged[merged.length - 1];
      if (last && last.land === r.land) last.i1 = r.i1;
      else merged.push({ ...r });
    }
    runs = merged;
  }
  // 3. modes + times
  const km = { walk: 0, swim: 0, fly: 0 };
  const segments = runs.map((r, k) => {
    const d0 = k === 0 ? 0 : r.i0 / n;
    const d1 = k === runs.length - 1 ? 1 : (runs[k + 1].i0) / n;
    const len = (d1 - d0) * dist;
    const mode = r.land ? 'walk' : len >= cfg.flyMinWaterKm ? 'fly' : 'swim';
    km[mode] += len;
    return { d0, d1, mode };
  });
  const hours = km.walk / cfg.walkKmh + km.swim / cfg.swimKmh + km.fly / cfg.flyKmh;
  return { distanceKm: dist, hours, segments, km };
}

const routeCache = new Map();
/** classifyRoute with a small per-isolate cache (routes between two cities never change). */
/** Mostly over open sea: Kugo flies the straight line instead of following streets. */
export const isSeaTrip = (r) => r.km.fly > 0.5 * r.distanceKm;

export function routeBetween(a, b, cfg, coarse = false) {
  const key = `${a.id}>${b.id}>${coarse ? 1 : 0}>${cfg.flyMinWaterKm}>${cfg.walkKmh}>${cfg.swimKmh}>${cfg.flyKmh}`;
  let r = routeCache.get(key);
  if (!r) {
    r = classifyRoute(a, b, cfg, coarse);
    if (routeCache.size > 500) routeCache.clear();
    routeCache.set(key, r);
  }
  return r;
}

/** Is there sea within ~30 km of this city? */
export function isCoastal(c) {
  for (let b = 0; b < 360; b += 22.5) {
    for (const km of [6, 12, 20, 30]) {
      const p = destination(c, b, km);
      if (!isLand(p.lat, p.lon)) return true;
    }
  }
  return false;
}

/**
 * Choose up to `count` destinations around `here`.
 * - never the way Kugo came from (a cone of ±backConeDeg around the bearing back to `cameFrom`)
 * - never a city already visited
 * - spread over the remaining directions (one per sector), preferring big & close cities (pop / distance²)
 * - if `here` is on the coast, at least one option crosses the sea (Kugo flies over it)
 */
export function pickCandidates(here, cameFrom, visited, cfg) {
  const count = cfg.candidates ?? 5;
  const back = cameFrom && cameFrom.id !== here.id ? bearing(here, cameFrom) : null;
  const cone = back === null ? 0 : cfg.backConeDeg;
  const allowed = (c, d, b) =>
    c.id !== here.id && !visited.has(c.id) && d >= cfg.minHopKm && (back === null || angleDiff(b, back) > cone);

  const scan = (radius) => {
    const out = [];
    const dLat = radius / 110;
    const dLon = radius / (111 * Math.max(0.05, Math.cos(rad(here.lat)))) + 1;
    const end = firstIndexAtLat(here.lat + dLat);
    for (let i = firstIndexAtLat(here.lat - dLat); i < end; i++) {
      const c = BY_LAT[i];
      if (dLon < 180 && angleDiff(c.lon, here.lon) > dLon) continue;
      const d = distanceKm(here, c);
      if (d > radius) continue;
      const b = bearing(here, c);
      if (!allowed(c, d, b)) continue;
      out.push({ city: c, distanceKm: d, bearing: b, score: c.pop / (d * d) });
    }
    return out;
  };

  let pool = [];
  for (let radius = cfg.maxHopKm; radius <= 20000; radius *= 2) {
    pool = scan(radius);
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

  // Sea crossing: if we're on the coast and no option crosses open water yet, swap the weakest option
  // for the best city across the sea.
  // (an option whose straight line only clips a bay doesn't count: Kugo walks around it on the streets)
  const crosses = (p) => isSeaTrip(classifyRoute(here, p.city, cfg, true));
  // a good "across the sea" option lands near the far coast (not hundreds of km inland)
  const goodCrossing = (p) => {
    const r = classifyRoute(here, p.city, cfg, true);
    return r.km.fly > 0 && r.km.walk <= 0.35 * r.distanceKm;
  };
  if (cfg.seaCrossing !== false && isCoastal(here) && !chosen.some(crosses)) {
    const overseas = scan(cfg.maxCrossingKm)
      .filter((p) => {
        if (taken.has(p.city.id) || p.distanceKm < cfg.flyMinWaterKm) return false;
        const mid = interpolate(here, p.city, 0.5);
        return !isLand(mid.lat, mid.lon); // cheap pre-check: the middle of the trip is at sea
      })
      .sort((a, b) => b.score - a.score || a.city.id - b.city.id);
    let tries = 0;
    for (const p of overseas) {
      if (++tries > 60) break;
      if (goodCrossing(p)) {
        if (chosen.length >= count) {
          chosen.sort((a, b) => a.score - b.score || a.city.id - b.city.id);
          chosen.shift();
        }
        chosen.push(p);
        break;
      }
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
