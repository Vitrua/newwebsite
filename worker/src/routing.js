// Street routes. When a poll closes (a little before arrival), the Worker asks a free routing service once
// for a walking route to the winning city, simplifies it and stores it on the leg. Every visitor then gets
// the same path, so Kugo is in the same spot for everyone. If no service answers sensibly, or the trip
// crosses the sea, the straight-line route (walk/swim/fly) is used instead.
import { distanceKm, interpolate, isSeaTrip, routeBetween } from './geo.js';
import { isLand } from './land.js';

const UA = 'Vitrua.top Kugo journey (https://vitrua.top)';
// Stored path: keep street-level detail (bends of ~5 m), at most 2,500 points (~10–15 KB).
const PATH_TOL_DEG = 0.00005;
const MAX_POINTS = 2500;
// Drawing of finished trips: a lighter version (bends of ~25 m), at most 250 points.
const TRAIL_TOL_DEG = 0.00025;
const TRAIL_POINTS = 250;
const THIN_ABOVE = 6000;

// ───────── polyline (Google format) ─────────
export function encodePolyline(pts, factor = 1e5) {
  let out = '', pLat = 0, pLon = 0;
  const enc = (v) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    let s = '';
    while (v >= 0x20) {
      s += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
      v >>= 5;
    }
    return s + String.fromCharCode(v + 63);
  };
  for (const [lat, lon] of pts) {
    const a = Math.round(lat * factor), b = Math.round(lon * factor);
    out += enc(a - pLat) + enc(b - pLon);
    pLat = a;
    pLon = b;
  }
  return out;
}

export function decodePolyline(str, factor = 1e5) {
  const pts = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let r = 0, sh = 0, b;
    do {
      b = str.charCodeAt(i++) - 63;
      r |= (b & 0x1f) << sh;
      sh += 5;
    } while (b >= 0x20 && i <= str.length);
    return r & 1 ? ~(r >> 1) : r >> 1;
  };
  while (i < str.length) {
    lat += next();
    lon += next();
    pts.push([lat / factor, lon / factor]);
  }
  return pts;
}

// ───────── geometry helpers ─────────
const R = 6371;
const toRad = (d) => (d * Math.PI) / 180;
function hav(a, b) {
  const dLat = toRad(b[0] - a[0]), dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export function pathKm(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += hav(pts[i - 1], pts[i]);
  return s;
}

/** Drop points closer than `minKm` to the previous kept one (linear, cheap: protects the CPU budget). */
function thin(pts, minKm) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) if (hav(out[out.length - 1], pts[i]) >= minKm) out.push(pts[i]);
  out.push(pts[pts.length - 1]);
  return out;
}

/** Douglas–Peucker (iterative), tolerance in degrees on an equirectangular projection. */
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const k = Math.cos(toRad(pts[0][0]));
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const ax = pts[s][1] * k, ay = pts[s][0], bx = pts[e][1] * k, by = pts[e][0];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    let best = -1, bi = -1;
    for (let i = s + 1; i < e; i++) {
      const px = pts[i][1] * k, py = pts[i][0];
      let t = len2 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
      t = Math.max(0, Math.min(1, t));
      const d = (px - ax - t * dx) ** 2 + (py - ay - t * dy) ** 2;
      if (d > best) {
        best = d;
        bi = i;
      }
    }
    if (bi > 0 && best > tol * tol) {
      keep[bi] = 1;
      stack.push([s, bi], [bi, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Simplify with tolerance `tol` (degrees); loosen it until at most `max` points remain. */
export function simplifyTo(pts, max, tol = 0.00015) {
  // very long raw paths are thinned first (linear and cheap), so the CPU stays inside the free plan's budget
  let out = pts.length > THIN_ABOVE ? thin(pts, pathKm(pts) / THIN_ABOVE) : pts;
  out = dp(out, tol);
  while (out.length > max) out = dp(out, (tol *= 1.6));
  return out;
}

/** Walk/swim pieces along the path: long stretches over water (ferries, lagoon causeways) are swum. */
function pathSegments(pts, totalKm, cfg) {
  const runs = [];
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const len = hav(pts[i - 1], pts[i]);
    // sample each edge every ~2 km
    const n = Math.max(1, Math.ceil(len / 2));
    for (let j = 0; j < n; j++) {
      const f = (j + 0.5) / n;
      const land = isLand(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f);
      const piece = len / n;
      const last = runs[runs.length - 1];
      if (last && last.land === land) last.km += piece;
      else runs.push({ land, km: piece });
    }
    acc += len;
  }
  // ferries become swims (or flights when long); water bits shorter than 5 km are just bridges / coastal roads on a coarse map: keep walking
  const minSwim = Math.max(5, cfg.minSwimOnRouteKm ?? 5);
  const merged = [];
  for (const r of runs) {
    const land = r.land || r.km < minSwim;
    const last = merged[merged.length - 1];
    if (last && last.land === land) last.km += r.km;
    else merged.push({ land, km: r.km });
  }
  const total = acc || 1;
  const km = { walk: 0, swim: 0, fly: 0 };
  let d = 0;
  const segments = merged.map((r, i) => {
    const d0 = d;
    d = i === merged.length - 1 ? 1 : d + r.km / total;
    const mode = r.land ? 'walk' : r.km >= cfg.flyMinWaterKm ? 'fly' : 'swim';
    km[mode] += (d - d0) * totalKm;
    return { mode, d0, d1: d };
  });
  return { segments, km };
}

// ───────── routing services ─────────
const timeout = (ms) => AbortSignal.timeout(ms);

async function osrm(a, b, env) {
  const base = (env.OSRM_URL || 'https://routing.openstreetmap.de/routed-foot').replace(/\/+$/, '');
  // full street detail (long raw paths are thinned before simplifying, so the CPU stays small);
  // only huge trips get OSRM's light overview, which cuts corners across valleys
  const overview = distanceKm(a, b) <= 500 ? 'full' : 'simplified';
  const url = `${base}/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=${overview}&geometries=polyline6&steps=false`;
  const r = await fetch(url, { headers: { 'User-Agent': UA, Referer: 'https://vitrua.top/' }, signal: timeout(9000) });
  if (!r.ok) throw new Error(`osrm ${r.status}`);
  const d = await r.json();
  const route = d.routes?.[0];
  if (d.code !== 'Ok' || !route?.geometry) throw new Error(`osrm ${d.code}`);
  return { pts: decodePolyline(route.geometry, 1e6), km: route.distance / 1000 };
}

async function valhalla(a, b, env) {
  const base = (env.VALHALLA_URL || 'https://valhalla1.openstreetmap.de').replace(/\/+$/, '');
  const body = { locations: [{ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }], costing: 'pedestrian', directions_type: 'none' };
  const r = await fetch(`${base}/route`, {
    method: 'POST',
    headers: { 'User-Agent': UA, Referer: 'https://vitrua.top/', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: timeout(9000),
  });
  if (!r.ok) throw new Error(`valhalla ${r.status}`);
  const d = await r.json();
  const leg = d.trip?.legs?.[0];
  if (!leg?.shape) throw new Error('valhalla: no route');
  return { pts: decodePolyline(leg.shape, 1e6), km: d.trip.summary?.length ?? leg.summary?.length };
}

async function ors(a, b, env) {
  if (!env.ORS_API_KEY) throw new Error('ors: no key');
  const url = `https://api.openrouteservice.org/v2/directions/foot-walking?start=${a.lon},${a.lat}&end=${b.lon},${b.lat}`;
  const r = await fetch(url, { headers: { Authorization: env.ORS_API_KEY, 'User-Agent': UA }, signal: timeout(9000) });
  if (!r.ok) throw new Error(`ors ${r.status}`);
  const d = await r.json();
  const f = d.features?.[0];
  if (!f) throw new Error('ors: no route');
  return { pts: f.geometry.coordinates.map(([lon, lat]) => [lat, lon]), km: f.properties.summary.distance / 1000 };
}

const SERVICES = { osrm, valhalla, ors };

/** Ask the routing services in turn for a walking route; null if none gives a sensible one. */
async function askServices(a, b, cfg, env, log, { coastHop = false } = {}) {
  const crow = distanceKm(a, b);
  const order = String(env.ROUTERS ?? 'osrm,valhalla,ors').split(',').map((s) => s.trim()).filter((s) => SERVICES[s]);
  for (const name of order) {
    try {
      const { pts, km } = await SERVICES[name](a, b, env);
      if (!pts || pts.length < 2 || !(km > 0)) throw new Error('empty');
      // (a hop to the seafront ends at the nearest road, so it can be much shorter than the line)
      if ((!coastHop && km < crow * 0.8) || km > Math.max(crow * cfg.maxRouteRatio, coastHop ? 8 : 0)) throw new Error(`detour ${(km / crow).toFixed(2)}x`);
      return { pts, km, src: name };
    } catch (e) {
      log.warn?.(`route ${a.name ?? ''} → ${b.name ?? ''} via ${name} failed: ${e.message}`);
    }
  }
  return null;
}

/** Points on the straight line from a to b, about every `stepKm` (so long sea crossings curve on the map). */
function straightPts(a, b, stepKm = 20) {
  const n = Math.max(1, Math.ceil(distanceKm(a, b) / stepKm));
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = interpolate(a, b, i / n);
    out.push([p.lat, p.lon]);
  }
  return out;
}

/** Turn a list of points (with its length on the ground) into the stored route. */
function finish(src, full, km, cfg) {
  const path = simplifyTo(full, MAX_POINTS, PATH_TOL_DEG);
  const { segments, km: kmBy } = pathSegments(path, km, cfg);
  return {
    src,
    km: Math.round(km * 10) / 10,
    hours: kmBy.walk / cfg.walkKmh + kmBy.swim / cfg.swimKmh + kmBy.fly / cfg.flyKmh,
    path: encodePolyline(path),
    trail: encodePolyline(simplifyTo(path, TRAIL_POINTS, TRAIL_TOL_DEG)),
    segs: segments.map((s) => [s.mode, Math.round(s.d0 * 1e5) / 1e5, Math.round(s.d1 * 1e5) / 1e5]),
    kmBy,
  };
}

const MAX_LAND_PIECES = 4; // street lookups per sea trip (each is one free request)

/**
 * Across the sea: walk real streets to the coast, cross the water in a straight line (swim or fly),
 * then walk real streets again from the far coast to the city. Islands on the way are walked too.
 * The crossing goes straight to where the streets start, so he never walks on water: street pieces are
 * walked, crossings are swum (short) or flown (long), whatever the coarse land map says.
 */
async function seaRoute(a, b, straight, cfg, env, log) {
  const dist = straight.distanceKm;
  const at = (f) => (f <= 0 ? a : f >= 1 ? b : interpolate(a, b, f));
  // a city right on the shore can look like sea on the coarse land map: he still walks to the seafront first
  // (a street route to a point ~3 km out at sea ends on the nearest coastal road)
  const segsIn = straight.segments.map((sg) => ({ ...sg }));
  const hop = Math.min(0.3, 3 / dist);
  const hops = new Set();
  if (segsIn[0].mode !== 'walk') {
    segsIn[0].d0 = hop;
    segsIn.unshift({ mode: 'walk', d0: 0, d1: hop });
    hops.add(segsIn[0]);
  }
  if (segsIn[segsIn.length - 1].mode !== 'walk') {
    segsIn[segsIn.length - 1].d1 = 1 - hop;
    segsIn.push({ mode: 'walk', d0: 1 - hop, d1: 1 });
    hops.add(segsIn[segsIn.length - 1]);
  }
  // the longest land pieces get real streets
  const land = segsIn.filter((sg) => sg.mode === 'walk' && !hops.has(sg) && (sg.d1 - sg.d0) * dist >= 3);
  const routed = new Set([...hops, ...[...land].sort((x, y) => y.d1 - y.d0 - (x.d1 - x.d0)).slice(0, MAX_LAND_PIECES - hops.size)]);
  // 1. street pieces (null = crossed in a straight line)
  const pieces = [];
  const srcs = new Set();
  for (const sg of segsIn) {
    if (!routed.has(sg)) {
      pieces.push(null);
      continue;
    }
    const p = at(sg.d0), q = at(sg.d1);
    const r = await askServices(p, q, cfg, env, log, { coastHop: hops.has(sg) });
    if (!r) {
      pieces.push(null);
      continue;
    }
    srcs.add(r.src);
    // start/end exactly at a city marker; at the coast, the streets start where the road does
    // (a seafront hop away from the city starts at the city and ends on the coastal road, and the other way round)
    pieces.push({ pts: [...(sg.d0 <= 0 ? [[a.lat, a.lon]] : []), ...r.pts, ...(sg.d1 >= 1 ? [[b.lat, b.lon]] : [])], km: r.km });
  }
  if (!srcs.size) return null; // nothing better than the plain straight line
  // 2. join them: straight crossings between the street pieces (and to the cities if no street reached them)
  const parts = []; // { mode, pts, km }
  let cur = [a.lat, a.lon];
  for (let k = 0; k < pieces.length; k++) {
    const pc = pieces[k];
    if (!pc) continue;
    const start = pc.pts[0];
    if (hav(cur, start) > 0.05) parts.push({ mode: 'cross', pts: straightPts({ lat: cur[0], lon: cur[1] }, { lat: start[0], lon: start[1] }) });
    parts.push({ mode: 'walk', pts: pc.pts, km: pc.km });
    cur = pc.pts[pc.pts.length - 1];
  }
  if (hav(cur, [b.lat, b.lon]) > 0.05) parts.push({ mode: 'cross', pts: straightPts({ lat: cur[0], lon: cur[1] }, b) });
  // 3. lengths, modes, and where each part starts and ends along the path
  const len = (pts) => pts.reduce((s, p, i) => (i ? s + hav(pts[i - 1], p) : 0), 0);
  for (const pt of parts) {
    pt.geo = len(pt.pts);
    if (pt.mode === 'cross') pt.mode = pt.geo >= cfg.flyMinWaterKm ? 'fly' : 'swim';
    pt.km ??= pt.geo;
  }
  const geoTotal = parts.reduce((s, pt) => s + pt.geo, 0) || 1;
  const kmTotal = parts.reduce((s, pt) => s + pt.km, 0);
  const full = [];
  for (const pt of parts) full.push(...(full.length ? pt.pts.slice(1) : pt.pts));
  const segs = [];
  const kmBy = { walk: 0, swim: 0, fly: 0 };
  let d = 0;
  parts.forEach((pt, i) => {
    const d0 = d;
    d = i === parts.length - 1 ? 1 : d + pt.geo / geoTotal;
    kmBy[pt.mode] += pt.km;
    const last = segs[segs.length - 1];
    if (last && last[0] === pt.mode) last[2] = d;
    else segs.push([pt.mode, d0, d]);
  });
  const path = simplifyTo(full, MAX_POINTS, PATH_TOL_DEG);
  return {
    src: `sea+${[...srcs].join('+')}`,
    km: Math.round(kmTotal * 10) / 10,
    hours: kmBy.walk / cfg.walkKmh + kmBy.swim / cfg.swimKmh + kmBy.fly / cfg.flyKmh,
    path: encodePolyline(path),
    trail: encodePolyline(simplifyTo(path, TRAIL_POINTS, TRAIL_TOL_DEG)),
    segs: segs.map(([m, d0, d1]) => [m, Math.round(d0 * 1e5) / 1e5, Math.round(d1 * 1e5) / 1e5]),
    kmBy,
  };
}

/**
 * Find a street route from `a` to `b`. Returns null when the straight line should be used instead:
 * no service answered, or the answer looks wrong (a huge detour).
 * Trips mostly across the sea walk streets to the coast, cross the water, and walk streets again.
 * Result: { src, km, hours, path (polyline), trail (polyline), segs: [[mode, d0, d1]], kmBy }
 */
export async function streetRoute(a, b, cfg, env, log = console) {
  const straight = routeBetween(a, b, cfg);
  if (distanceKm(a, b) < 0.5) return null;
  if (isSeaTrip(straight)) return seaRoute(a, b, straight, cfg, env, log);
  const r = await askServices(a, b, cfg, env, log);
  if (!r) return null;
  // the service starts at the nearest street; start and end exactly at the city markers
  return finish(r.src, [[a.lat, a.lon], ...r.pts, [b.lat, b.lon]], r.km, cfg);
}

/** Point at fraction `f` (0..1) of the distance along an encoded path (decoded paths are cached). */
const pathCache = new Map();
export function pointAlong(path, f) {
  let p = pathCache.get(path);
  if (!p) {
    const pts = decodePolyline(path);
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + hav(pts[i - 1], pts[i]));
    p = { pts, cum };
    if (pathCache.size > 20) pathCache.clear();
    pathCache.set(path, p);
  }
  const target = Math.min(1, Math.max(0, f)) * p.cum[p.cum.length - 1];
  let i = 1;
  while (i < p.cum.length - 1 && p.cum[i] < target) i++;
  const seg = p.cum[i] - p.cum[i - 1] || 1, k = (target - p.cum[i - 1]) / seg;
  return [p.pts[i - 1][0] + (p.pts[i][0] - p.pts[i - 1][0]) * k, p.pts[i - 1][1] + (p.pts[i][1] - p.pts[i - 1][1]) * k];
}

/** The leg's route as used everywhere else: { distanceKm, hours, segments, km, path?, src } */
const parsed = new Map();
export function legRoute(leg, from, to, cfg) {
  if (leg.route) {
    let r = parsed.get(leg.id);
    if (!r || r.raw !== leg.route) {
      const j = JSON.parse(leg.route);
      const segments = j.segs.map(([mode, d0, d1]) => ({ mode, d0, d1 }));
      const km = { walk: 0, swim: 0, fly: 0 };
      for (const s of segments) km[s.mode] += (s.d1 - s.d0) * j.km;
      r = { raw: leg.route, distanceKm: j.km, segments, km, hours: km.walk / cfg.walkKmh + km.swim / cfg.swimKmh + km.fly / cfg.flyKmh, path: j.path, src: j.src };
      if (parsed.size > 50) parsed.clear();
      parsed.set(leg.id, r);
    }
    return r;
  }
  return { ...routeBetween(from, to, cfg), path: null, src: 'straight' };
}
