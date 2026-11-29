// Land / water lookup from a run-length-encoded world raster (Natural Earth 10m, 0.04° ≈ 4.4 km).
// Rows are decoded lazily the first time they are needed, so startup stays cheap.
import { RES, W, H, OFFSETS, DATA } from './land-data.js';

const rows = new Map(); // y -> Uint32Array of run boundaries (x where land/water switches)

/** Decode only the bytes [start, end) out of the base64 string (no need to decode the whole map). */
function bytesOf(start, end) {
  const c0 = Math.floor(start / 3) * 4;
  const c1 = Math.ceil(end / 3) * 4;
  const bin = atob(DATA.slice(c0, c1));
  const skip = start - (c0 / 4) * 3;
  const out = new Uint8Array(end - start);
  for (let i = 0; i < out.length; i++) out[i] = bin.charCodeAt(skip + i);
  return out;
}

function rowBoundaries(y) {
  let b = rows.get(y);
  if (b) return b;
  const bytes = bytesOf(OFFSETS[y], OFFSETS[y + 1]);
  const out = [];
  let x = 0;
  for (let i = 0; i < bytes.length; ) {
    let v = 0;
    let shift = 0;
    let byte;
    do {
      byte = bytes[i++];
      v |= (byte & 0x7f) << shift;
      shift += 7;
    } while (byte & 0x80);
    x += v;
    out.push(x);
  }
  b = Uint32Array.from(out);
  rows.set(y, b);
  return b;
}

/** true if the point is on land (lakes count as land; the sea doesn't). */
export function isLand(lat, lon) {
  const y = Math.min(H - 1, Math.max(0, Math.floor((90 - lat) / RES)));
  let x = Math.floor((((lon + 180) % 360) + 360) % 360 / RES);
  if (x >= W) x = W - 1;
  const b = rowBoundaries(y);
  // count boundaries <= x: even -> water run, odd -> land run
  let lo = 0;
  let hi = b.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (b[mid] <= x) lo = mid + 1;
    else hi = mid;
  }
  return lo % 2 === 1;
}
