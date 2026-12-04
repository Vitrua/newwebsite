// The picture shown when someone shares the site: where Kugo is right now, made at build time.
// The site rebuilds every few hours (GitHub Actions schedule), so the picture stays fresh at no cost.
import type { APIRoute } from 'astro';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { SITE } from '../config';
import { isLand } from '../../worker/src/land.js';

export const prerender = true;

interface City { name: string; cc: string; lat: number; lon: number }
interface Traveler { name: string; leg: { from: City; to: City; departAt: number; arriveAt: number; waiting: boolean }; stops: { city: City; arrivedAt: number }[] | null }

const OW = 1200, OH = 630;
const MX = 48, MY = 86, MW = 620, MH = 500; // the map inside the window

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const rad = (d: number) => (d * Math.PI) / 180;

function between(a: City, b: City, f: number): [number, number] {
  const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d < 1e-9) return [a.lat, a.lon];
  const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return [(Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI, (Math.atan2(y, x) * 180) / Math.PI];
}

async function state(): Promise<Traveler | null> {
  if (process.env.OG_STATE_FILE) return JSON.parse(await readFile(process.env.OG_STATE_FILE, 'utf8')).travelers[0]; // for trying it locally
  if (!SITE.apiUrl) return null;
  try {
    const r = await fetch(`${SITE.apiUrl.replace(/\/+$/, '')}/api/state`, { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return null;
    const s = (await r.json()) as { travelers: (Traveler & { id: string })[] };
    return s.travelers.find((t) => t.id === 'kugo') ?? s.travelers[0] ?? null;
  } catch {
    return null;
  }
}

export const GET: APIRoute = async () => {
  const t = await state();
  const now = Date.now();
  const venice: City = { name: 'Venice', cc: 'IT', lat: 45.44, lon: 12.33 };
  const from = t?.leg.from ?? venice, to = t?.leg.to ?? venice;
  const f = t && !t.leg.waiting ? Math.min(1, Math.max(0, (now - t.leg.departAt) / (t.leg.arriveAt - t.leg.departAt))) : 0;
  const pos = between(from, to, f);
  const stops = (t?.stops ?? []).slice(-12);

  // map window: around Kugo, wide enough for the last few stops and where he's heading
  const pts: [number, number][] = [pos, [to.lat, to.lon], ...stops.slice(-6).map((s) => [s.city.lat, s.city.lon] as [number, number])];
  const k = Math.cos(rad(pos[0]));
  let span = 8;
  for (const [la, lo] of pts) span = Math.max(span, Math.abs(la - pos[0]) * 2.4 * (MW / MH), Math.abs((lo - pos[1]) * k) * 2.4);
  span = Math.min(span, 60);
  const lonSpan = span / Math.max(0.2, k), latSpan = span * (MH / MW);
  const lat0 = pos[0] + latSpan / 2, lon0 = pos[1] - lonSpan / 2;
  const px = (la: number, lo: number) => [((((lo - lon0) % 360) + 540) % 360 - 180) / lonSpan * MW, ((lat0 - la) / latSpan) * MH];

  // land and sea, one pixel at a time (from the same map the server uses)
  const raw = Buffer.alloc(MW * MH * 3);
  for (let y = 0; y < MH; y++) {
    const la = lat0 - ((y + 0.5) / MH) * latSpan;
    for (let x = 0; x < MW; x++) {
      const lo = ((((lon0 + ((x + 0.5) / MW) * lonSpan + 180) % 360) + 360) % 360) - 180;
      const land = Math.abs(la) < 89.9 && isLand(la, lo);
      const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1; // a little paper grain
      const g = Math.abs(n) * 10 - 5;
      const c = land ? [239, 226, 189] : [167, 216, 234];
      raw[(y * MW + x) * 3] = c[0] + g;
      raw[(y * MW + x) * 3 + 1] = c[1] + g;
      raw[(y * MW + x) * 3 + 2] = c[2] + g;
    }
  }
  const map = await sharp(raw, { raw: { width: MW, height: MH, channels: 3 } }).png().toBuffer();

  const icon = (await readFile(join(process.cwd(), 'public/sprites/kugo/icon.png'))).toString('base64');
  const route = [...stops.map((s) => px(s.city.lat, s.city.lon)), px(from.lat, from.lon), px(pos[0], pos[1])];
  const line = (p: number[][]) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${(x + MX).toFixed(1)} ${(y + MY).toFixed(1)}`).join(' ');
  const [kx, ky] = px(pos[0], pos[1]);
  const [tx, ty] = px(to.lat, to.lon);
  const dots = stops.map((s) => px(s.city.lat, s.city.lon)).map(([x, y]) => `<circle cx="${x + MX}" cy="${y + MY}" r="5" fill="#fff" stroke="#2b1d14" stroke-width="2.5"/>`).join('');
  const cities = t?.stops?.length ?? 0;
  const countries = new Set((t?.stops ?? []).map((s) => s.city.cc)).size;
  const days = t?.stops?.[0] ? Math.max(1, Math.ceil((now - t.stops[0].arrivedAt) / 86400e3)) : 1;
  const country = new Intl.DisplayNames(['en'], { type: 'region' }).of(to.cc) ?? to.cc;
  const name = esc(t?.name ?? 'Kugo');
  const big = to.name.length > 16 ? 44 : 58;
  const font = `font-family="DejaVu Sans, Verdana, sans-serif"`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OW}" height="${OH}">
  <rect width="${OW}" height="${OH}" fill="#008080"/>
  <rect x="24" y="24" width="${OW - 48}" height="${OH - 48}" fill="#c0c0c0" stroke="#fff" stroke-width="3"/>
  <rect x="27" y="27" width="${OW - 54}" height="${OH - 54}" fill="none" stroke="#808080" stroke-width="2"/>
  <defs><linearGradient id="tb" x1="0" x2="1"><stop offset="0" stop-color="#000080"/><stop offset="1" stop-color="#1084d0"/></linearGradient></defs>
  <rect x="32" y="32" width="${OW - 64}" height="40" fill="url(#tb)"/>
  <image href="data:image/png;base64,${icon}" x="40" y="36" width="32" height="32"/>
  <text x="80" y="61" ${font} font-size="22" font-weight="bold" fill="#fff">kugo_travels.exe - Live from the road</text>
  <image href="data:image/png;base64,${map.toString('base64')}" x="${MX}" y="${MY}" width="${MW}" height="${MH}"/>
  <rect x="${MX}" y="${MY}" width="${MW}" height="${MH}" fill="none" stroke="#2b1d14" stroke-width="3"/>
  <path d="${line(route)}" fill="none" stroke="#2b1d14" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>
  <path d="M${kx + MX} ${ky + MY} L${tx + MX} ${ty + MY}" fill="none" stroke="#e0453a" stroke-width="4" stroke-dasharray="10 8" stroke-linecap="round"/>
  ${dots}
  <circle cx="${tx + MX}" cy="${ty + MY}" r="9" fill="#e0453a" stroke="#fff" stroke-width="3"/>
  <image href="data:image/png;base64,${icon}" x="${kx + MX - 40}" y="${ky + MY - 62}" width="80" height="80"/>
  <rect x="700" y="96" width="84" height="34" fill="#e0453a"/>
  <circle cx="716" cy="113" r="6" fill="#fff"/>
  <text x="728" y="122" ${font} font-size="22" font-weight="bold" fill="#fff">LIVE</text>
  <text x="700" y="180" ${font} font-size="28" fill="#2b1d14">${!t ? 'Kugo the duckling is' : `${name} is ${t.leg.waiting ? 'about to leave for' : 'walking to'}`}</text>
  <text x="700" y="${180 + big + 8}" ${font} font-size="${big}" font-weight="bold" fill="#000080">${t ? esc(to.name) : 'on a journey'}</text>
  <text x="700" y="${180 + big + 50}" ${font} font-size="28" fill="#2b1d14">${t ? esc(country) : 'around the world'}</text>
  <text x="700" y="${180 + big + 92}" ${font} font-size="22" fill="#4a4a4a">${t ? `from ${esc(from.name)}` : 'starting from Venice'}</text>
  <rect x="700" y="${180 + big + 116}" width="420" height="30" fill="#fff" stroke="#808080" stroke-width="2"/>
  <rect x="703" y="${180 + big + 119}" width="${Math.round(414 * f)}" height="24" fill="#000080"/>
  <text x="700" y="${180 + big + 186}" ${font} font-size="24" fill="#2b1d14">Day ${days} · ${cities} cities · ${countries} ${countries === 1 ? 'country' : 'countries'}</text>
  <text x="700" y="${OH - 86}" ${font} font-size="26" font-weight="bold" fill="#b8432f">Vote where he goes next!</text>
  <text x="700" y="${OH - 54}" ${font} font-size="24" fill="#2b1d14">vitrua.top</text>
</svg>`;
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png' } });
};
