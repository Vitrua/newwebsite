// What the land looks like around a point, for the live cam: climate kind, near the coast, near a lake/river.
// Both maps are run-length encoded rows, decoded lazily (like land.js).
import { CDATA, CH, CLIMATE_NAMES, COFF, CRES, CW, WDATA, WH, WOFF, WRES, WW } from './terrain-data.js';
import { isLand } from './land.js';

function bytesOf(data, start, end) {
  const c0 = Math.floor(start / 3) * 4;
  const bin = atob(data.slice(c0, Math.ceil(end / 3) * 4));
  const skip = start - (c0 / 4) * 3;
  const out = new Uint8Array(end - start);
  for (let i = 0; i < out.length; i++) out[i] = bin.charCodeAt(skip + i);
  return out;
}
function varints(bytes, i) {
  let v = 0, shift = 0, b;
  do {
    b = bytes[i++];
    v |= (b & 0x7f) << shift;
    shift += 7;
  } while (b & 0x80);
  return [v, i];
}

const climRows = new Map();
function climRow(y) {
  let r = climRows.get(y);
  if (r) return r;
  const bytes = bytesOf(CDATA, COFF[y], COFF[y + 1]);
  r = new Uint8Array(CW);
  let x = 0;
  for (let i = 0; i < bytes.length; ) {
    const v = bytes[i++];
    let n;
    [n, i] = varints(bytes, i);
    r.fill(v, x, x + n);
    x += n;
  }
  if (climRows.size > 400) climRows.clear();
  climRows.set(y, r);
  return r;
}
const cell = (lat, lon, res, w, h) => [Math.min(h - 1, Math.max(0, Math.floor((90 - lat) / res))), ((Math.floor((lon + 180) / res) % w) + w) % w];

/** Climate kind at a point; on the coast (sea cell) the nearest land kind around it. */
export function climateAt(lat, lon) {
  const [y, x] = cell(lat, lon, CRES, CW, CH);
  for (let r = 0; r <= 3; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dy), Math.abs(dx)) !== r) continue;
        const yy = y + dy;
        if (yy < 0 || yy >= CH) continue;
        const v = climRow(yy)[(x + dx + CW) % CW];
        if (v) return CLIMATE_NAMES[v];
      }
  return 'sea';
}

const waterRows = new Map();
function waterRow(y) {
  let b = waterRows.get(y);
  if (b) return b;
  const bytes = bytesOf(WDATA, WOFF[y], WOFF[y + 1]);
  const out = [];
  let x = 0;
  for (let i = 0; i < bytes.length; ) {
    let n;
    [n, i] = varints(bytes, i);
    x += n;
    out.push(x);
  }
  b = Uint32Array.from(out);
  if (waterRows.size > 600) waterRows.clear();
  waterRows.set(y, b);
  return b;
}
function isWater(y, x) {
  const b = waterRow(y);
  let lo = 0, hi = b.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (b[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo % 2 === 1;
}

const bearingOf = (vx, vy) => (Math.round((Math.atan2(vx, vy) * 180) / Math.PI) + 360) % 360; // vx east, vy north

/** A lake or a big river within ~5 km: { dir } = compass bearing towards it (null if all around), or null. */
export function freshWaterNear(lat, lon) {
  const [y, x] = cell(lat, lon, WRES, WW, WH);
  let n = 0, vx = 0, vy = 0;
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if (y + dy >= 0 && y + dy < WH && isWater(y + dy, (x + dx + WW) % WW)) n++, (vx += dx), (vy -= dy);
  if (!n) return null;
  return { dir: Math.hypot(vx, vy) > 0.5 ? bearingOf(vx, vy) : null };
}

/** The sea within ~6 km (also on thin islands and causeways, like Venice's Lido): { dir } = bearing towards it, or null. */
export function coastNear(lat, lon) {
  const k = Math.cos((lat * Math.PI) / 180) || 1;
  let n = 0, vx = 0, vy = 0;
  for (const r of [0.03, 0.055])
    for (let a = 0; a < 16; a++) {
      const t = (a * Math.PI) / 8; // 0 = east, counter-clockwise
      if (!isLand(lat + r * Math.sin(t), lon + (r * Math.cos(t)) / k)) n++, (vx += Math.cos(t)), (vy += Math.sin(t));
    }
  if (!n && isLand(lat, lon)) return null;
  return { dir: Math.hypot(vx, vy) > 1 ? bearingOf(vx, vy) : null };
}

const cache = new Map();
/** { climate, coast, water, seaDir, waterDir } around a point (cached per ~1 km square). */
export function terrainAt(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  let t = cache.get(key);
  if (!t) {
    const sea = coastNear(lat, lon), fresh = freshWaterNear(lat, lon);
    // seaDir / waterDir: compass bearing towards the water, so the cam can draw it on the correct side
    t = { climate: climateAt(lat, lon), coast: Boolean(sea), water: Boolean(fresh), seaDir: sea?.dir ?? null, waterDir: fresh?.dir ?? null };
    if (cache.size > 500) cache.clear();
    cache.set(key, t);
  }
  return t;
}
