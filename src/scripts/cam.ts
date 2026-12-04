// kugo_cam.exe: a little live view of Kugo on the road. The scenery comes from where he is (city, hills,
// mountains, sea, snow, desert…), the country (landmark, flag bunting, local snacks by the road), the real
// weather and time of day there; his face reacts to cheers, new supporters, arrivals and the weather.
import { RIG } from '../data/kugo-rig';
import { CACTUS_LANDS, CAMEL_LANDS, COUNTRY, DESERT, DOODLES, FLAG, doodleSvg, waxFilter } from './cam-doodles';
import { DEMO, api, bus, countryName } from './common';
import { type Fest, type Particles, arcAzimuth, festivities, moonArc, sunDeclination, sunNoonElevation, sunTimes } from './cam-calendar';

// ───────── types coming from the map script ─────────
export interface City { id: number; name: string; cc: string; lat: number; lon: number; pop: number }
export interface Weather { temp: number | null; code: number; wind: number; cloud: number; precip: number; isDay: boolean; sunrise: number | null; sunset: number | null; elevation: number; utcOffset: number }
export interface CamTraveler {
  id: string;
  name: string;
  leg: { id: number; from: City; to: City; distanceKm: number; waiting: boolean; arriveAt: number };
  poll: { closed?: boolean; next?: City | null; closesAt: number };
  weather?: Weather | null;
  terrain?: Terrain | null;
}
/** From the server: Köppen climate kind, sea within ~6 km, lake or big river within ~5 km. */
export interface Terrain { climate: string; coast: boolean; water: boolean; seaDir?: number | null; waterDir?: number | null }
/** heading = compass bearing Kugo is walking towards right now (from his route). */
export interface CamTick { t: CamTraveler; d: number; mode: string; pos: [number, number]; turbo: boolean; at: number; heading?: number | null; trail?: [number, number][] | null; resting?: boolean }

// ───────── scene geometry (logical pixels) ─────────
const W = 360, H = 240, CX = W / 2;
const $ = (id: string) => document.getElementById(id);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const rgb = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────── pictures ─────────
const images = new Map<string, HTMLImageElement | null>(); // null = loading
function svgImage(key: string, svg: string): HTMLImageElement | null {
  if (images.has(key)) return images.get(key)!;
  images.set(key, null);
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => images.set(key, im);
  im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return null;
}
const doodle = (name: string, seed = 3) => svgImage(`d:${name}:${seed}`, doodleSvg(name, seed));

/** Darker / warmer copies of pictures for night and sunset (cached per light level). */
const shaded = new Map<string, HTMLCanvasElement>();
function shade(key: string, im: HTMLImageElement | HTMLCanvasElement, dark: number, warm: number): CanvasImageSource {
  if (dark < 0.05 && warm < 0.05) return im;
  const k = `${key}|${dark.toFixed(1)}|${warm.toFixed(1)}`;
  let c = shaded.get(k);
  if (!c) {
    c = document.createElement('canvas');
    c.width = im.width;
    c.height = im.height;
    const g = c.getContext('2d')!;
    g.drawImage(im, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    if (warm > 0) {
      g.fillStyle = `rgba(255,140,70,${warm * 0.22})`;
      g.fillRect(0, 0, c.width, c.height);
    }
    if (dark > 0) {
      g.fillStyle = `rgba(22,30,74,${dark * 0.58})`;
      g.fillRect(0, 0, c.width, c.height);
    }
    if (shaded.size > 160) shaded.clear();
    shaded.set(k, c);
  }
  return c;
}

// ───────── environment ─────────
type Biome = 'city' | 'country' | 'farmland' | 'mediterranean' | 'forest' | 'mountain' | 'snow' | 'tundra' | 'desert' | 'rocky' | 'savanna' | 'rainforest' | 'tropical' | 'beach' | 'lake' | 'sea' | 'sky';
const WARM = new Set(['rainforest', 'savanna', 'hot desert', 'mediterranean', 'warm temperate', 'steppe']);
interface Env {
  biome: Biome; climate: string; cc: string; waterSide: number; month: number;
  at: number; lat: number; lon: number; rise: number | null; set: number | null; polar: null | 'day' | 'night'; fest: Fest; place: string; near: City; mode: string; waiting: boolean; resting: boolean; turbo: boolean;
  weather: Weather | null; rain: boolean; snow: boolean; thunder: boolean; fog: boolean;
  local: Date; dark: number; warm: number; hor: number; remainingKm: number; to: City; leftMs: number;
}

const rainy = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const snowy = (c: number) => (c >= 71 && c <= 77) || c === 85 || c === 86;
function weatherWord(w: Weather | null) {
  if (!w) return '';
  const c = w.code;
  if (c === 0) return w.isDay ? 'sunny' : 'clear sky';
  if (c <= 2) return 'partly cloudy';
  if (c === 3) return 'cloudy';
  if (c === 45 || c === 48) return 'foggy';
  if (c >= 95) return 'thunderstorm';
  if (snowy(c)) return 'snowing';
  if (c >= 51 && c <= 57) return 'drizzle';
  if (rainy(c)) return 'raining';
  return '';
}

/** How dark (0..1) and how sunset-orange (0..1) it is, from sunrise/sunset (or the sun's position, roughly). */
function light(at: number, lat: number, lon: number, w: Weather | null) {
  let rise = w?.sunrise, set = w?.sunset;
  if (!rise || !set) {
    // no weather: work sunrise and sunset out from the date and the place
    const s = sunTimes(at, lat, lon);
    if (s.polar) return { dark: s.polar === 'night' ? 1 : 0, warm: 0, rise: null as number | null, set: null as number | null, polar: s.polar };
    rise = s.rise!;
    set = s.set!;
  }
  // bring the sunrise/sunset to the day we're in
  while (at - rise > 86400e3) { rise += 86400e3; set += 86400e3; }
  while (rise - at > 86400e3) { rise -= 86400e3; set -= 86400e3; }
  const ramp = 50 * 60e3;
  const sinceRise = (at - rise) / ramp, toSet = (set - at) / ramp;
  const dayness = clamp(Math.min(sinceRise + 0.5, toSet + 0.5));
  const warm = clamp(1 - Math.min(Math.abs(at - rise), Math.abs(at - set)) / (70 * 60e3)) * 0.9;
  return { dark: 1 - dayness, warm, rise: rise as number | null, set: set as number | null, polar: null as null | 'day' | 'night' };
}

function computeEnv(k: CamTick): Env {
  const { t, d } = k;
  const leg = t.leg;
  const w = t.weather ?? null;
  const kmDone = leg.distanceKm * d, kmLeft = leg.distanceKm * (1 - d);
  const near = d < 0.5 ? leg.from : leg.to;
  const cc = near.cc;
  const mode = leg.waiting ? 'idle' : k.mode;
  const inCity = leg.waiting || kmDone < 2.5 || kmLeft < 2.5;
  const lat = k.pos[0];
  const code = w?.code ?? 0;
  let biome: Biome;
  if (mode === 'fly') biome = 'sky';
  else if (mode === 'swim') biome = 'sea';
  else if (inCity) biome = 'city';
  else if ((w?.elevation ?? 0) > 1100) biome = 'mountain';
  else if (snowy(code) || (w?.temp ?? 5) < -3 || Math.abs(lat) > 64) biome = 'snow';
  else if (t.terrain) {
    const tr = t.terrain;
    const byClimate: Record<string, Biome> = {
      rainforest: 'rainforest', savanna: 'savanna', 'hot desert': 'desert', 'cold desert': 'rocky', steppe: 'rocky', mediterranean: 'mediterranean',
      'warm temperate': 'farmland', temperate: 'country', boreal: 'forest', tundra: 'tundra', ice: 'snow', sea: 'beach',
    };
    biome = tr.coast && tr.climate !== 'ice' ? 'beach' : tr.water && tr.climate !== 'ice' ? 'lake' : byClimate[tr.climate] ?? 'country';
  } else if (DESERT.has(cc)) biome = 'desert';
  else if (Math.abs(lat) < 23.5) biome = 'tropical';
  else if (Math.abs(lat) > 54) biome = 'forest';
  else biome = 'country';
  const L = light(k.at, lat, k.pos[1], w);
  const offset = w ? w.utcOffset * 1000 : Math.round(k.pos[1] / 15) * 3600e3;
  return {
    at: k.at, lat, lon: k.pos[1], rise: L.rise, set: L.set, polar: L.polar,
    fest: festivities(new Date(k.at + (w ? w.utcOffset * 1000 : Math.round(k.pos[1] / 15) * 3600e3)), (d < 0.5 ? leg.from : leg.to).cc, lat, countryName((d < 0.5 ? leg.from : leg.to).cc)),
    waterSide: -1, month: new Date(k.at + (w ? w.utcOffset * 1000 : Math.round(k.pos[1] / 15) * 3600e3)).getUTCMonth() + 1,
    biome, climate: t.terrain?.climate ?? (Math.abs(lat) < 23.5 ? 'savanna' : 'temperate'), cc, mode, waiting: leg.waiting, resting: Boolean(k.resting), turbo: k.turbo, near, to: leg.to,
    place: inCity ? near.name : `between ${leg.from.name} and ${leg.to.name}`,
    weather: w, rain: rainy(code), snow: snowy(code), thunder: code >= 95, fog: code === 45 || code === 48,
    local: new Date(k.at + offset), dark: L.dark, warm: L.warm,
    hor: biome === 'sky' ? 176 : biome === 'sea' ? 120 : 126,
    remainingKm: kmLeft, leftMs: leg.arriveAt - k.at,
  };
}
const hhmm = (d: Date) => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;

// ───────── backdrop (far landscape, drawn once per place) ─────────
function wave(y: number, amp: number, n: number, seed: number) {
  let p = `M0 ${H}V${y}`;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W;
    const yy = y - amp * (0.5 + 0.5 * Math.sin(i * 1.7 + seed)) - amp * 0.4 * Math.sin(i * 0.6 + seed * 2);
    p += i === 0 ? ` L0 ${yy}` : ` Q${x - W / n / 2} ${yy - amp * 0.6} ${x} ${yy}`;
  }
  return `${p} V${H}Z`;
}
const stroke = 'stroke="#6b3d1c" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"';
function landmark(name: string, x: number, size: number, hor: number) {
  return `<svg x="${x - size / 2}" y="${hor - size - 4}" width="${size}" height="${size}" viewBox="-4 -4 108 108">${DOODLES[name] ?? ''}</svg>`;
}
function backdropSvg(e: Env): string {
  const hor = e.hor;
  const look = COUNTRY[e.cc];
  const parts: string[] = [];
  const road = (fill: string, edge = '#6b3d1c') =>
    `<path d="M${CX - 5} ${hor}H${CX + 5}L${CX + 150} ${H}H${CX - 150}Z" fill="${fill}" stroke="${edge}" stroke-width="2.2" stroke-linejoin="round"/>`;
  const lm = (big = false) => {
    let s = '';
    if (look?.extra) s += landmark(look.extra, 70, big ? 90 : 80, hor + 2);
    if (look?.landmark) s += landmark(look.landmark, 286, big ? 84 : 64, hor + 2);
    return s;
  };
  switch (e.biome) {
    case 'city': {
      let sky = '';
      const seedX = e.near.id % 97;
      for (let i = 0; i < 16; i++) {
        const x = (i / 16) * W - 6, w = 18 + ((i * 37 + seedX) % 16), h = 26 + ((i * 53 + seedX * 3) % (e.near.pop > 1e6 ? 70 : 40));
        sky += `<rect x="${x}" y="${hor - h}" width="${w}" height="${h + 4}" fill="${i % 2 ? '#c9d3dc' : '#d7cfc2'}" ${stroke}/>`;
        for (let wy = hor - h + 6; wy < hor - 6; wy += 9) sky += `<rect x="${x + 4}" y="${wy}" width="4" height="4" fill="#fff3b0"/><rect x="${x + w - 9}" y="${wy}" width="4" height="4" fill="#fff3b0"/>`;
      }
      parts.push(sky, lm(true), `<rect x="0" y="${hor}" width="${W}" height="${H - hor}" fill="#d9d2c4"/>`, road('#a9a49b'));
      break;
    }
    case 'sea':
      parts.push(
        `<rect x="0" y="${hor}" width="${W}" height="${H - hor}" fill="#6fbde3"/>`,
        `<path d="M0 ${hor}H${W}" stroke="#4f8fbf" stroke-width="2.4"/>`,
        `<rect x="0" y="${hor + 40}" width="${W}" height="${H - hor - 40}" fill="#5aaad8"/>`,
      );
      break;
    case 'sky': {
      let fields = `<rect x="0" y="${hor - 6}" width="${W}" height="${H - hor + 6}" fill="#b8dc9a"/>`;
      const cols = ['#a7d08a', '#e9d98f', '#c7e2a5', '#d8c39a', '#9fcf7a'];
      for (let i = 0; i < 18; i++) {
        const x = (i % 9) * 42 - 10 + (i > 8 ? 20 : 0), y = hor + (i > 8 ? 26 : 4);
        fields += `<path d="M${x} ${y}h40l6 ${i > 8 ? 34 : 20}h-40Z" fill="${cols[i % 5]}" stroke="#6b3d1c" stroke-width="1.4" stroke-linejoin="round"/>`;
      }
      parts.push(`<rect x="0" y="${hor - 14}" width="${W}" height="10" fill="#bcd6e8"/>`, fields);
      break;
    }
    case 'mountain':
      parts.push(
        `<path d="M-10 ${hor}L60 ${hor - 92}L110 ${hor - 40}L170 ${hor - 108}L240 ${hor - 30}L300 ${hor - 96}L380 ${hor}Z" fill="#9fb2c8" ${stroke}/>`,
        `<path d="M60 ${hor - 92}L74 ${hor - 70}L62 ${hor - 74}L50 ${hor - 66}ZM170 ${hor - 108}L188 ${hor - 80}L172 ${hor - 86}L156 ${hor - 76}ZM300 ${hor - 96}L316 ${hor - 72}L302 ${hor - 78}L288 ${hor - 70}Z" fill="#fff" ${stroke}/>`,
        `<path d="${wave(hor + 4, 12, 6, 2)}" fill="#a7c98a" ${stroke}/>`,
        road('#d8c9a8'),
      );
      break;
    case 'snow':
      parts.push(`<path d="${wave(hor + 2, 26, 5, 1)}" fill="#e3ecf5" ${stroke}/>`, `<path d="${wave(hor + 6, 12, 7, 4)}" fill="#f6f9fc" ${stroke}/>`, road('#dbe3ec'));
      break;
    case 'desert':
      parts.push(`<path d="${wave(hor + 2, 22, 4, 3)}" fill="#efcf94" ${stroke}/>`, lm(), `<path d="${wave(hor + 6, 10, 6, 1)}" fill="#f4dcaa" ${stroke}/>`, road('#e3c48e'));
      break;
    case 'forest': {
      let ridge = `<path d="${wave(hor + 2, 14, 6, 5)}" fill="#8fbf74" ${stroke}/>`;
      for (let i = 0; i < 26; i++) {
        const x = (i / 25) * W, h = 18 + ((i * 7) % 12);
        ridge += `<path d="M${x} ${hor - h}L${x + 8} ${hor + 2}H${x - 8}Z" fill="#6f9f63" stroke="#6b3d1c" stroke-width="1.6" stroke-linejoin="round"/>`;
      }
      parts.push(ridge, lm(), `<path d="${wave(hor + 6, 8, 6, 2)}" fill="#8cc06a" ${stroke}/>`, road('#d9c49a'));
      break;
    }
    case 'tropical':
      parts.push(`<path d="${wave(hor + 2, 24, 5, 2)}" fill="#9fd27a" ${stroke}/>`, lm(), `<path d="${wave(hor + 6, 10, 7, 5)}" fill="#a9d97e" ${stroke}/>`, road('#efd9a6'));
      break;
    case 'beach':
    case 'lake': {
      const start = parts.length;
      const beach = e.biome === 'beach';
      const warm = WARM.has(e.climate);
      // far side: open sea (beach) or the far shore of the lake
      if (!beach) parts.push(`<path d="${wave(hor + 2, 16, 6, 2.2)}" fill="#b5d78e" ${stroke}/>`);
      parts.push(lm());
      const sand = beach ? (warm ? '#f3dfae' : '#d9d2bc') : '#a9d27e';
      parts.push(`<rect x="0" y="${hor + (beach ? 0 : 8)}" width="${W}" height="${H - hor}" fill="${sand}"/>`);
      const wy = hor + (beach ? 0 : 8);
      parts.push(`<path d="M0 ${wy}H${CX - 20}L${CX - 172} ${H}H0Z" fill="${beach ? '#6fbde3' : '#7cc0dc'}" ${stroke}/>`);
      // foam / ripples along the shore
      let foam = '';
      for (let i = 0; i < 9; i++) {
        const t = i / 9, x = CX - 20 - t * 152, y = wy + t * (H - wy);
        foam += `<path d="M${x - 14 - t * 10} ${y + 3}q${6 + t * 6} -${3 + t * 3} ${12 + t * 12} 0" fill="none" stroke="#fff" stroke-width="${1.6 + t * 2}" stroke-linecap="round"/>`;
      }
      parts.push(foam, beach ? `<path d="M0 ${hor}H${CX - 20}" stroke="#4f8fbf" stroke-width="2.4"/>` : '', road(beach ? (warm ? '#ead1a0' : '#cfc6ae') : '#e3d3a6'));
      // drawn with the water on the left; mirror it when the water is on Kugo's left (= our right)
      if (e.waterSide === 1) parts.splice(start, parts.length - start, `<g transform="translate(${W} 0) scale(-1 1)">${parts.slice(start).join('')}</g>`);
      break;
    }
    case 'farmland': {
      parts.push(`<path d="${wave(hor + 2, 8, 8, 1.1)}" fill="#bcdf92" ${stroke}/>`, lm());
      let row = '';
      for (let i = 0; i < 22; i++) { const x = 6 + i * 17; row += `<circle cx="${x}" cy="${hor - 6 - ((i * 7) % 5)}" r="${6 + ((i * 5) % 4)}" fill="#7fb35f" stroke="#6b3d1c" stroke-width="1.4"/>`; }
      parts.push(row, `<rect x="0" y="${hor}" width="${W}" height="${H - hor}" fill="#c7df8a"/>`);
      const cols = ['#e9d68a', '#b9d77e', '#d8c08a', '#a9cf74', '#efe0a0'];
      for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
        const a0 = 8 + i * 30, a1 = a0 + 30;
        parts.push(`<path d="M${CX + side * 7} ${hor}L${CX + side * (152 + a0 * 3)} ${H}L${CX + side * (152 + a1 * 3)} ${H}Z" fill="${cols[(i + (side > 0 ? 2 : 0)) % 5]}" stroke="#6b3d1c" stroke-width="1.2"/>`);
      }
      parts.push(road('#e8d3a6'));
      break;
    }
    case 'mediterranean': {
      parts.push(`<path d="${wave(hor + 2, 26, 5, 2.6)}" fill="#cfdc94" ${stroke}/>`);
      let cy = '';
      for (let i = 0; i < 9; i++) { const x = 20 + i * 41 + ((i * 13) % 11), h = 22 + ((i * 7) % 10); cy += `<path d="M${x} ${hor - 18 - h}Q${x + 6} ${hor - 18 - h / 2} ${x + 4} ${hor - 14}H${x - 4}Q${x - 6} ${hor - 18 - h / 2} ${x} ${hor - 18 - h}Z" fill="#5f8a4c" stroke="#6b3d1c" stroke-width="1.4"/>`; }
      parts.push(cy, lm(), `<path d="${wave(hor + 6, 10, 6, 3.3)}" fill="#c4d98a" ${stroke}/>`, road('#ecd8ae'));
      break;
    }
    case 'savanna': {
      parts.push(`<path d="M220 ${hor}L262 ${hor - 34}L282 ${hor - 40}L330 ${hor}Z" fill="#b7aec9" ${stroke}/><path d="M262 ${hor - 34}L282 ${hor - 40}L290 ${hor - 30}L272 ${hor - 28}Z" fill="#fff" ${stroke}/>`);
      let trees = '';
      for (const x of [40, 96, 150, 200]) trees += `<path d="M${x} ${hor}V${hor - 10}" stroke="#6b3d1c" stroke-width="1.6"/><path d="M${x - 14} ${hor - 10}Q${x} ${hor - 20} ${x + 14} ${hor - 10}Z" fill="#8fae5a" stroke="#6b3d1c" stroke-width="1.4"/>`;
      parts.push(trees, lm(), `<path d="${wave(hor + 4, 6, 7, 1.7)}" fill="#e6d07c" ${stroke}/>`, road('#d9b27a'));
      break;
    }
    case 'rainforest': {
      let canopy = `<rect x="0" y="${hor - 18}" width="${W}" height="22" fill="#4f8a45"/>`;
      for (let i = 0; i < 16; i++) { const x = i * 24 - 4, r = 16 + ((i * 7) % 8); canopy += `<circle cx="${x}" cy="${hor - 14 - ((i * 11) % 9)}" r="${r}" fill="${i % 2 ? '#4f9a4a' : '#5fae55'}" stroke="#6b3d1c" stroke-width="1.6"/>`; }
      parts.push(canopy, lm(), `<rect x="0" y="${hor}" width="${W}" height="${H - hor}" fill="#6fae55"/>`, road('#c9a06a'));
      break;
    }
    case 'rocky': {
      const red = !['steppe'].includes(e.climate) || CACTUS_LANDS.has(e.cc);
      const c1 = red ? '#d98c5a' : '#c9b08a', c2 = red ? '#c9764a' : '#b89d78';
      parts.push(
        `<path d="M10 ${hor}V${hor - 40}H70V${hor - 32}H84V${hor}Z" fill="${c1}" ${stroke}/><path d="M10 ${hor - 28}H70M10 ${hor - 16}H84" stroke="${c2}" stroke-width="3"/>`,
        `<path d="M232 ${hor}V${hor - 54}H300V${hor - 44}H322V${hor}Z" fill="${c1}" ${stroke}/><path d="M232 ${hor - 38}H300M232 ${hor - 22}H322" stroke="${c2}" stroke-width="3"/>`,
        `<path d="M140 ${hor}V${hor - 22}H166V${hor}Z" fill="${c2}" ${stroke}/>`,
        lm(), `<path d="${wave(hor + 4, 6, 6, 2.1)}" fill="${red ? '#e7c19a' : '#d8cba2'}" ${stroke}/>`, road(red ? '#dcb084' : '#d9c9a2'));
      break;
    }
    case 'tundra':
      parts.push(`<path d="${wave(hor + 2, 18, 5, 0.7)}" fill="#e6ecef" ${stroke}/>`, `<path d="${wave(hor + 6, 8, 7, 2.9)}" fill="#bcc7a2" ${stroke}/>`, road('#d6d0bd'));
      break;
    default:
      parts.push(`<path d="${wave(hor + 2, 22, 5, 1.3)}" fill="#bcdf92" ${stroke}/>`, lm(), `<path d="${wave(hor + 6, 12, 6, 4.1)}" fill="#a5d07a" ${stroke}/>`, road('#e8d3a6'));
  }
  const body = parts.join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}"><defs>${waxFilter(11, 1.4)}<filter id="wob"><feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="2" seed="11" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="1.4" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#wob)">${body}</g><g filter="url(#wax)">${body}</g></svg>`;
}

// ───────── far panorama (pans as Kugo turns) + ground, road, water drawn live ─────────
// The far landscape is one wide picture covering all 360°: when Kugo's direction changes it slides sideways.
// Ground, road (which bends with his route), fields and water are drawn every frame on the canvas.
const PANW = 1080; // panorama width = 360°, so 3 px per degree
const LAND = new Set<Biome>(['city', 'country', 'farmland', 'mediterranean', 'forest', 'mountain', 'snow', 'tundra', 'desert', 'rocky', 'savanna', 'rainforest', 'tropical', 'beach', 'lake']);
const GROUND: Partial<Record<Biome, string>> = {
  city: '#d9d2c4', country: '#a5d07a', farmland: '#c7df8a', mediterranean: '#c4d98a', forest: '#8cc06a', mountain: '#a7c98a', snow: '#f6f9fc',
  tundra: '#bcc7a2', desert: '#f4dcaa', rocky: '#e7c19a', savanna: '#e6d07c', rainforest: '#6fae55', tropical: '#a9d97e', beach: '#f3dfae', lake: '#a9d27e',
};
const ROAD: Partial<Record<Biome, string>> = {
  city: '#a9a49b', country: '#e8d3a6', farmland: '#e8d3a6', mediterranean: '#ecd8ae', forest: '#d9c49a', mountain: '#d8c9a8', snow: '#dbe3ec',
  tundra: '#d6d0bd', desert: '#e3c48e', rocky: '#dcb084', savanna: '#d9b27a', rainforest: '#c9a06a', tropical: '#efd9a6', beach: '#ead1a0', lake: '#e3d3a6',
};

/** A wavy ridge that repeats exactly every PANW pixels; returns its path and its height at any x. */
function ridge(base: number, amp: number, c1: number, c2: number, seed: number, bottom: number) {
  const y = (x: number) => base - amp * (0.55 + 0.45 * Math.sin((2 * Math.PI * c1 * x) / PANW + seed)) - amp * 0.35 * Math.sin((2 * Math.PI * c2 * x) / PANW + seed * 1.7);
  let top = '';
  for (let x = 0; x <= PANW; x += 12) top += `${x ? ' L' : 'M'}${x} ${y(x).toFixed(1)}`;
  // the fill goes down to the bottom; only the top edge gets an outline (no lines where it meets the ground)
  return { d: `M0 ${bottom} L${top.slice(1)} L${PANW} ${bottom}Z`, top, y };
}
/** Bottom of a landmark sits just below the ridge in front of it, so it never floats. */
function grounded(name: string, x: number, size: number, front: (x: number) => number) {
  let base = 0;
  for (let dx = -size * 0.35; dx <= size * 0.35; dx += 4) base = Math.max(base, front(x + dx));
  return `<svg x="${x - size / 2}" y="${base + 5 - size * (102 / 108)}" width="${size}" height="${size}" viewBox="-4 -4 108 108">${DOODLES[name] ?? ''}</svg>`;
}

/** Ground colour, shared by the panorama's nearest hills and the ground drawn live, so they blend. */
function groundOf(e: Env) {
  if (e.biome === 'rocky') return e.climate !== 'steppe' || CACTUS_LANDS.has(e.cc) ? '#e7c19a' : '#d8cba2';
  if (e.biome === 'beach') return WARM.has(e.climate) ? '#f3dfae' : '#d9d2bc';
  return GROUND[e.biome] ?? '#a5d07a';
}
const PANO_BOTTOM = 40; // the panorama reaches this far below the horizon; the live ground fades in over it
const hill = (r: { d: string; top: string }, col: string) => `<path d="${r.d}" fill="${col}"/><path d="${r.top}" fill="none" ${stroke}/>`;

function panoramaSvg(e: Env): string {
  const hor = e.hor, bottom = hor + PANO_BOTTOM;
  const look = COUNTRY[e.cc];
  const out: string[] = [];
  const st = stroke;
  const seed = (e.near.id % 7) + 1;
  // things on the horizon, three times round the panorama (one is always roughly in view)
  const marks = (front: (x: number) => number, big = false) => {
    let s = '';
    for (let i = 0; i < 3; i++) {
      if (look?.extra) s += grounded(look.extra, 250 + i * 360, big ? 90 : 80, front);
      if (look?.landmark) s += grounded(look.landmark, 110 + i * 360, big ? 84 : 64, front);
    }
    return s;
  };
  const near = (col: string, amp = 10) => ridge(hor + 9, amp, 8, 5, seed * 0.7, bottom);
  const nearPath = (r: ReturnType<typeof ridge>, _col: string) => hill(r, groundOf(e));
  const g = groundOf(e);
  switch (e.biome) {
    case 'city': {
      let sky = '';
      for (let i = 0; i < 48; i++) {
        const x = (i / 48) * PANW, w = 18 + ((i * 37 + seed) % 16), h = 26 + ((i * 53 + seed * 3) % (e.near.pop > 1e6 ? 70 : 40));
        if (x + w > PANW) continue;
        sky += `<rect x="${x}" y="${hor - h}" width="${w}" height="${h + 14}" fill="${i % 2 ? '#c9d3dc' : '#d7cfc2'}" ${st}/>`;
        for (let wy = hor - h + 6; wy < hor - 6; wy += 9) sky += `<rect x="${x + 4}" y="${wy}" width="4" height="4" fill="#fff3b0"/><rect x="${x + w - 9}" y="${wy}" width="4" height="4" fill="#fff3b0"/>`;
      }
      const flat = (x: number) => hor + 4;
      out.push(sky, marks(flat, true), `<rect x="0" y="${hor + 4}" width="${PANW}" height="${bottom - hor}" fill="${g}"/>`);
      break;
    }
    case 'mountain': {
      let d = `M0 ${bottom}`;
      const peaks: number[][] = [];
      for (let i = 0; i <= 12; i++) {
        const x = (i / 12) * PANW, y = hor - (i % 2 ? 30 + ((i * 23) % 30) : 70 + ((i * 37) % 45));
        d += ` L${x} ${i === 12 ? peaks[0][1] : y}`;
        if (i % 2 === 0 && i < 12) peaks.push([x, y]);
      }
      out.push(`<path d="${d} L${PANW} ${bottom}Z" fill="#9fb2c8"/><path d="${d.replace(`M0 ${bottom} L`, 'M')}" fill="none" ${st}/>`);
      for (const [x, y] of peaks) out.push(`<path d="M${x} ${y}L${x + 14} ${y + 20}L${x + 4} ${y + 15}L${x - 6} ${y + 22}L${x - 14} ${y + 20}Z" fill="#fff" ${st}/>`);
      const r = near(g, 12);
      out.push(nearPath(r, g));
      break;
    }
    case 'forest': {
      const far = ridge(hor + 2, 14, 4, 7, seed, bottom);
      let trees = '';
      for (let x = 6; x < PANW; x += 15) { const y = far.y(x), h = 18 + ((x * 7) % 12); trees += `<path d="M${x} ${y - h}L${x + 8} ${y + 3}H${x - 8}Z" fill="#6f9f63" stroke="#6b3d1c" stroke-width="1.6" stroke-linejoin="round"/>`; }
      const r = near(g, 8);
      out.push(hill(far, "#8fbf74"), trees, marks(r.y), nearPath(r, g));
      break;
    }
    case 'mediterranean': {
      const far = ridge(hor + 2, 26, 3, 5, seed, bottom);
      let cy = '';
      for (let i = 0; i < 26; i++) { const x = 20 + i * 41 + ((i * 13) % 11), y = far.y(x) + 3, h = 22 + ((i * 7) % 10); if (x > PANW - 8) continue; cy += `<path d="M${x} ${y - h}Q${x + 6} ${y - h / 2} ${x + 4} ${y}H${x - 4}Q${x - 6} ${y - h / 2} ${x} ${y - h}Z" fill="#5f8a4c" stroke="#6b3d1c" stroke-width="1.4"/>`; }
      const r = near(g, 10);
      out.push(hill(far, "#cfdc94"), cy, marks(r.y), nearPath(r, g));
      break;
    }
    case 'farmland': {
      const far = ridge(hor + 3, 7, 9, 4, seed, bottom);
      let row = '';
      for (let x = 6; x < PANW; x += 17) row += `<circle cx="${x}" cy="${far.y(x) - 6 - ((x * 7) % 5)}" r="${6 + ((x * 5) % 4)}" fill="#7fb35f" stroke="#6b3d1c" stroke-width="1.4"/>`;
      out.push(row, hill(far, "#bcdf92"), marks(far.y));
      break;
    }
    case 'savanna': {
      const far = ridge(hor + 4, 5, 6, 3, seed, bottom);
      let trees = '';
      for (let x = 30; x < PANW; x += 70 + ((x * 13) % 40)) { const y = far.y(x); trees += `<path d="M${x} ${y}V${y - 10}" stroke="#6b3d1c" stroke-width="1.6"/><path d="M${x - 14} ${y - 10}Q${x} ${y - 20} ${x + 14} ${y - 10}Z" fill="#8fae5a" stroke="#6b3d1c" stroke-width="1.4"/>`; }
      out.push(`<path d="M300 ${hor + 4}L342 ${hor - 30}L362 ${hor - 36}L410 ${hor + 4}Z" fill="#b7aec9" ${st}/><path d="M342 ${hor - 30}L362 ${hor - 36}L370 ${hor - 26}L352 ${hor - 24}Z" fill="#fff" ${st}/>`, hill(far, g), trees, marks(far.y));
      break;
    }
    case 'rainforest': {
      let canopy = `<rect x="0" y="${hor - 18}" width="${PANW}" height="${bottom - hor + 18}" fill="#4f8a45"/>`;
      for (let i = 0; i < 45; i++) { const x = i * 24, r = 16 + ((i * 7) % 8); canopy += `<circle cx="${x}" cy="${hor - 14 - ((i * 11) % 9)}" r="${r}" fill="${i % 2 ? '#4f9a4a' : '#5fae55'}" stroke="#6b3d1c" stroke-width="1.6"/>`; }
      const r = near(g, 6);
      out.push(canopy, marks(r.y), nearPath(r, g));
      break;
    }
    case 'rocky': {
      const red = e.climate !== 'steppe' || CACTUS_LANDS.has(e.cc);
      const c1 = red ? '#d98c5a' : '#c9b08a', c2 = red ? '#c9764a' : '#b89d78';
      let mesas = '';
      for (let i = 0; i < 6; i++) {
        const x = 30 + i * 180 + ((i * 37) % 40), w = 50 + ((i * 29) % 50), h = 22 + ((i * 17) % 34);
        mesas += `<path d="M${x} ${hor + 6}V${hor - h}H${x + w}V${hor - h + 8}H${x + w + 14}V${hor + 6}Z" fill="${i % 2 ? c2 : c1}" ${st}/><path d="M${x} ${hor - h + 12}H${x + w}M${x} ${hor - h / 2 + 6}H${x + w + 14}" stroke="${c2}" stroke-width="3"/>`;
      }
      const r = near(g, 6);
      out.push(mesas, marks(r.y), nearPath(r, red ? '#e7c19a' : '#d8cba2'));
      break;
    }
    case 'beach': {
      const r = near(g, 6);
      out.push(hill(ridge(hor + 4, 10, 5, 3, seed, bottom), WARM.has(e.climate) ? '#f0d29a' : '#c9c2ad'), marks(r.y), nearPath(r, WARM.has(e.climate) ? g : '#d9d2bc'));
      break;
    }
    default: {
      // country, lake, snow, tundra, desert, tropical
      const pal: Record<string, [string, string]> = {
        snow: ['#e3ecf5', '#f6f9fc'], tundra: ['#e6ecef', '#bcc7a2'], desert: ['#efcf94', '#f4dcaa'], tropical: ['#9fd27a', '#a9d97e'],
        lake: ['#b5d78e', '#a9d27e'], country: ['#bcdf92', '#a5d07a'],
      };
      const [cf, cn] = pal[e.biome] ?? pal.country;
      const far = ridge(hor + 2, e.biome === 'desert' ? 22 : e.biome === 'snow' ? 26 : 22, 4, 7, seed, bottom);
      const r = near(cn, 12);
      out.push(hill(far, cf), marks(r.y), nearPath(r, cn));
    }
  }
  const body = out.join('');
  // a solid copy underneath (only wobbly), the textured one on top: the grain never lets the sky shine through
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PANW} ${bottom}" width="${PANW * 2}" height="${bottom * 2}"><defs>${waxFilter(11, 1.4)}<filter id="wob" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".08" numOctaves="2" seed="11" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="1.4" xChannelSelector="R" yChannelSelector="G"/></filter></defs><g filter="url(#wob)">${body}</g><g filter="url(#wax)">${body}</g></svg>`;
}

/** A colour as it looks at night / at sunset (the same mix the pictures get in shade()). */
function tint(hex: string, dark: number, warm: number) {
  let c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  c = mix(c, [255, 140, 70], warm * 0.22);
  c = mix(c, [22, 30, 74], dark * 0.58);
  return rgb(c);
}
let layerCtx: CanvasRenderingContext2D | null = null;
/** A spare drawing layer the size of the cam, reused every frame. */
function layer(w: number, h: number): CanvasRenderingContext2D {
  if (!layerCtx || layerCtx.canvas.width !== w || layerCtx.canvas.height !== h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    layerCtx = c.getContext('2d')!;
  }
  return layerCtx;
}
let grainCanvas: HTMLCanvasElement | null = null;
/** A little speckle texture for the ground, made once. */
function grain(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 700; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(80,50,20,.10)' : 'rgba(255,255,255,.16)';
    g.fillRect(Math.random() * 96, Math.random() * 96, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
  return (grainCanvas = c);
}

// ───────── moving things ─────────
interface Prop { id?: number; name: string; seed: number; side: number; lx: number; z: number; ly?: number; sign?: HTMLCanvasElement | null; size: number }
// Kugo walks towards the camera, so things appear beside the camera (z = ZNEAR) and fall behind to the horizon.
const ZFAR = 14;
const ZNEAR = 0.45;
let signIds = 0;

/** Things by the road (land side) and, at the beach or a lake, on the water side (left). */
function propsFor(e: Env): { land: string[]; water: string[] } {
  const look = COUNTRY[e.cc];
  const warm = WARM.has(e.climate);
  const base: Record<Biome, string[]> = {
    city: ['house', 'house', 'house', 'house', 'shop', 'shop', 'tower', 'tower', 'lamp', 'tree', 'lamp', 'fountain', 'bench', 'bicycle', 'mailbox', ...(['IT', 'FR', 'ES', 'PT', 'GR', 'HR', 'VN', 'TW'].includes(e.cc) ? ['vespa', 'vespa'] : []), ...(['NL', 'DK', 'BE', 'DE'].includes(e.cc) ? ['bicycle', 'bicycle'] : [])],
    country: ['tree', 'tree', 'appletree', 'bush', 'flower', 'house', 'cow', 'sheep', 'fence', 'rock', 'mailbox', 'bench', 'rabbit'],
    farmland: ['haybale', 'sunflower', 'fence', 'tree', 'house', 'cow', 'haybale', 'tractor', 'scarecrow', 'sheep', 'appletree'],
    mediterranean: ['cypress', 'olivetree', 'vine', 'cypress', 'house', 'flower', 'vespa', 'bench'],
    forest: ['pine', 'pine', 'pine', 'bush', 'rock', 'mushroom', 'deer', 'rabbit'],
    mountain: ['pine', 'rock', 'pine', 'rock', 'cow', 'sheep', 'chalet'],
    snow: ['snowpine', 'snowpine', 'snowman', 'rock', 'deer'],
    tundra: ['rock', 'grass', 'reindeer', 'rock', 'reindeer'],
    desert: CACTUS_LANDS.has(e.cc) ? ['cactus', 'rock', 'cactus'] : CAMEL_LANDS.has(e.cc) ? ['rock', 'palm', 'camel', 'rock'] : ['rock', 'palm', 'rock'],
    rocky: CACTUS_LANDS.has(e.cc) ? ['rock', 'cactus', 'tumbleweed', 'grass'] : ['rock', 'tumbleweed', 'grass', 'rock'],
    savanna: ['acacia', 'grass', 'acacia', 'giraffe', 'grass'],
    rainforest: ['jungletree', 'fern', 'jungletree', 'parrot', 'fern', 'palm'],
    tropical: ['palm', 'palm', 'bush', 'flower'],
    beach: warm ? ['beachumbrella', 'shell', 'sandcastle', 'starfish', ...(e.climate === 'rainforest' || e.climate === 'savanna' ? ['palm', 'palm'] : [])] : ['rock', 'grass', 'shell', 'lighthouse', 'rock'],
    lake: ['reeds', 'tree', 'bush', 'reeds', 'flower', 'bench', 'rabbit'],
    sea: ['buoy', 'boat', 'fish'],
    sky: ['cloud', 'cloud', 'cloud'],
  };
  const land = [...base[e.biome]];
  // seasons and festivities (things that fit the place only)
  if (!['sea', 'sky'].includes(e.biome)) {
    const cold = (e.weather?.temp ?? 10) < 5 || ['snow', 'tundra', 'mountain'].includes(e.biome);
    const plants = new Set(['butterfly', 'flower', 'sunflower', 'sakura', 'tulip', 'appletree', 'mushroom', 'pumpkin', 'marigold', 'rose']);
    const green = ['country', 'farmland', 'mediterranean', 'lake', 'forest', 'mountain', 'city'].includes(e.biome);
    for (const p of e.fest.props) {
      if (p === 'snowman' && !cold) continue;
      if (p === 'icecream' && !['city', 'beach', 'country', 'lake', 'mediterranean'].includes(e.biome)) continue;
      if (plants.has(p) && !green) continue;
      land.push(p);
    }
  }
  if (!['sea', 'sky'].includes(e.biome)) for (const s of look?.snacks ?? []) if (!(s === 'palm' && ['snow', 'tundra', 'forest'].includes(e.biome))) land.push(s);
  const water = e.biome === 'beach' ? ['boat', 'buoy', 'fish'] : e.biome === 'lake' ? ['swan', 'reeds', 'boat'] : [];
  return { land, water };
}

const FOOD = new Set(['pizza', 'espresso', 'baguette', 'croissant', 'cheese', 'pretzel', 'beer', 'sausage', 'chocolate', 'waffle', 'paella', 'orange', 'tart', 'teapot', 'teacup', 'dumpling', 'goulash', 'sushi', 'ramen', 'curry', 'hotdog', 'taco', 'avocado', 'banana', 'pineapple', 'coconut', 'kiwi', 'mate', 'olive', 'fish']);
const FOOD_WORD: Record<string, string> = { teapot: 'tea', teacup: 'tea', espresso: 'coffee', tart: 'pastries', dumpling: 'dumplings', olive: 'olives', hotdog: 'hot dogs', taco: 'tacos', orange: 'oranges', banana: 'bananas', fish: 'fish' };
const GREET: Record<string, string> = {
  IT: 'ciao Italia!', FR: 'bonjour la France!', ES: '¡hola España!', PT: 'olá Portugal!', DE: 'hallo Deutschland!', AT: 'servus Österreich!',
  CH: 'grüezi Schweiz!', NL: 'hallo Nederland!', BE: 'bonjour, hallo!', GB: 'cheerio!', IE: 'dia duit!', GR: 'yassou!', TR: 'merhaba!',
  PL: 'cześć Polsko!', CZ: 'ahoj!', SK: 'ahoj!', HU: 'szia!', SI: 'živjo!', HR: 'bok!', RS: 'zdravo!', BA: 'zdravo!', RO: 'salut!',
  BG: 'zdravei!', AL: 'përshëndetje!', SE: 'hej Sverige!', NO: 'hei Norge!', DK: 'hej Danmark!', FI: 'moi Suomi!', IS: 'halló!',
  EE: 'tere!', LV: 'sveiki!', LT: 'labas!', UA: 'pryvit!', RU: 'privet!', JP: 'konnichiwa!', CN: 'nǐ hǎo!', KR: 'annyeong!',
  IN: 'namaste!', TH: 'sawasdee!', VN: 'xin chào!', ID: 'halo!', MY: 'selamat datang!', PH: 'mabuhay!', BR: 'olá Brasil!',
  MX: '¡hola México!', AR: '¡hola Argentina!', US: 'howdy!', CA: 'hello / bonjour, Canada!', EG: 'salaam!', MA: 'salaam!',
  KE: 'jambo!', TZ: 'jambo!', ZA: 'howzit!', AU: "g'day mate!", NZ: 'kia ora!', IL: 'shalom!',
};
// Fun lines, mixed with the ones about the situation. {to} {from} {country} {km} are filled in.
const DUCK_LINES = [
  'left foot, right foot, left foot…', 'tiny legs, big world', 'do ducks get blisters?', 'I should have packed more bread',
  'who needs a map anyway', 'photo for the album!', "today's goal: don't get lost", 'honk honk', 'living my best duck life',
  'small steps, big adventure', 'I am speed (4.8 km/h)', 'collecting facts, one city at a time', 'waddle waddle waddle',
];
const DUCK_PUNS = [
  'what the duck is going on?', "I'm on a roll… a bread roll", 'just winging it', "don't ruffle my feathers",
  'keep calm and waddle on', 'water you looking at?', 'this trip is quackers', 'a duck-tour, literally', 'feather forecast: fabulous',
  "I'm not lost, I'm on a duck-tour", 'quack-tastic views', 'egg-cellent progress', 'fowl weather? never heard of it',
  'bill me later', 'mallard-ly adjusted', 'duck, duck, goes!', 'quack of all trades', 'beak performance',
  'the early duck gets the bread', 'in-quack-ible journey', 'let it bill, let it bill', 'feeling down? I have plenty',
  'duck-umentary in progress', 'quack-packing through {country}', 'my GPS says: quack', 'web-footed and fancy-free',
  'nothing can quack my spirit', 'ducking awesome', 'get your ducks in a row', 'a waddle a day keeps the boredom away',
  'water off a duck\'s back', 'pond-ering the meaning of life', 'bread-y or not, here I come', 'what a quack-cident',
  'duck-ling-ering in {country}', 'I paddle, therefore I am', 'emotional support duck, on tour', 'certified good duck',
  'quack quack, that\'s my whole review', 'small duck, big dreams', 'fluff-powered since day one', 'one small step for a duck…',
  'tail feathers: shaking', 'putting the "waddle" in "worldwide"', 'not a goose. please.', 'beak to the wind',
  'I came, I saw, I quacked', 'quackers about {to}', 'ruffled but unstoppable', 'feathers up, beak forward',
  'quack-ing on with my journey', "duck it, let's go", "I'm a fowl-time traveller", 'webbed it, nailed it', 'this is un-beak-lievable', "having a quackin' good time", 'my favourite exercise? the duck-walk', 'down for anything', "I'm kind of a big deal… for a duckling", 'beak-ause I can', "don't be a bird-brain, bring snacks", 'eggs-ploring {country}', 'feather-weight champion of walking', "I'm on cloud quack", "what's up, duck?", 'quack-ademy award for best walk', 'duck-licious scenery', 'toe-tally webbed out', 'hatch a plan, then waddle', 'ready, set, waddle!', "that's quack-a-licious", 'pond-erful day', "ducktor's orders: keep walking", 'a little bit quackers, a lot adventurous', 'talk to the wing', 'feather by feather, mile by mile', 'go big or go to the pond', "quack-ity quack, don't look back", "who's a good duck? me", 'bill-ieve in yourself', 'the quack-est route to {to}', 'goose bumps? no, duck bumps', 'paddle-ing through life', 'I fluff, therefore I am', 'plumage on point', 'egg-stra miles today', 'wing it till you make it', "I'm just a duck, standing on a road, asking for bread", 'be the duck you want to see in the world',
  "duck yeah!", "this road is un-fowl-gettable", "I'm feeling eggs-tra today", "totally quacked up", "a beak-utiful day", "feathered and fearless", "don't count your ducklings before they hatch", "sitting duck? no, walking duck", "lucky duck, that's me", "the quack is back", "just ducky", "odd duck, proud of it", "duck and roll", "quack attack!", "what a time to be a duck", "leader of the pack (of one)", "no fowl play here", "duckin' and divin' through {country}", "mallard of the road", "breadwinner? I wish", "I'm bill-ding character", "quack heads unite", "for the love of ducks", "beaking news: still walking", "I'm a real fowl-lower of the road", "talons? no. webs.", "coast to coast, quack to quack", "dabbling in adventure", "out of my shell and onto the road", "ducky see, ducky do", "such a quack-tivity", "fowl-ow your dreams", "quack-ward but lovable", "waddle you doing today?", "my plans? quack-ually none", "I'm egg-cited for {to}", "there's no place like foam", "no duck left behind", "whale hello there… wait, wrong animal", "duck tales, chapter {km}",
  "quack to basics", "I'm on a quack-mission", "born to waddle", "a fowl lot of fun", "feather report: sunny vibes", "eggs-actly where I want to be", "quack-o-meter: maximum", "duck-tastic voyage", "plucky and lucky", "bill of rights: right to snacks", "waddle on, waddle off", "quackers for {country}", "duckin' amazing", "hatched for adventure", "my beak's on the prize", "a quack in time saves nine", "feeling quacky", "what's quackin', {country}?", "drake it till you make it", "all ducks on deck", "the duck stops here (not really)", "in the duck of time", "quack-tually having fun", "bring me bread or bring me nothing", "rubber duck? no, road duck", "nice quack!", "yolk's on you", "beak boss", "pond life? road life", "quack and forth", "duckumentary, season 2", "eggs-istential walk", "feather-ly fine, thanks", "no quack-tions asked",
  "it's a fowl world after all", "quacktastic voyage, part {km}", "plume with a view", "fluff and tumble", "duck-tor who?", "quack in the saddle", "the fast and the feathery", "fowl-ty towers", "pride and preen-judice", "the quack knight", "harry pond-er", "lord of the wings", "the great quack-sby", "around the world in 80 waddles", "twenty thousand leagues under the pond", "the old duck and the sea", "of mice and mallards", "a tale of two ponds", "the wonderful wizard of paws… I mean webs", "beak-ing bad (just kidding, I'm good)", "duck-to-duck service", "breaking quacks", "game of ponds", "the lord of the puddles", "mallard-y of the century", "quack-tion movie star", "duck in a million", "the duck of all trades", "so quack-y today", "beak-ause of you", "webbed and wonderful", "fowl-st of luck to me", "eggs-pect the unexpected", "quack, quack, who's there?", "feather-brained? feather-BRILLIANT", "goosebumps-free since forever", "bill-ionaire in adventures", "wing and a prayer", "duck soup for the soul", "quack-ing up the miles", "a spoonful of breadcrumbs", "the quack heard round the world", "duck, duck, adventure", "quackintosh coat needed", "ducks before trucks", "waddleicious", "a duck's gotta do what a duck's gotta do", "pato, canard, Ente, anatra: still me", "quack, paddle, repeat", "yolo: you only waddle once",
  "quack of dawn patrol", "feathered and focused", "a wing and a waddle", "duck, set, go!", "I'm egg-ceptionally happy", "beaking all the records", "in my fluff era", "the duck-est route possible", "quack it up a notch", "it's all water under the duck", "quack-er jack attack", "fowl-filled adventures", "just a duck doing duck things", "bill-board: waddling ahead", "hatching new plans", "my tail says hi", "fowl-proof plan", "eggs-hausted? never", "pond-erous thoughts, light feet", "quack-ademic walking", "feathers in the wind", "I've got the quack factor", "duck, meet world. world, meet duck", "plumage power", "the quack side of the moon", "duck-tective on the case of the missing bread", "web-tastic", "in fowl swing", "quack-ing good company (me)", "one fine-feathered friend", "duck about town", "beak-a-boo!", "I'm the cream of the quack", "egg-cellent choice of road", "featherlight and fearless", "born in a nest, raised on the road", "plucky little walker", "the quack stops here… just kidding", "don't be such a goose", "mallard-y madness", "quack of the town", "let the good times waddle", "eggs and bacon? no thanks, I'm a duck", "a duck with a plan", "wing commander", "I'm not fowl, I'm fabulous", "quack-cident waiting to happen", "nest best thing", "feather-weight, heavy dreams", "duck-pacito", "waddle-ution of a duck", "beak-ause the road is there", "fluffy but fierce", "the bill-iant one", "pond-erosa", "quack-a-doodle-doo (wrong bird)", "eggs-pedition mode", "paddle your own canoe", "duck it, I'm going anyway", "quackin' all over the world", "this duck has places to be", "I'm a smooth quack-erator", "quack-ward silence", "the quack attack is back", "egg-cellency, the duck", "fowl-ly committed to walking", "feather report: fabulous with a chance of fluff", "quack-y road", "featherbrain? featherGENIUS", "ducking around", "no quack, no glory", "beak me up, Scotty", "ducks just wanna have fun", "a quack a day", "quack-er barrel", "featherstorm of joy", "tail-ored for adventure", "the quackening", "wing-ing through {country}", "the wild duck chase", "duck-ing excellent", "pondering the pond-ering", "quack-tus in the desert", "yolk of the day", "a wing-ding of a day", "fluffed and ready", "splish splash, here I dash", "beak-y business", "feathers > fur", "I'm a quack-a-holic", "waddle you know, it's {to}", "duckling, assemble!", "just a fluffball on a road", "pecking order: me first", "billion-dollar beak", "quack-ity speed", "fowl weather friend", "nesting instinct: off. wandering instinct: on", "quack-in-the-box", "featherbed? no, road bed", "ducks in the city", "plume-tastic", "waddle it be?", "let's get quackin'", "the duck side", "duck-tional reality", "quacking good news", "egg-actly right", "the fluff is real", "feather-fabulous", "I'm a lucky ducky", "quack-a-lackin'", "wings up!", "billed for adventure", "the quack-ster", "mallard-ed by joy",
  "quack-tion figure", "pond-tastic voyage", "fluff-ing amazing", "duck-ling around", "beak-hind schedule? never", "wing-ing it, as usual", "quack you very much", "duck-a-licious", "the duck-tator of fun", "egg-zactly", "fowl-ow me", "feather-brained schemes", "bill-y the kid", "quack-shot", "pluck-y streak", "mallard-o-rama", "waddle-o-rama", "duck-o-mania", "quack-tacular", "egg-stravaganza", "nest-ling into the road", "ducky business", "duck-lightful", "the great waddle", "quack-ers and cheese", "in a pickle? in a puddle", "pond-emonium", "beak-aboo, I see you", "fowl-lowing my dreams", "quack-erjack", "feather-flocking fun", "web-ulous", "duck-oration day", "fluff-tastic", "beak-y and proud", "the quack-pack", "bill-ieve it or not", "pond-ering everything", "egg-cited, as always", "quack-alicious",
  "quack-tivated", "eggs-plore more", "fluff-ilment", "duck-umentary narrator: me", "waddle-icious views", "beak-oming a legend", "pond-erful life", "quack attack mode", "duck-elightful journey", "web-tastic voyage", "fowl-y amazing", "egg-squisite", "the fluff-ening", "quack-dorable", "duck-uccino please", "beak-autiful scenery", "waddle-tastic", "pond-tificating", "quack-tastrophe avoided", "egg-cellent vibes only", "fluff-a-licious", "duck-rageous", "bill-tastic", "quack-erific", "feather-tastic", "duck-diddly-doo", "waddle-mania", "egg-straordinary", "quack-tual facts", "pond-ifically yours", "duck-ventures await", "wing-tastic", "beak-ing in the sun", "quack-a-lot", "fowl-ly prepared", "fluff-ed to perfection", "quack-onomics: bread = happiness", "duck-ling down the road", "egg-straterrestrial walker", "waddle-wonderland",
  "what the duck just happened?", "duck around and find out", "I don't give a duck", "duck this hill in particular", "duck me, that's a long road",
  "absolutely ducking gorgeous", "ducking hell, it's {km} km", "oh for duck's sake", "holy duck!", "duck off, rain", "un-ducking-believable",
  "motherducker, my feet hurt", "well, I'm ducked", "zero ducks given", "I have no ducks left to give", "running out of ducks to give",
  "what the actual duck", "duck yeah, new city!", "ducking legend, that's me", "shut the duck up, pigeon", "go duck yourself, headwind",
  "this is ducking amazing", "duck it, I'm walking anyway", "ducked up my map again", "who the duck put this hill here?",
  "duck the haters, waddle on", "ducking finally!", "absolute ducking chaos", "what in the ducking world", "duck's sake, another roundabout",
  "duck me sideways, look at that view", "ducking brilliant", "where the duck am I?", "you ducking did it, Kugo", "duck, I forgot my bread",
  "this weather is ducked", "I'm so ducking tired", "duck. duck. duck. goose? no. duck", "fan-ducking-tastic", "abso-ducking-lutely",
  "un-ducking-stoppable", "too ducking cute to quit", "ducking around in {country}", "duck the plan, follow the votes",
  "for duck's sake, more stairs?", "ducking magnificent sunset", "no ducking way, it's {to}!", "how the duck is it already {km} km?",
  "a ducking masterpiece of a road", "duck off, mosquitoes", "I'm the ducking main character", "big ducking energy",
  "ducked if I know where we're going", "who gives a duck? me. I give one duck", "duck it, snack break", "that was ducking close",
  "ducking delightful", "every ducking step counts", "ducking hell, a goose!", "keep calm and duck on", "duck all, I'm happy",
  "mind your own ducking business, crow", "shut up and waddle", "duckin' amazing views", "oh duck, oh duck, oh duck", "I'm a duck of all trades",
  "feeling quackful today", "duck tales, live edition", "quack-tastic voyage", "billionaire? no, bill-ionaire", "a duck walks into a town…",
  "quack me up, Scotty", "I'm not lost, I'm quacksploring", "water off a duck's back", "duck soup? NO", "lame duck? never",
  "sitting duck? walking duck!", "duck and cover (my eyes from the sun)", "rubber duck on tour", "pond-ering life", "pondemic of happiness",
  "fowl play detected", "eider way, I keep going", "mallard-y of the road", "wing commander reporting", "quackers about travel",
  "a real quack-pot idea, this trip", "beak to the future", "tail feathers in the wind", "the mighty ducks of {country}",
  "nobody duck-umented this road", "quack-a-doodle-do? wrong bird", "egg-straordinary scenery", "webbing my way through {country}",
  "duck-tor's orders: keep walking", "this is my duck-umentary", "quackademy award performance", "ducktective on the case", "goosebumps? duckbumps",
  "wad-dle you know, another km", "flock yeah", "pond-erful", "quacktually, I know the way", "in-duck-tion complete", "un-flappable",
  "fowl-ow me for more", "featherlight footsteps", "duck-ling it out",
];
const NERD_LINES = [
  'may the flock be with you', 'to boldly waddle where no duck has waddled before', 'one does not simply waddle into {to}',
  "it's dangerous to go alone. take bread", 'this is the waddle', 'I\'ll be back… with bread', 'Houston, we have a puddle',
  'winter is coming. pack a scarf', 'all your bread are belong to us', 'achievement unlocked: {km} km to go', 'loading next city… 99%',
  'the duck abides', 'resistance is futile. so is stopping', 'I am inevitab-, I mean, on my way', 'not all who waddle are lost',
  'my precious… breadcrumb', 'level up: new country!', 'press Q to quack', 'save point reached', 'side quest: find snacks',
  'a wild city appears!', 'it\'s super effective!', 'insert coin to continue', 'respawning in {to}', 'quack to the future',
  'ducks assemble!', 'one ring to quack them all', 'the cake is a lie. the bread is real', 'game over? never. continue!',
  'set phasers to waddle', 'elementary, my dear duckling', 'there\'s no place like {to}', 'live long and paddle',
  'with great feathers comes great responsibility', 'experience points: +1 city', 'speedrun any%: {from} to {to}',
  "it's-a me, Kugo!", 'the answer is 42 (km?)', 'achievement unlocked: tiny legs of steel', 'new side quest: say hi to a cow', 'hey, listen! the next city is {to}', 'you shall not pass… without quacking', 'I solemnly swear I am up to some waddling', 'by the power of breadcrumbs!', 'the truth is out there (somewhere near {to})', "beam me up, I'll walk instead", "it's a trap! no, it's a road", 'loading… please wait while the duck waddles', 'tutorial complete. open world unlocked', 'critical hit: one more step', 'you have died of dysentery. jk, still walking', 'fast travel disabled. walking it is', 'autosave: {from} → {to}', "a duck has no name. just kidding, it's Kugo", 'plot twist: the real treasure was the waddles we made', 'error 404: snacks not found', 'ctrl+Z the rain please', 'sudo make me a sandwich', 'hello world, I mean hello {country}', 'I know kung-fu. I mean, kung-flu-ff', 'warp pipe not found, walking instead', 'duck-ception: a duck dreaming of walking', "I'm in the matrix and it's full of bread", "gotta waddle 'em all", 'ready player duck', 'hold my bread',
  "I'll get you, my pretty… bread", "I have a bad feeling about this puddle", "why so serious? just waddle", "keep the change, ya filthy pigeon", "are you not entertained?", "you can't handle the waddle!", "to infinity and the next town!", "I see waddling people", "here's quacking at you, kid", "show me the bread!", "say hello to my little friend: the breadcrumb", "inventory: 0 bread, 100 hope", "you require more breadcrumbs", "quest log updated", "boss fight: that big hill", "combo x{km}!", "player 2 has entered the game", "bonus level: {country}", "map unlocked: {country}", "NPC said hi to me!", "high score: still walking", "respawn point: {from}", "patch notes: legs slightly faster", "checkpoint reached!", "running on duck.exe", "the duck is strong with this one", "a long time ago, in a pond far, far away…", "there is no spoon, only beak", "I aim to misbehave (and waddle)", "clever girl… no, clever duck", "winter is here. scarf equipped",
  "it's over 9000! (steps)", "press start to waddle", "you've been quacked", "the force is with my feet", "this is fine. (it's raining)", "I'm the captain now", "engage! (walking mode)", "duck. james duck.", "the duck knight rises", "yer a duck, Kugo", "my spidey sense says: snacks", "is this a JRPG? so much walking", "achievement: touched grass", "speedrun failed: stopped for flowers", "new item: shiny pebble", "loot: one feather", "XP bar: almost full", "ping: 4.8 km/h", "404: brakes not found", "git push origin waddle", "while (alive) { walk(); }", "if (lost) { quack(); }", "// TODO: arrive in {to}", "rubber duck debugging, in person", "have you tried turning the road off and on?", "cache cleared, ready to walk", "firmware update: extra fluff", "Wi-Fi? no. Waddle-Fi", "404 hills not found. oh wait", "beep boop, I am a duck", "fear is the mind-killer, bread is the cure",
  "one small waddle for a duck, one giant leap for duckkind", "I am Groot. I mean, I am duck", "winter is waddling", "wax on, wax off, waddle on", "the first rule of duck club: waddle", "you're gonna need a bigger pond", "I'm king of the world! (of this road)", "nobody puts duckling in a corner", "just keep waddling, just keep waddling", "to waddle, or not to waddle", "elementary, my dear drake", "hasta la vista, {from}", "may the odds be ever in my flavour (bread)", "expecto patronum! (it's a duck)", "accio breadcrumbs!", "wingardium leviosa (still can't fly much)", "Kugo, I am your father. no I'm not", "I find your lack of bread disturbing", "these aren't the ducks you're looking for", "do. or do not. there is no walk", "we're gonna need a bigger map", "life uh, finds a way. so do ducks", "I'll have what she's having (bread)", "you had me at quack", "frankly my dear, I give a duck", "toto, we're not in {from} anymore", "there's no crying in walking", "ET phone pond", "a new hope (for bread)", "the empire quacks back", "return of the duck-i", "the fellowship of the pond", "the two puddles", "the return of the waddle", "honey, I shrunk the duck", "back to the pond", "ghostbusters? duckbusters", "we come in peace (and quack)", "pixel art duck mode", "1-UP!", "combo breaker!", "FINISH HIM… the walk", "the princess is in another town", "all base belong to bread", "keyboard warrior? waddle warrior", "tab, tab, quack", "alt+F4 the hills, please", "console.log('quack')", "npm install bread", "it works on my pond", "stack overflow: too many breadcrumbs", "merge conflict: left foot vs right foot",
  "roads? where we're going we don't need roads. oh wait, we do", "I volunteer as tribute (to walk)", "the spice must flow. the bread must too", "it's dangerous to waddle alone", "kneel before duck!", "this is Sparta! no, this is Treviso. eventually", "there can be only one (duck)", "I'm sorry Dave, I'm afraid I can't stop walking", "open the pod bay doors… to the pond", "the needs of the many outweigh the needs of the bread", "make it so (the walking)", "red shirt? no, yellow feathers", "resistance is fowl-tile", "live long and waddle", "a long time ago in a pond far away", "I've got a bad feeling about this hill", "what is the airspeed velocity of an unladen duck?", "tis but a scratch (on my beak)", "we are the ducks who say quack", "nobody expects the duck inquisition!", "your princess is in another town (again)", "thank you Kugo! but our bread is in another castle", "it's-a me, the duck!", "do a barrel waddle!", "the duck is a lie. no wait, I'm real", "war never changes. walking neither", "would you kindly keep waddling?", "a duck chooses, a pigeon obeys", "the right duck in the wrong place", "stay a while and listen (to me quack)", "you died. just kidding, respawned", "git gud at walking", "praise the sun! (it's out)", "hey you, you're finally awake", "I used to be an adventurer like you… still am", "fus ro quack!", "it's time to d-d-d-duel… with a hill", "gotta catch 'em all (the cities)", "a wild {to} appeared!", "Kugo used WADDLE. it's super effective!", "the cake is a lie but the bread is real", "all your ponds are belong to us", "press F to pay respects to my feet", "team rocket's blasting off again! (with bread)", "I choose you, road!", "LEEROY JENKINS! (but slowly)", "achievement: 100 waddles", "tutorial skipped, walking anyway", "lag spike: stopped to smell flowers", "pause menu: none. this is live", "DLC: new country unlocked", "patch 1.2: added more snacks", "NPC dialogue: quack", "side quest: help a lost cow", "loading screen tip: ducks can't read maps", "critical success: no puddles", "fast travel? I am the fast travel", "new game+: same road, more confidence", "easter egg found (literally)", "the floor is lava, the road is fine", "konami code: up up down down waddle waddle", "hit points: full. bread points: low", "render distance: {to}", "FPS: feathers per second", "sudo waddle --force", "ping {to}… reply in {km} km", "404: destination not found yet", "segmentation fault: step skipped", "undefined is not a duck", "NaN km to go. kidding, {km}", "async waddle() { await arrive(); }", "git commit -m \"walked a bit\"", "rm -rf puddles", "chmod +x legs", "the cloud is just someone else's sky", "there are 10 kinds of ducks: those who walk and those who swim", "CSS: centre this duck", "have you tried waddling it off and on again?", "it's not a bug, it's a feather", "coffee.exe not found. running on bread", "Ctrl+S my progress please", "dark mode: activated (it's night)", "the answer is 42 more steps", "I am the one who quacks", "say my name. Kugo. you're darn right", "winter came. scarf ready", "bow ties are cool. so are feathers", "allons-y! to {to}", "geronimo!", "fantastic! (said with a duck accent)", "I am the night. and the duck", "with great waddle comes great responsibility", "I can do this all day (walk)", "avengers, waddle!", "wakanda? no, Treviso. or wherever", "mischief managed", "it's leviosa, not levio-quack", "you shall not pass (said the puddle)", "one does not simply skip breakfast", "second breakfast? yes please", "my precious bread", "fly, you fools! (I'll walk)", "the eagles are coming! (no, ducks)", "space: the final waddle", "these are the voyages of the duck Kugo",
  "I'm going on an adventure! (said every hobbit and this duck)", "this road is my precious", "red pill or blue pill? breadcrumb", "the matrix has you, duck", "follow the white rabbit (I saw one)", "I know Kung Fu. kidding, I know waddling", "by the beard of Zeus (I have no beard)", "great scott! {km} km!", "when this duck hits 88 km/h… it won't", "just one more level", "quest complete: crossed a bridge", "new achievement: met a cow", "boss battle: headwind", "power-up: found a breadcrumb", "extra life: nap later", "cutscene: duck admires view", "skill tree: walking +1", "mana: full. snacks: empty", "critical hit on that pebble", "inventory full of feathers", "dodge roll! (around a puddle)", "quick save before the hill", "level design: very hilly", "speedrunner tip: don't stop for flowers (I will)", "hello there! (general Kugo)", "I have the high ground (a small hill)", "it's over, puddle! I have the high ground", "duck-ception: we need to go deeper", "I'm the duck that knocks (on {to}'s door)", "winter is coming, so is {to}",
  "initiating waddle sequence", "all systems go!", "houston, the duck has landed (in {to}, soon)", "t-minus {km} km", "mission control, I'm fine", "orbit: ground level", "duck.exe has stopped responding. kidding", "this duck runs on Linux (legs in user-space)", "404: worries not found", "100% uptime on these legs", "latency: 4.8 km/h", "bandwidth: one beak", "reboot complete, waddling resumed", "software update: new quack sounds", "pixel-perfect waddle", "the duck has spawned", "open world, closed shop", "achievement: walked past a castle", "loot box: contains one feather", "inventory: 1 duck, 0 regrets", "dungeon: none. just fields", "choose your fighter: duck", "player one: ready", "insert bread to continue", "bonus stage: downhill!", "high score: most km by a duckling", "easy mode: flat road", "hard mode: hills and headwind", "the duck abides (still)", "may your road be lag-free",
  "it's a trap! (it's a puddle)", "may the forks be with you (lunch time)", "I'll be back… in {to}", "the cake is a lie, the bread is not",
  "it's over 9000 steps!", "achievement unlocked: {km} km", "git commit -m 'walked more'", "there's no place like 127.0.0.1",
  "404: shortcut not found", "hello world, from {country}", "ctrl+z that hill please", "new save point reached", "side quest: find bread",
  "I've got a bad feeling about this road", "do or do not, there is no try. I waddle", "a wild hill appeared!", "it's super effective!",
  "you shall not pass… without a snack", "fly, you fools! (I can't, I walk)", "winter is coming? I'm going south",
  "to infinity and the next village", "elementary, my dear quackson", "resistance is futile, the bread is mine", "the answer is 42 (km today?)",
  "may the odds be ever in my flavour", "I am inevitable. I am a duck", "this is the way (says the map)", "wingardium leviosa? still can't fly",
  "bazinga!", "it's dangerous to go alone, take bread", "a duck has no name", "how you doin', {country}?",
];
const TRAVEL_LINES = [
  'the journey is the destination', 'wander more, waddle often', 'collect moments, not breadcrumbs', 'passport: one feather',
  'postcard from the road', 'I packed light: zero bags', 'travel tip: always bring snacks', 'next stop: adventure',
  'the world is a book and I\'m on page {km}', 'road trip, duck style', 'are we there yet? are we there yet?', 'stretch break? no, keep going',
  'my feet have seen things', 'adventure is out there', 'say yes to new cities', 'lost in {country}, happily',
  'slow travel, the duck way', 'every road leads somewhere', 'wish you were here', 'home is where the pond is',
  'souvenir: one memory, slightly damp', 'the best views come after the longest waddles', 'I left Venice for this?! (yes, worth it)',
  'mile 1, mile 2, mile… quack', 'travel journal: still walking', 'the open road is calling', 'tourist mode: activated',
  'checking out the local bread scene', 'it\'s not a detour, it\'s scenic', 'hydrate! (easy for a duck)', 'sunrise to sunset, step by step',
  'jet lag? I walk, so no', 'checking into a hotel called "under a tree"', "today's itinerary: walk. tomorrow: walk.", 'travelling light: just feathers', 'every step is a postcard', 'new city, new snacks', "I don't need a car, I have feet", 'locals are friendly here', 'got lost? no, found a shortcut', 'free walking tour, guide: me', 'my map has crumbs on it', 'leave only footprints (tiny ones)', "one day I'll write a guidebook", 'five stars for this road', 'walking is my cardio', 'scenic route, always', 'backpack status: imaginary', 'border-hopping is my hobby', "got a ticket to waddle", 'next postcard coming soon', '{km} km. no big deal', 'I collect stamps. postage stamps. ok, city stamps', 'dear diary: walked. was cute.', 'life update: still walking to {to}', 'exploring {country} one waddle at a time', 'my feet: tired. my heart: full', 'vacation mode: permanent', 'plan: none. vibe: excellent', 'travel buddy wanted (must like bread)', "there's always another hill", 'the map said "short walk". the map lied',
  "today's view brought to you by my feet", "the road waddles ever on", "I'm not slow, I'm sightseeing", "every town has a story", "bonjour, ciao, hallo, quack", "miles of smiles", "taking the long way, on purpose", "wanderlust: maximum", "pack your curiosity", "the best souvenir is a good story", "small duck, long road", "I came for the views, stayed for the snacks", "nomad duck life", "my favourite place? the next one", "stepping into {country}", "walking tour of {country}: in progress", "feet: 1, distance: 0… almost", "sunsets taste better after a long walk", "one more town on the list", "new horizon unlocked", "travel slow, see more", "postcards are just tweets for grandmas", "adventure level: high", "checking in from the middle of nowhere", "road snacks: essential", "keep walking, keep wondering", "cartographer duck at work", "on the road again… and again", "what's around the next corner?", "I'll stop when I see the sea. maybe",
  "today's mission: next town", "walking is my love language", "I'd walk 500 more km (maybe)", "my compass points to snacks", "rain or shine, I waddle", "new road, who dis?", "one more step for duckkind", "exploring at the speed of duck", "adventure awaits around the bend", "check-in: still on the road", "kilometre {km} to go, vibes intact", "the best GPS is curiosity", "I left my bread in {from}", "wander, wonder, waddle", "fresh air, fresh feathers", "dawn walker, dusk talker", "walking tours are free if you're a duck", "every hill is a new view", "postcards incoming", "I take the road less waddled", "sights seen: many. snacks eaten: few", "next chapter: {to}", "{country}, you're beautiful", "footprints across {country}", "walking makes the world bigger",
  "two roads diverged in a wood, and I took the one with snacks", "I wandered lonely as a duck", "hope is the thing with feathers", "shall I compare thee to a summer's day? nah, to {to}", "all the world's a stage and I'm waddling across it", "walk like an Egyptian? walk like a duck", "these feet were made for walking", "walking on sunshine (and some puddles)", "here comes the sun, finally", "don't stop me now, I'm waddling", "highway to {to}", "waddle on the wild side", "eye of the duck", "born to be mild", "stayin' alive, stayin' a duck", "don't worry, be ducky", "I will survive (this hill)", "sweet home {country}", "take me to {to}, country roads", "fly me to the moon? I'll walk", "hit the road, duck", "yellow submarine? yellow duckling", "here comes the rain again… umbrella!", "I want to break free (of this puddle)", "every step you take, I'll be waddling", "on the road with no bus", "quack around the clock", "the long and winding road to {to}", "another one waddles the dust", "bohemian waddlesody", "smells like duck spirit", "don't stop believin' (in bread)", "livin' on a prayer and breadcrumbs", "sweet duckling o' mine", "welcome to the jungle… of fields", "I'm walking here!", "rocket duck", "dancing queen of the road", "september? december? whatever, walking", "I just called to say I'm walking", "hello from the far side of {country}", "rolling in the deep… puddle", "shake it off (the rain)", "uptown duck", "waddle this way", "eye of the storm? eye of the duck", "pond and on and on",
  "every road is a love letter to my feet", "heading somewhere, enjoying everywhere", "travel buddies: me, myself and my shadow", "today's souvenir: tired feet", "the best things in life are free (like walking)", "I'm on a road trip, minus the car", "small steps across a big map", "next stop: who knows? (the voters do!)", "road snacks: imagined", "hello road, my old friend", "wherever I go, there I waddle", "miles to go before I sleep", "the woods are lovely, dark and deep (and full of mushrooms)", "I must go down to the sea again (maybe tomorrow)", "over the hills and far away", "I'm a little teapot? no, a little duck", "row, row, row your… feet", "the wheels on the bus? no wheels, just feet", "she'll be coming round the mountain (it's me)", "twinkle twinkle little star, how I wonder how far {to} is", "hey diddle diddle, the duck and the fiddle", "humpty dumpty sat on a wall. I walked past it", "this little duck went to market", "along the river, down the lane", "yellow brick road? beige gravel road", "somewhere over the rainbow, there's bread", "the road not taken? I took it", "travelling light, walking bright", "the scenic route is the only route", "roam, roam, waddle", "on the road to {to}", "a thousand miles start with one waddle", "just a small town duck", "life is a highway, I'm gonna walk it", "born to waddle, forced to rest", "I get around (slowly)", "good vibrations from the road", "wouldn't it be nice to have bread", "surfin' {country}? walkin' {country}", "the sound of silence (and quacks)", "mrs robinson? mr duck", "bridge over troubled puddles", "fifty ways to leave your pond", "let it be (a long road)", "hey duck, don't be sad", "all you need is bread", "help! I need some bread", "yesterday: puddles. today: bread", "here, there and everywhere", "I am the walrus. no, the duck", "come together over {country}", "blackbird singing? yellow duck walking", "across the universe (well, across {country})", "waterloo? I'm going to {to}", "mamma mia, another town!", "take a chance on me (vote!)", "gimme gimme gimme a bread after midnight", "super trouper road", "money money money? bread bread bread", "like a rolling stone, but fluffier", "blowin' in the wind (my feathers)", "knockin' on {to}'s door", "the times they are a-waddlin'", "born in the USA? born in a nest", "dancing in the dark (it's night)", "hungry heart (need bread)", "thunder road? duck road", "wake me up when it's {to}", "boulevard of broken… no, just a nice road", "basket case? bread basket", "seven nation army of one duck", "smells like teen duck spirit", "come as you are, quack as you are", "lithium? feathers-ium", "wonderwall of clouds", "don't look back in anger", "champagne supernova? bread supernova", "song 2: quack quack!", "parklife! (walking through one)", "creep? no, waddle", "karma police? I'm innocent, I'm a duck", "no surprises, just roads", "one more time (one more step)", "get lucky (find bread)", "harder, better, faster, waddler", "around the world, around the world", "digital love for analogue walking", "somebody that I used to know: the pond", "happy! clap if you're a duck", "uptown funky duck", "can't stop the feeling (of my feet)", "rolling, rolling, rolling on the road", "on the road again, again",
  "the road is long, my legs are short, my spirit is huge", "one more hill, then another, then another", "walking: the original slow travel", "every km is a little victory", "road report: smooth, sunny, duck-approved", "I travel for the stories (and the snacks)", "no luggage, no problem", "my trusty feet never let me down", "the horizon is my favourite destination", "a new view every waddle", "I'm the tour guide and the tourist", "today I'm a nomad, tomorrow too", "let's see where the road takes us", "wandering, not lost", "step by step, town by town", "adventure is just walking with a goal", "every crossroads is a choice (the voters choose!)", "the scenery changes, the duck stays cute", "pack light, smile bright", "from pond to pond, coast to coast", "postcard idea: me, here, now", "travel log, day who-knows: still waddling", "a nice road deserves a nice walk", "the map is not the territory, the duck is", "long walks are good for the soul", "off the beaten path, onto the waddled one", "signposts are my best friends", "following my beak", "the world is my pond", "little legs, long legacy", "walking makes every place feel like home", "I'll get there when I get there", "journey before destination", "explorers wanted, ducks preferred", "nothing beats the open road", "I bring the vibes, the road brings the views", "best travel hack: be a duck", "taking memories, leaving footprints", "the trip of a lifetime, one step at a time", "sunshine, road, duck: perfect combo", "tomorrow's road starts with today's step", "each sunrise, a new start line", "the road whispers: keep going", "I travel at the speed of curiosity", "I walk, therefore I see", "there's magic around every corner", "another day, another doorstep", "the more I walk, the more I wonder", "my favourite souvenir: this moment", "heading towards {to} with a happy heart",
  "postcard view, no filter", "map says left, heart says bread", "slow travel, fast heart", "my tiny passport is so full", "next stop: {to}",
  "{km} km and counting", "the road goes ever on", "greetings from {country}", "the best views come after hills",
  "walking is just falling forward gracefully", "no rush, the world waits", "sunscreen? feathers", "local snacks are a must",
  "hiking boots? webbed feet", "every road has a story", "photo stop!", "lost? no, scenic route", "{from} was nice, {to} will be nicer",
  "packing light: just me", "travelling duck, collecting smiles", "a new horizon every hour", "breathing in {country}", "tiny steps, big world",
  "the map is not the territory, it's a snack wrapper",
];
const DUCK_FACTS = [
  'fun fact: duck feathers are waterproof (preening oil!)', 'fun fact: ducks can sleep with one eye open',
  'fun fact: ducklings follow the first thing they see', 'fun fact: a group of ducks on water is called a raft',
  'fun fact: ducks have three eyelids', 'fun fact: ducks live on every continent except Antarctica',
  'fun fact: male ducks are called drakes', 'fun fact: ducks waddle because their legs sit far back',
  'fun fact: ducks can see almost all the way around', 'fun fact: a duck\'s quack does echo',
  'fun fact: ducklings can swim on their first day', 'fun fact: some ducks migrate thousands of km',
  'fun fact: warm blood heats the cold blood going to a duck\'s feet', 'fun fact: duck bills have tiny ridges to filter food',
  'real talk: bread isn\'t great for ducks. peas and oats are!', 'fun fact: some ducks fly faster than cars on a city street',
  "fun fact: ducks have waterproof feathers thanks to a gland near the tail", "fun fact: ducklings are covered in soft down", "fun fact: duck eggs are bigger than chicken eggs", "fun fact: a group of ducks can also be called a paddling", "fun fact: ducks moult and can't fly for a few weeks each year", "fun fact: many ducks dive to find food", "fun fact: duck feet are great paddles but bad high heels", "fun fact: mother ducks lead ducklings in a line", "fun fact: there are over 100 kinds of ducks",
  "fun fact: some ducks nest in trees", "fun fact: duck feathers are some of the warmest down", "fun fact: mallards are ancestors of most farm ducks", "fun fact: ducks have no teeth, just ridges in their bill", "fun fact: ducklings stay together for warmth",
  "fun fact: ducks spend a lot of time preening", "fun fact: ducks can recognise faces of people they know", "fun fact: ducklings start swimming soon after leaving the nest", "fun fact: duck feathers overlap like roof tiles to keep water out", "fun fact: many ducks dabble: tail up, head down", "fun fact: female mallards are the loud quackers",
];
const WHOLESOME = [
  'you\'re doing great today', 'remember to drink water', 'small progress is still progress', 'be kind, like a duck',
  'thanks for watching me waddle', 'every journey starts with one step', 'take a little break, you deserve it', 'you made a duck smile',
  'sending you a tiny quack of support', 'the world is big and beautiful', 'stay curious', 'one step at a time, always',
  'hello to whoever is watching!', 'have a quack-tastic day', 'you\'re my favourite viewer (don\'t tell the others)',
  "proud of you for being here", "it's okay to go slow", "a little rest is part of the journey", "you're braver than you think", "breathe in, breathe out, waddle on", "good things are coming", "your vibe is immaculate today", "you belong here", "high five! (high wing?)", "the world is better with you in it", "thanks for cheering me on", "be your own kind of duck",
  "you look nice today", "you're a star, a tiny duck says so", "rest when you need to", "your effort matters", "you're not alone on the road", "keep going, you've got this", "celebrate the small wins", "sending warm feathers your way", "today is a good day to be kind",
  "you're doing amazing, sweetie", "drink some water, friend", "the world needs your smile", "a duck believes in you", "it's okay to have a slow day", "you're stronger than you know", "small steps still count", "thank you for being here", "you are enough", "keep your head up, your beak high", "every day is a fresh start", "it's okay to rest your feet", "you bring light to this road", "be gentle with yourself today", "your kindness travels far", "hey, you've got this", "look how far you've come", "I'm proud of you, from one walker to another", "take a deep breath. good", "sending you the fluffiest hug",
  "you're the reason this duck keeps walking", "smile, a duck is cheering for you", "it's a great day to try something new", "you're allowed to take it slow", "kindness looks good on you", "you make the internet nicer", "somewhere, a duck is proud of you (it's me)", "have you laughed today? here: quack", "the best is yet to come", "thanks for the company on this walk",
  "you're doing great today", "thanks for walking with me", "you make this pond warmer", "be kind, you'll get bread", "one more step, together",
  "take a break if you need it", "sending you tiny duck hugs", "you're my favourite viewer",
];
const THOUGHTS = [
  'do fish think I\'m weird?', 'if I walk backwards, do I un-travel?', 'are clouds just sky sheep?', 'do cows know they\'re famous?',
  'what if the road is walking me?', 'is a puddle a tiny sea?', 'do trees get bored standing still?', 'who decided bread was so good?',
  'how many steps is {km} km? (a lot)', 'is the horizon running away from me?', 'are hills just lumpy roads?', 'do snails envy me?',
  'what does {to} smell like?', 'is that cloud shaped like a duck?', 'can I swim the whole way? probably not', 'why is the grass so green here?',
  'wonder if {to} has a pond', 'do ducks dream of flying… or walking?', 'imagine being a pigeon. couldn\'t be me', 'should I learn the local quack?',
  '*happy quacking*', '*waddles intensely*', '*shakes off feathers*', '*hums a walking song*', '*stops to sniff a flower*',
  '*determined waddling*', '*tiny victory dance*', '*looks at the map, nods confidently*', '*quacks at a passing bird*', '*fluffs up*',
  "if a duck walks in a forest and no one sees it, is it still cute? yes", "do the stars count my steps?", "maybe {to} has bread shops", "is the moon following me?", "why do roads have lines? for ducks to follow", "what if every town gave me a hat?", "could I outrun a snail? easily", "the sun is just a big egg yolk", "clouds are sky pillows", "maybe I'll meet another duck today", "what do sheep talk about?", "do roads ever end?", "how far is the horizon really?", "maybe I'm the main character", "is a lake just a big puddle with ambition?", "*counts steps, loses count*", "*admires own reflection in a puddle*", "*waves at a cow*", "*practises a fancy quack*", "*hops over a crack*", "*sneezes cutely*", "*pretends to be a plane*", "*does a little spin*", "*checks the map upside down*", "*waddles a bit faster*",
  "*yawns, keeps walking*", "*checks if anyone is watching, quacks*", "*steps carefully over an ant*", "*inspects a pebble*", "*whistles badly*", "*air guitar solo*", "*practises a bow for {to}*", "*wiggles tail feathers*", "*pretends the road is a catwalk*", "*says hi to a fly*", "do ducks have a favourite colour? yellow, obviously", "is a sunflower a sun or a flower?", "what if pebbles are tiny mountains?", "if I quack in {country}, is it a different accent?", "do clouds ever get tired?", "are footprints just my autograph?", "maybe bread grows on trees somewhere", "how many ducks fit in {to}?", "what's the opposite of a duck? a kcud", "is wind just the sky breathing?", "maybe rivers are roads for fish", "do mountains know they're big?", "why is it called rush hour if nobody moves?", "should I start a duck band?", "what would a cow ask me?", "is this what humans call cardio?", "do I look taller from far away?",
  "do cows think I'm a tiny yellow cow?", "is the sky a giant pond upside down?", "what if I'm the cloud's favourite duck?", "would a snail race me? I'd let it win", "if roads could talk, they'd say \"ouch, tiny feet\"", "maybe the moon is a big piece of bread", "how do birds know where to fly? I use votes", "is gravity why I can't fly much?", "what if my shadow walks me?", "do pebbles have names?", "how many quacks to {to}?", "maybe {to} will throw me a party", "is a rainbow a road for clouds?", "who taught the river to flow?", "are trees just tall bushes?", "do ducks have birthdays? I'm declaring one", "maybe the wind is cheering for me", "would I like snow? it's cold rain", "is a fog just a lazy cloud?", "can I trade quacks for bread?", "does the road know my name now?", "maybe every town has a secret pond", "is walking just controlled falling?", "I wonder what's for dinner in {country}", "what if I'm walking in circles? (I'm not)", "are mountains just piles of stubbornness?", "maybe hills are the earth's goosebumps", "is the sea just a pond that kept going?", "would a fish like walking?", "do street lamps get lonely at night?", "*stretches tiny wings*", "*looks around suspiciously*", "*sings to self*", "*kicks a little pebble*", "*does the duck shuffle*", "*nods at a passing tree*", "*poses for the camera*", "*pretends to read a map*", "*splashes in a tiny puddle*", "*hums the theme of an imaginary film*", "*practises a dramatic sigh*", "*marches like a soldier*", "*tiptoes past a sleeping cat*", "*gives a thumbs up (wing up)*", "*inspects own tail*", "*does a little jump*", "*bows to the audience*", "*looks at the horizon heroically*", "*counts clouds*", "*tries to whistle, quacks instead*",
  "if I had pockets, I'd fill them with seeds", "do fences keep cows in or ducks out?", "what if roads are just long puddles that dried?", "maybe stars are distant bakeries", "do bridges get dizzy?", "is a mountain just a hill that showed off?", "I wonder if trains wave back", "what if clouds are made of feathers?", "do houses dream of travelling?", "maybe pigeons are just city ducks", "are there duck astronauts?", "should ducks have passports? I'd collect stamps", "I wonder who lives in that house", "if I wear sunglasses, am I a cool duck?", "what if wind is just air in a hurry?", "are snails always late?", "do the hills mind me walking on them?", "is that rock older than {country}?", "I wonder if {to} has a duck museum", "can a duck be a tourist and a local at once?", "*wiggles toes*", "*fluffs up against the wind*", "*gives a tiny salute*", "*hops on one foot for fun*", "*stares at a cloud for too long*", "*sniffs the air like a detective*", "*practises a royal wave*", "*quacks a little tune*", "*admires a dandelion*", "*does a mini moonwalk*", "*bumps into a leaf, apologises*", "*sits for one second, gets up again*", "*poses heroically on a rock*", "*checks imaginary watch*", "*waves at the camera*", "*hugs a tiny flower (gently)*", "*pretends to surf the wind*", "*whispers \"we're almost there\"*", "*stomps happily in a puddle*", "*shakes tail, continues*",
];
const JOKES = [
  'why did the duck cross the road? to get to {to}', 'what do you call a clever duck? a wise quacker',
  'what time does a duck wake up? at the quack of dawn', 'what do ducks watch on TV? duck-umentaries',
  'what do you call a duck that steals? a robber ducky', 'why are ducks good detectives? they quack every case',
  'where do ducks keep savings? in a riverbank', 'what\'s a duck\'s favourite snack? cheese and quackers',
  'how do ducks pay? they put it on their bill',
  'why did the duck get a ticket? fowl parking', 'what\'s a duck\'s favourite dance? the quackstep',
  'what do you call a duck on a road trip? a ducktourist', 'what\'s a duck\'s favourite game? quack-a-mole',
  'why did the duck sit on the clock? to be on time… for {to}',
  "what do you call a duck with a big wallet? a bill-ionaire", "why did the duck go to the doctor? it felt a little down", "what do ducks eat with soup? quackers", "what's a duck's favourite movie? the godfeather", "how does a duck buy lipstick? it puts it on its bill", "why was the duck kicked out of class? fowl language", "what do you call a duck that loves fireworks? a firequacker", "why don't ducks tell jokes while flying? they'd quack up", "what did the duck say to the comedian? you quack me up", "where do ducks go on holiday? to the beach-quack", "what do ducks wear to weddings? duck-sedos", "why did the duck become a spy? it was good at duck-tecting", "what do you call a duck who's always on time? a punk-tual duck", "what's a duck's favourite ballet? swan lake (jealous)",
  "what do you call a duck in a rocket? a space quacker", "why did the duck paint itself? to be a work of quack", "what's a duck's favourite drink? quack-a-cola", "what do you call a duck that gets all A's? a wise quacker", "how do ducks fix things? with duck tape", "what do you call a duck on a skateboard? a skate-quacker", "why do ducks make good DJs? they love quack beats", "what do ducks say before dinner? bon a-beak-tit", "what do ducks do on Halloween? go trick-or-treating for quackers", "what did the duck say to the baker? bill me", "why did the duck cross the playground? to get to the other slide", "what's a duck's favourite instrument? the quack-ordion", "where do sick ducks go? to the ducktor", "what do you call a duck who tells jokes? a quack-median", "why did the duckling go to school? to become a wise quacker", "what's a duck's favourite sport? waddle-ball", "what do ducks wear in the rain? quack-intoshes", "why did the duck get a job? to pay the bills", "what's a duck's favourite candy? quack-o-late", "how do you make a duck laugh? tell it a quack-up joke", "what's a duck's favourite exercise? pond-ups", "why don't ducks ever get lost? they always follow the quack",
  "what do ducks call a long walk? a waddle-thon", "why did the duck refuse dessert? it was stuffed with quackers", "what do you call a duck that likes to fight? a quack-boxer", "how do ducks send messages? by quack-mail", "what's a duck's favourite song style? quack and roll", "why did the duck stay home? it was feeling a bit fowl", "what do you call a ghost duck? a quack-ula", "where do ducks go to study? the duck-tionary", "what do ducks use for selfies? a beak-phone", "why are ducks so calm? they let it all slide off their backs",
  "why did the duck cross the road? votes", "what do ducks watch? duck-umentaries", "where do ducks invest? the stork market",
  "why do ducks have feathers? to cover their butt quacks", "what's a duck's favourite snack? cheese and quackers",
  "what do you call a duck that steals? a robber duck", "why was the duck arrested? fowl play", "what do ducks say at parties? let's get quacking",
  "what do you call a duck DJ? a quack-ster mix", "what do ducks do before dinner? they say grace… and bill",
  "what kind of doctor is a duck? a quack", "why did the duck get a ticket? speeding on the bill-way", "how do ducks fix things? duck tape",
];
const FOOD_LINES = [
  "is it snack o'clock yet?", "dreaming of a giant bread roll", "peas, please!", "I'd trade a feather for a cracker", "oats: the duck superfood", "lunch plan: something green", "breakfast of champions: dew and determination", "tummy says: find a bakery", "smells like fresh bread somewhere", "would eat a whole lettuce right now", "a bowl of peas would be perfect", "the local bakery better be open", "food is fuel, and I'm running on vibes", "snack break in 3… 2… 1… never mind, walking", "corn! I'd do anything for corn", "picnic by the road? yes please", "water: the only drink I need", "I could eat a horse. I mean, a seed", "my dinner dreams are full of grapes", "duck menu: seeds, greens, a little bug", "fancy restaurant? no, fancy puddle", "chef's kiss to this road", "all this walking makes me hungry", "note: try the local food in {country}", "taste-testing {country}, one snack at a time",
];
const NATURE = [
  "look at that tree, it's waving!", "the clouds are racing me", "a butterfly said hi", "the grass is extra soft here", "listen… birds singing", "smells like rain is coming", "the sky is showing off today", "a breeze! thank you, breeze", "the hills look like sleeping giants", "even the rocks look friendly here", "the fields go on forever", "dew on the grass, sparkles everywhere", "a bee buzzed past, very busy", "the trees here are so tall", "the air smells like pine", "a little stream, so tempting", "spotted: a very serious crow", "the road dust is tickling my beak", "clouds shaped like breadcrumbs", "the light is golden right now", "a squirrel just judged me", "the wind is singing in the trees", "leaves crunching under my feet", "the river sounds like applause", "a rainbow somewhere? I hope so", "counting fence posts: lost count", "a cow is staring at me. hi cow", "sheep in the distance, very fluffy", "a dog barked. I quacked back", "the moon is still in the sky, cute",
];
const PLACES = [
  "{country}, you're looking good today", "dear {country}, thanks for having me", "rating {country}: 10/10 roads", "{country} smells like adventure", "I could live in {country}. as a duck. near a pond", "{country} has the best clouds so far", "learning the {country} way of walking", "the locals in {country} wave at ducks, I'm sure", "{country} speedrun: in progress", "my {country} bucket list: walk, quack, snack", "note to self: come back to {country}", "{country} is bigger than it looks on the map", "greetings from sunny(ish) {country}", "{country}: approved by a duck", "mapping {country} one footprint at a time", "{country} vibes: immaculate", "the road to {to} is pretty", "{to} better have a pond", "{to}, prepare your snacks", "{to}, here I come, slowly but surely", "I bet {to} is lovely this time of year", "{to} doesn't know what's coming (a duck)", "counting down the km to {to}", "{to} is on my mind", "picture me arriving in {to}", "plan for {to}: look around, quack, nap", "will {to} have a welcome party?", "{to} sounds like a fun name to quack", "goodbye {from}, you were lovely", "{from} was great, {to} will be greater", "already missing {from}", "{from} → {to}: the sequel", "still thinking about {from}", "{km} km is just a lot of little steps", "{km} km? easy. (it's not easy)", "{km} km left, {km} km of fun", "only {km} km. or so the duck hopes", "let's make these {km} km count",
];
/** Named supporters, fetched once a while after the page opens (for the occasional thank-you caption). */
let supporterNames: string[] = [];
const THANKS_LINES = [
  'thank you {name}, this step is for you', 'shout-out to {name} for the snacks budget', '{name}, you are the wind beneath my tiny wings',
  'this kilometre is sponsored by {name}', 'quack of gratitude to {name}', '{name} helped me get here. legend',
  'waving at {name}! hi!', '{name}, I owe you a bread roll', 'dedicating this waddle to {name}', 'big duck hug to {name}',
  '{name} believes in me, so I keep walking', 'note to self: send {name} a postcard', '{name}: certified pond hero',
  'if you see {name}, say Kugo says thanks', 'every pond needs a {name}', 'thanks {name}, my feet thank you too',
];
const GEEKY = ['d20', 'floppy', 'gamepad', 'cassette', 'retropc', 'arcade', 'ufo', 'rocket', 'robot', 'potion', 'chest', 'swordstone', 'crystalball', 'pixelheart', 'dragonball', 'pokeball', 'strawhat', 'sharingan', 'senzu', 'animeEye', 'lightsaber', 'blaster', 'deathstar', 'bb8', 'spacehelmet', 'warpdrive', 'subaruHat', 'duck', 'catEars', 'vtuberMic', 'triforce', 'masterSword', 'rupee', 'minecraftDiamond', 'minecraftCreeper', 'minecraftPickaxe', 'oneRing', 'wizardWand', 'pokeberry', 'pixelMushroom', 'dndPotion', 'kamehouse', 'kunai', 'mangabook', 'animehair', 'pikachutail', 'pokedex', 'berry', 'nintendostar', 'minecrafttnt', 'spaceship', 'headphones', 'sortinghat', 'goldensnitch', 'hogwartsletter', 'elvenleaf', 'hobbitpipe', 'spidermanMask', 'batSignal', 'captainShield', 'ironManHelmet', 'wonderWomanTiara', 'greenLantern', 'deathNote', 'attackTitanKey', 'alchemyCircle', 'nezukoBamboo', 'narutoHeadband', 'gundamHead', 'gameboy', 'pacman', 'spaceInvader', 'sonicRing', 'triforceBlock', 'portalGun', 'arcadeStick', 'tardis', 'fluxCapacitor', 'starTrekBadge', 'alienEgg', 'droid', 'pokeballPlus', 'potionFlask', 'spellbook', 'mimicChest', 'crystalBall', 'dragonEgg', 'treasureMap', 'spiderWeb', 'superheroEmblem', 'comicBubble', 'kryptonite', 'sailorMoonCompact', 'kunaiStar', 'mangaPanel', 'animeSparkles', 'nintendoController', 'pixelHeart', 'tetrisBlock', 'sonicShoes', 'rubiksCube', 'hologram', 'satellite', 'robotAntenna', 'blackHole', 'cyberChip', 'fairyWings', 'wizardHat', 'dragonClaw', 'enchantedKey', 'crystalSword', 'filmReel', 'clapperboard', 'retroCassette', 'vinylRecord', 'mysteryBox']; 
const GEEK_LINE: Record<string, string> = {
  d20: 'a d20! rolling for initiative', floppy: 'a floppy disk? save icon IRL', gamepad: 'someone dropped their controller. player 2?',
  cassette: 'a cassette! rewind with a pencil', retropc: 'C:\\> DUCK.EXE', arcade: 'insert coin to continue',
  ufo: 'they come in peace. I hope', rocket: 'to the moon? after this walk', robot: 'hello fellow robot',
  potion: '+10 waddle speed potion?', chest: 'a treasure chest! loot!', swordstone: 'not today, sword. I have a walk to finish',
  crystalball: 'the crystal ball says: more walking', pixelheart: 'extra life collected!',
  dragonball: "a Dragon Ball! seven more and we get a wish",
  pokeball: "a Poké Ball! gotta catch this walk",
  strawhat: "a straw hat! setting sail after this stroll?",
  sharingan: "that eye is watching my every step",
  senzu: "a senzu bean! what a curious roadside find",
  animeEye: "an anime eye! what a curious roadside find",
  lightsaber: "a lightsaber! careful where you swing that",
  blaster: "a blaster! what a curious roadside find",
  deathstar: "that's no moon... wait, yes it is",
  bb8: "a little droid rolling by!",
  spacehelmet: "a space helmet! what a curious roadside find",
  warpdrive: "a warp drive! what a curious roadside find",
  subaruHat: "a Subaru hat! what a curious roadside find",
  duck: "a duck! finally, someone who gets my pace",
  catEars: "a cat ears! what a curious roadside find",
  vtuberMic: "a VTuber microphone! what a curious roadside find",
  triforce: "the Triforce! courage, wisdom, and walking",
  masterSword: "the Master Sword! legendary loot",
  rupee: "a rupee! what a curious roadside find",
  minecraftDiamond: "diamonds! definitely worth mining",
  minecraftCreeper: "ssss... nope, I'm walking away",
  minecraftPickaxe: "a pickaxe! ready to mine some miles",
  oneRing: "one ring to rule them all... one walk at a time",
  wizardWand: "a wizard's wand! magical mileage",
  pokeberry: "a pokeberry! what a curious roadside find",
  pixelMushroom: "a pixel mushroom! what a curious roadside find",
  dndPotion: "a dnd potion! what a curious roadside find",
  kamehouse: "a kamehouse! what a curious roadside find",
  kunai: "a kunai! what a curious roadside find",
  mangabook: "a mangabook! what a curious roadside find",
  animehair: "an anime hair! what a curious roadside find",
  pikachutail: "a pikachutail! what a curious roadside find",
  pokedex: "a Pokédex! what a curious roadside find",
  berry: "a berry! what a curious roadside find",
  nintendostar: "a Nintendo star! what a curious roadside find",
  minecrafttnt: "a Minecraft TNT! what a curious roadside find",
  spaceship: "a spaceship! what a curious roadside find",
  headphones: "a headphones! what a curious roadside find",
  sortinghat: "the Sorting Hat! which house walks the most?",
  goldensnitch: "the Snitch! too fast for my little legs",
  hogwartsletter: "a Hogwarts letter! what a curious roadside find",
  elvenleaf: "an elven leaf! what a curious roadside find",
  hobbitpipe: "a hobbit pipe! what a curious roadside find",
  spidermanMask: "friendly neighbourhood doodle!",
  batSignal: "a Bat-Signal! what a curious roadside find",
  captainShield: "a shield! my steps are protected",
  ironManHelmet: "an Iron Man helmet! suit up, Kugo",
  wonderWomanTiara: "a Wonder Woman tiara! what a curious roadside find",
  greenLantern: "a Green Lantern emblem! what a curious roadside find",
  deathNote: "a Death Note? let's keep this walk peaceful",
  attackTitanKey: "a Titan key! what a curious roadside find",
  alchemyCircle: "an alchemy circle! what a curious roadside find",
  nezukoBamboo: "a bamboo muzzle! what a curious roadside find",
  narutoHeadband: "a Naruto headband! what a curious roadside find",
  gundamHead: "a Gundam head! what a curious roadside find",
  gameboy: "a Game Boy! one more level, then walking",
  pacman: "waka waka! collecting steps",
  spaceInvader: "space invaders! defend the sidewalk",
  sonicRing: "a golden ring! gotta go fast",
  triforceBlock: "a triforce block! what a curious roadside find",
  portalGun: "a portal gun! shortcuts would be nice",
  arcadeStick: "an arcade stick! what a curious roadside find",
  tardis: "it's bigger on the inside... like this journey",
  fluxCapacitor: "great Scott! the walk is time travel",
  starTrekBadge: "live long and keep waddling",
  alienEgg: "an alien egg... let's not hatch it here",
  droid: "a droid! what a curious roadside find",
  pokeballPlus: "a Poké Ball Plus! adventure mode on",
  potionFlask: "a potion flask! could use a stamina boost",
  spellbook: "a spellbook! maybe there's a walking spell",
  mimicChest: "that chest looks suspiciously toothy",
  crystalBall: "the crystal ball says: more walking",
  dragonEgg: "a dragon egg! better keep it warm",
  treasureMap: "a treasure map! X marks the next kilometre",
  spiderWeb: "a spider web! what a curious roadside find",
  superheroEmblem: "a superhero emblem! what a curious roadside find",
  comicBubble: "a comic bubble! what a curious roadside find",
  kryptonite: "a kryptonite! what a curious roadside find",
  sailorMoonCompact: "a Sailor Moon compact! what a curious roadside find",
  kunaiStar: "a kunai star! what a curious roadside find",
  mangaPanel: "a manga panel! what a curious roadside find",
  animeSparkles: "an anime sparkles! what a curious roadside find",
  nintendoController: "a controller! player one is walking",
  pixelHeart: "an extra heart! +1 life",
  tetrisBlock: "a tetris block! what a curious roadside find",
  sonicShoes: "a Sonic shoes! what a curious roadside find",
  rubiksCube: "a Rubik's Cube! I'll solve it after this walk",
  hologram: "a hologram! what a curious roadside find",
  satellite: "a satellite! sending good vibes from orbit",
  robotAntenna: "a robot antenna! what a curious roadside find",
  blackHole: "a black hole! don't get pulled off course",
  cyberChip: "a cyber chip! upgrading my walking firmware",
  fairyWings: "fairy wings! a little extra lift",
  wizardHat: "a wizard hat! enchant these feet",
  dragonClaw: "a dragon claw! what a curious roadside find",
  enchantedKey: "an enchanted key! what a curious roadside find",
  crystalSword: "a crystal sword! shiny quest item",
  filmReel: "a film reel! this walk deserves a montage",
  clapperboard: "and... action! Kugo takes the scenic route",
  retroCassette: "a retro cassette! what a curious roadside find",
  vinylRecord: "a vinyl record! smooth grooves, smooth steps",
  mysteryBox: "a mystery box! what's inside?",
};
const BIG = new Set(['tower', 'house', 'shop', 'palm', 'pine', 'snowpine', 'tree', 'appletree', 'acacia', 'jungletree', 'cypress', 'olivetree', 'giraffe', 'lighthouse', 'castle', 'chalet', 'xmastree']);
const SMALL = new Set(['d20', 'floppy', 'gamepad', 'cassette', 'potion', 'shell', 'starfish', 'flower', 'grass', 'fern', 'tulip', 'shamrock', 'mushroom', 'rabbit', 'butterfly', 'pumpkin', 'mailbox', 'dragonball', 'pokeball', 'strawhat', 'sharingan', 'senzu', 'animeEye', 'lightsaber', 'blaster', 'deathstar', 'bb8', 'spacehelmet', 'warpdrive', 'subaruHat', 'duck', 'catEars', 'vtuberMic', 'triforce', 'masterSword', 'rupee', 'minecraftDiamond', 'minecraftCreeper', 'minecraftPickaxe', 'oneRing', 'wizardWand', 'pokeberry', 'pixelMushroom', 'dndPotion', 'kamehouse', 'kunai', 'mangabook', 'animehair', 'pikachutail', 'pokedex', 'berry', 'nintendostar', 'minecrafttnt', 'spaceship', 'headphones', 'sortinghat', 'goldensnitch', 'hogwartsletter', 'elvenleaf', 'hobbitpipe', 'spidermanMask', 'batSignal', 'captainShield', 'ironManHelmet', 'wonderWomanTiara', 'greenLantern', 'deathNote', 'attackTitanKey', 'alchemyCircle', 'nezukoBamboo', 'narutoHeadband', 'gundamHead', 'gameboy', 'pacman', 'spaceInvader', 'sonicRing', 'triforceBlock', 'portalGun', 'arcadeStick', 'tardis', 'fluxCapacitor', 'starTrekBadge', 'alienEgg', 'droid', 'pokeballPlus', 'potionFlask', 'spellbook', 'mimicChest', 'crystalBall', 'dragonEgg', 'treasureMap', 'spiderWeb', 'superheroEmblem', 'comicBubble', 'kryptonite', 'sailorMoonCompact', 'kunaiStar', 'mangaPanel', 'animeSparkles', 'nintendoController', 'pixelHeart', 'tetrisBlock', 'sonicShoes', 'rubiksCube', 'hologram', 'satellite', 'robotAntenna', 'blackHole', 'cyberChip', 'fairyWings', 'wizardHat', 'dragonClaw', 'enchantedKey', 'crystalSword', 'filmReel', 'clapperboard', 'retroCassette', 'vinylRecord', 'mysteryBox']);

function signCanvas(text: string): HTMLCanvasElement | null {
  const im = doodle('sign', 5);
  if (!im) return null;
  const c = document.createElement('canvas');
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext('2d')!;
  g.drawImage(im, 0, 0);
  g.fillStyle = '#4a2a14';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = 26;
  g.font = `700 ${size}px "Patrick Hand", "Comic Sans MS", cursive`;
  while (g.measureText(text).width > 150 && size > 12) g.font = `700 ${--size}px "Patrick Hand", "Comic Sans MS", cursive`;
  // the board spans x 8..94, y 14..44 of the 108-unit viewBox (×2 px)
  g.fillText(text, ((8 + 88) / 2 + 4) * 2 - 6, (29 + 4) * 2);
  return c;
}

// ───────── duck puppet (layers from the PSD) ─────────
interface Look { eyes: '' | 'Happy' | 'Squint' | 'Star' | 'Spiral' | 'Heart' | 'Robot' | 'Evil'; beak: 'Beak' | 'Beak Open' | 'Beak Evil'; fx?: string[]; extra?: string[]; crestHeart?: boolean; blushLines?: boolean }
const LOOKS: Record<string, Look> = {
  normal: { eyes: '', beak: 'Beak' },
  happy: { eyes: 'Happy', beak: 'Beak Open', fx: ['Sparkle'] },
  star: { eyes: 'Star', beak: 'Beak Open', fx: ['Sparkle'] },
  love: { eyes: 'Heart', beak: 'Beak', fx: ['Heart'], crestHeart: true },
  sleepy: { eyes: 'Squint', beak: 'Beak', fx: ['Zzz'] },
  dizzy: { eyes: 'Spiral', beak: 'Beak', fx: ['Question', 'Sweat'] },
  cry: { eyes: 'Squint', beak: 'Beak Open', fx: ['Tears L', 'Tears R'], blushLines: true },
  shock: { eyes: '', beak: 'Beak Open', fx: ['Exclaim', 'Shock Lines'] },
  wonder: { eyes: '', beak: 'Beak', fx: ['Question'] },
  robot: { eyes: 'Robot', beak: 'Beak', extra: ['Antenna'] },
  evil: { eyes: 'Evil', beak: 'Beak Evil', extra: ['Fangs Top', 'Knife'], fx: ['Anger'] },
  hot: { eyes: 'Squint', beak: 'Beak Open', fx: ['Sweat'] },
  cold: { eyes: 'Squint', beak: 'Beak', blushLines: true },
  effort: { eyes: 'Squint', beak: 'Beak', fx: ['Sweat'] },
  grumpy: { eyes: 'Evil', beak: 'Beak', fx: ['Anger'] },
};
const EYE_CENTER = { L: [793, 1200], R: [1755, 1190] };
const SHOULDER = { L: [470, 1440], R: [2095, 1420] };
const SC = RIG.w / 2556;

class Duck {
  root: HTMLElement;
  parts = new Map<string, HTMLElement>();
  umbrella: HTMLImageElement;
  constructor(root: HTMLElement) {
    this.root = root;
    const make = (name: string) => {
      const p = (RIG.parts as Record<string, readonly number[]>)[name];
      const el = document.createElement('i');
      el.className = 'kc-p';
      if (p) el.style.cssText = `left:${p[4]}px;top:${p[5]}px;width:${p[2]}px;height:${p[3]}px;background-position:-${p[0]}px -${p[1]}px`;
      el.dataset.n = name;
      if (/^(Tears|Sweat|Anger|Heart|Sparkle|Shock|Question|Exclaim|Zzz)/.test(name)) el.classList.add('kc-fx');
      this.parts.set(name, el);
      return el;
    };
    const group = (cls: string, origin?: number[]) => {
      const g = document.createElement('div');
      g.className = `kc-g ${cls}`;
      if (origin) g.style.transformOrigin = `${origin[0] * SC}px ${origin[1] * SC}px`;
      return g;
    };
    const body = group('kc-body');
    const eyeL = group('kc-eye', EYE_CENTER.L), eyeR = group('kc-eye', EYE_CENTER.R);
    const wingL = group('kc-wing kc-wing-l', SHOULDER.L), wingR = group('kc-wing kc-wing-r', SHOULDER.R);
    const feet = group('kc-feet');
    const footL = group('kc-foot kc-foot-l'), footR = group('kc-foot kc-foot-r');
    feet.append(footL, footR);
    let eyesPlaced = { L: false, R: false }, wingsPlaced = { L: false, R: false };
    for (const name of RIG.order as readonly string[]) {
      const el = make(name);
      if (name === 'Foot L') footL.append(el);
      else if (name === 'Foot R') footR.append(el);
      else if (/^(Eye L|Lash L)/.test(name)) {
        eyeL.append(el);
        if (!eyesPlaced.L) body.append(eyeL), (eyesPlaced.L = true);
      } else if (/^(Eye R|Lash R)/.test(name)) {
        eyeR.append(el);
        if (!eyesPlaced.R) body.append(eyeR), (eyesPlaced.R = true);
      } else if (name === 'Wing L') {
        wingL.append(el);
        if (!wingsPlaced.L) body.append(wingL), (wingsPlaced.L = true);
      } else if (name === 'Wing R' || name === 'Knife') {
        wingR.append(el);
        if (!wingsPlaced.R) body.append(wingR), (wingsPlaced.R = true);
      } else body.append(el);
    }
    this.umbrella = document.createElement('img');
    this.umbrella.className = 'kc-umbrella';
    this.umbrella.alt = '';
    this.umbrella.hidden = true;
    const u = () => {
      const im = doodle('umbrella', 9);
      if (im) this.umbrella.src = im.src;
      else setTimeout(u, 200);
    };
    u();
    wingR.append(this.umbrella);
    this.hat = document.createElement('img');
    this.hat.alt = '';
    this.hat.hidden = true;
    body.append(this.hat);
    root.append(body, feet);
  }

  hat: HTMLImageElement;
  hatName = '';
  /** Party hat, Santa hat, bunny ears, a carnival mask…: drawn on his head (or face). */
  setHat(name?: string) {
    const n = name ?? '';
    if (n === this.hatName && (n === '' || this.hat.src)) return;
    const im = n ? doodle(n, 4) : null;
    if (n && !im) return void setTimeout(() => this.setHat(name), 250);
    this.hatName = n;
    this.hat.hidden = !n;
    if (!im) return;
    this.hat.src = im.src;
    this.hat.className = `kc-hat kc-hat-${n}`;
  }
  set(look: Look, acc: { band: boolean; bow: boolean; umbrella: boolean; hat?: string }) {
    const on = new Set(['Body', 'Seam L', 'Seam R', 'Foot L', 'Foot R', 'Blush L', 'Blush R', 'Brow L', 'Brow R', 'Wing L', 'Wing R', look.crestHeart ? 'Crest Heart' : 'Crest', look.beak]);
    if (look.beak !== 'Beak') on.add('Beak Top'); // the upper half of the beak over an open mouth
    if (look.eyes === '') on.add('Eye L'), on.add('Eye R');
    else on.add(`Eye L ${look.eyes}`), on.add(`Eye R ${look.eyes}`);
    if (look.blushLines) on.add('Blush Lines L'), on.add('Blush Lines R');
    for (const n of [...(look.fx ?? []), ...(look.extra ?? [])]) on.add(n);
    if (acc.band) on.add('Band'), on.add('Band Tails');
    if (acc.bow) on.add('Bow');
    for (const [n, el] of this.parts) el.hidden = !on.has(n);
    this.umbrella.hidden = !acc.umbrella || on.has('Knife');
    this.setHat(acc.hat);
    this.root.classList.toggle('normal-eyes', look.eyes === '');
  }
}

// ───────── the cam ─────────
class Cam {
  stage: HTMLElement;
  back: HTMLCanvasElement;
  front: HTMLCanvasElement;
  bctx: CanvasRenderingContext2D;
  fctx: CanvasRenderingContext2D;
  duck: Duck;
  duckEl: HTMLElement;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  env: Env | null = null;
  tickData: CamTick | null = null;
  backdropKey = '';
  viewDir = 0;
  /** Where the far landscape is centred: his direction, swung towards where the road disappears. */
  look = 0;
  viewTarget = 0;
  trail: [number, number][] | null = null;
  trailShown: [number, number][] = [];
  backdrop: HTMLImageElement | null = null;
  props: Prop[] = [];
  dashes: number[] = [];
  clouds: { x: number; y: number; s: number; v: number; rain: boolean; seed: number }[] = [];
  drops: { x: number; y: number; v: number; l: number }[] = [];
  stars = Array.from({ length: 40 }, () => [Math.random() * W, Math.random() * 100, Math.random()]);
  birds: { x: number; y: number; v: number }[] = [];
  streaks: { a: number; r: number; v: number }[] = [];
  flash = 0;
  spawnIn = 0;
  signIn = 8;
  visible = true;
  last = 0;
  raf = 0;
  waveT = 0;
  /** Shows in the sky for a new cheer (a little plane with a banner) or a new supporter (fireworks too). */
  shows: { kind: 'cheer' | 'supporter'; name: string; text: string; t: number; next: number }[] = [];
  sparks: { x: number; y: number; vx: number; vy: number; life: number; col: string }[] = [];
  // mood
  reaction: { look: string; caption: string; until: number; band?: boolean } | null = null;
  queue: { look: string; caption: string; ms: number; band?: boolean }[] = [];
  captionIdx = 0;
  waterSide = -1;
  recent: string[] = [];
  ambientFun = false;
  captionAt = 0;
  ambientCaption = '';
  sleepyPhase = 0;
  blinkAt = 0;
  lastLeg = 0;
  lastNext = -1;
  wasTurbo = false;
  fidgetAt = Date.now() + 25e3;

  /** offscreen: a hidden copy that only draws on request (for postcards); it never touches the page. */
  offscreen: boolean;
  constructor(offscreen = false) {
    this.offscreen = offscreen;
    const el = (id: string, tag: string) => (offscreen ? document.createElement(tag) : $(id)!);
    this.stage = el('cam-stage', 'div');
    this.back = el('cam-back', 'canvas') as HTMLCanvasElement;
    this.front = el('cam-front', 'canvas') as HTMLCanvasElement;
    if (offscreen) this.dpr = 2;
    for (const c of [this.back, this.front]) {
      c.width = W * this.dpr;
      c.height = H * this.dpr;
    }
    this.bctx = this.back.getContext('2d')!;
    this.fctx = this.front.getContext('2d')!;
    this.bctx.scale(this.dpr, this.dpr);
    this.fctx.scale(this.dpr, this.dpr);
    this.duckEl = el('cam-duck', 'div');
    this.duck = new Duck(this.duckEl);
    this.duck.set(LOOKS.normal, { band: false, bow: false, umbrella: false });
    for (let i = 0; i < 8; i++) this.dashes.push(1 + i * 1.7);
    if (offscreen) return;
    const resize = () => this.stage.style.setProperty('--k', String((this.stage.clientWidth * 0.5) / RIG.w));
    new ResizeObserver(resize).observe(this.stage);
    resize();
    new IntersectionObserver((es) => {
      this.visible = es[0].isIntersecting;
      this.loop();
    }).observe(this.stage);
    document.addEventListener('visibilitychange', () => this.loop());
  }

  // ───── data from the map, once per second ─────
  update(k: CamTick) {
    const prev = this.env;
    this.tickData = k;
    const e = (this.env = computeEnv(k));
    const t = k.t;
    // which side of the picture the sea / lake is on: Kugo walks towards us, so his right is our left
    const dir = e.biome === 'beach' ? t.terrain?.seaDir : e.biome === 'lake' ? t.terrain?.waterDir : null;
    if (dir != null && k.heading != null) {
      const rel = (((dir - k.heading) % 360) + 360) % 360;
      if (rel > 15 && rel < 165) this.waterSide = -1;
      else if (rel > 195 && rel < 345) this.waterSide = 1;
    }
    e.waterSide = this.waterSide;
    // events
    if (this.lastLeg && t.leg.id !== this.lastLeg && !t.leg.waiting)
      this.react('star', `arrived in ${t.leg.from.name}!`, 6000), this.react('happy', `POV: you finally made it to ${t.leg.from.name}`, 5000), this.react('shock', `next stop: ${t.leg.to.name}`, 3500);
    this.lastLeg = t.leg.id;
    if (t.poll.next && this.lastNext !== -1 && this.lastNext !== t.poll.next.id) this.react('shock', `when the votes say ${t.poll.next.name}`, 3500), this.react('happy', `${t.poll.next.name}, here I come`, 4000);
    this.lastNext = t.poll.next?.id ?? 0;
    if (k.turbo && !this.wasTurbo) this.react('star', 'TURBO MODE', 5000, true);
    this.wasTurbo = k.turbo;
    // rest is over
    if (prev && !e.resting && prev.resting && !e.waiting) this.react('effort', `off to ${k.t.leg.to.name}!`, 4000);
    // scene changes
    if (!prev || prev.biome !== e.biome || prev.cc !== e.cc || prev.near.id !== e.near.id || prev.waterSide !== e.waterSide) {
      this.props = [];
      this.seedProps(e);
    }
    // which way the camera looks (back along the road) and how much the road bends behind him
    if (k.heading != null) this.viewTarget = (k.heading + 180) % 360;
    this.trail = e.waiting ? null : k.trail ?? null;
    const pano = LAND.has(e.biome);
    const key = pano ? `pano:${e.biome}|${e.cc}|${e.near.id}` : `${e.biome}|${e.cc}|${e.near.id}|${e.waterSide}`;
    if (key !== this.backdropKey) {
      const im = svgImage(`bg:${key}`, pano ? panoramaSvg(e) : backdropSvg(e));
      if (im) {
        this.backdrop = im;
        this.backdropKey = key;
      } else setTimeout(() => this.tickData && this.update(this.tickData), 300);
    }
    this.syncClouds(e);
    this.mood(e);
    this.duckEl.dataset.mode = e.mode === 'run' || e.turbo ? 'run' : e.mode;
    this.info(e);
    if (reduced || !this.raf) this.draw(0);
  }

  react(look: string, caption: string, ms = 4000, band = false) {
    if (this.queue.length > 4) this.queue.shift();
    this.queue.push({ look, caption, ms, band });
    if (!this.reaction) this.next();
  }
  next() {
    const r = this.queue.shift();
    this.reaction = r ? { look: r.look, caption: r.caption, until: Date.now() + r.ms, band: r.band } : null;
    if (this.env) this.mood(this.env);
  }

  /** Face, accessories and caption from the situation, unless a reaction is playing. */
  mood(e: Env) {
    const now = Date.now();
    if (this.reaction && now > this.reaction.until) this.next();
    const t = this.tickData!.t;
    const w = e.weather;
    const temp = w?.temp;
    const captions: string[] = [];
    let look = 'normal';
    const night = e.dark > 0.7;
    const hours = e.leftMs / 3600e3;
    if (t.poll.closed && !t.poll.next) {
      look = 'robot';
      captions.push('calculating the route… beep boop');
    } else if (e.resting) {
      look = night ? 'happy' : 'star';
      const here = t.leg.from.name;
      captions.push(`arrived in ${here}!`, `${here}, I made it!`, `exploring ${here}!`, `sightseeing in ${here}`, `what's around this corner in ${here}?`, `next: ${t.leg.to.name}, in a few minutes`, `hello ${here}! quick snack, then off again`);
    } else if (e.waiting) {
      look = night ? 'sleepy' : 'normal';
      captions.push(...e.fest.captions.slice(0, 2), `packing my tiny backpack in ${e.near.name}`, night ? `${hhmm(e.local)} in ${e.near.name}. sleepy` : `tourist mode: ${e.near.name}`);
    } else {
      if (e.mode === 'swim') captions.push('just keep swimming', 'POV: the sea is bigger than you thought');
      else if (e.mode === 'fly') captions.push('wheee!', `flying over the sea to ${e.to.name}`);
      else if (e.biome === 'city') captions.push(e.remainingKm < 2.5 ? `${e.to.name}! I can see it!` : `bye bye ${e.near.name}`);
      else captions.push(`waddling through ${countryName(e.cc)}`, `POV: ${Math.round(e.remainingKm)} km to ${e.to.name}`);
      const extra: Partial<Record<Biome, string[]>> = {
        beach: WARM.has(e.climate) ? ['beach day!', 'sand between my toes'] : ['windy beach walk'],
        lake: ['say hi to the swans', 'lakeside stroll'],
        savanna: ['where are the giraffes?', 'so much grass'],
        rainforest: ['so humid my feathers curl', 'I hear parrots'],
        rocky: ['cowboy duck mode', 'rocks. rocks everywhere'],
        desert: ['sand. so much sand', 'is that a mirage?'],
        mediterranean: ['olive trees and sunshine'],
        farmland: ['hello cows!', 'fields forever'],
        forest: ['into the woods'],
        tundra: ['brrr… tundra'],
        mountain: ['my little legs vs. this mountain', 'the view is worth it', 'is the air thinner up here?'],
        city: [],
        country: [],
      };
      if (WARM.has(e.climate) && e.biome === 'beach') extra.beach!.push('one swim? just one?', 'is that ice cream I smell?', 'I could get used to this');
      extra.lake!.push('ducks live here. cousins?', 'the water looks so swimmable');
      extra.savanna!.push('the lion king who?', 'tall grass, short duck');
      extra.rainforest!.push('so many leaves', 'is something watching me?');
      extra.rocky!.push('yeehaw', 'this rock looks like a duck');
      extra.desert!.push('need. water.', 'hot sand, hot feet');
      extra.mediterranean!.push('grapes! can I have grapes?', 'siesta time?');
      extra.farmland!.push('moo to you too', 'tractor traffic');
      extra.forest!.push('mushroom hunting', 'did that tree move?');
      extra.country!.push('green green grass', 'hello sheep!', 'so peaceful out here');
      captions.push(...(extra[e.biome] ?? []));
      if (hours > 10 && e.mode === 'walk') captions.push(`${Math.round(hours)} more hours… are we there yet?`);
      // where he is on the trip
      if (this.tickData!.d < 0.08) captions.push(`and we're off to ${e.to.name}!`);
      else if (this.tickData!.d > 0.9) captions.push(`almost in ${e.to.name}!`, 'I can smell the finish line');
      else if (Math.abs(this.tickData!.d - 0.5) < 0.04) captions.push(`halfway to ${e.to.name}!`);
      if (t.leg.from.cc !== t.leg.to.cc) captions.push(`next stop: ${countryName(t.leg.to.cc)}! new country!`, 'do ducks need passports?');
      // hello in the local language
      const hi = GREET[e.cc];
      if (hi) captions.push(hi);
      // time of day and day of the week, at his place
      const hour = e.local.getUTCHours(), day = e.local.getUTCDay();
      if (hour >= 6 && hour < 10) captions.push(`good morning ${countryName(e.cc)}!`, 'breakfast first?');
      else if (hour >= 12 && hour < 14) captions.push('lunch break? no? ok');
      else if (hour >= 17 && hour < 20 && e.dark < 0.5) captions.push('golden hour waddle');
      if (day === 1) captions.push('Mondays… even for ducks');
      if (day === 5) captions.push('it\'s Friday!');
      if (day === 0 || day === 6) captions.push('weekend waddle');
      // festivities and seasons
      captions.push(...e.fest.captions);
      // and the classics
      const snack = COUNTRY[e.cc]?.snacks?.find((x) => FOOD.has(x));
      if (snack && e.biome !== 'sea' && e.biome !== 'sky') captions.push(`smells like ${FOOD_WORD[snack] ?? snack} around here`);
      if (night) {
        captions.push(`${hhmm(e.local)} in ${countryName(e.cc)}. still waddling`);
        this.sleepyPhase = (this.sleepyPhase + 1) % 30;
        if (this.sleepyPhase > 20) look = 'sleepy';
      }
      if (e.mode === 'fly' && look === 'normal' && Math.random() < 0.3) look = 'star';
      if (e.mode === 'swim' && look === 'normal') look = 'happy';
    }
    if (w) {
      if (e.thunder) captions.push('thunder?! I want my mum'), look = Math.random() < 0.5 ? 'cry' : 'shock';
      else if (e.snow) captions.push(`it's snowing in ${countryName(e.cc)}!`), look = look === 'normal' ? 'star' : look;
      else if (e.rain) captions.push(`when it starts raining ${e.biome === 'city' ? `in ${e.near.name}` : 'in the middle of nowhere'}`);
      else if (e.fog) captions.push('I can\'t see a thing'), look = look === 'normal' ? 'wonder' : look;
      if (temp != null && temp >= 30 && look === 'normal') look = 'hot', captions.push(`${Math.round(temp)}°C. I need ice cream`);
      if (temp != null && temp <= 0 && look === 'normal') look = 'cold', captions.push(`${Math.round(temp)}°C… why did I leave Venice`);
      if (w.wind > 40) captions.push('so windy my feathers are leaving');
      else if (w.wind > 25) captions.push('the wind is on my side… I think');
      if (!e.rain && !e.snow && e.dark < 0.4 && (w.cloud ?? 0) < 25) captions.push('sun on my feathers', temp != null && temp > 24 ? 'sunscreen? on feathers?' : 'perfect waddling weather');
      if ((w.cloud ?? 0) > 80 && !e.rain && !e.snow) captions.push('cloudy with a chance of duck');
      if (w.code >= 51 && w.code <= 57) captions.push('it\'s just a little drizzle');
    }
    // little fidgets now and then
    if (now > this.fidgetAt && !this.reaction && !e.waiting) {
      this.fidgetAt = now + rnd(25e3, 50e3);
      const f = pick(['wonder', 'happy', 'effort', 'dizzy']);
      this.react(f, f === 'dizzy' ? 'POV: you looked at the map upside down' : f === 'effort' ? 'one more step… one more step…' : f === 'wonder' ? `wait, is ${e.to.name} this way?` : 'life is good', 3000);
    }
    if (now - this.captionAt > 12e3 || (!this.ambientFun && !captions.includes(this.ambientCaption))) {
      this.captionAt = now;
      // take turns: something about the situation, then a pun / nerd / travel line (never one of the recent ones)
      const n = this.captionIdx++;
      const fun = !e.waiting && t.poll.closed !== true && n % 2 === 1;
      const fill = (x: string) => x.split('{to}').join(e.to.name).split('{from}').join(t.leg.from.name).split('{country}').join(countryName(e.cc)).split('{km}').join(String(Math.max(1, Math.round(e.remainingKm))));
      const src = fun ? pick([DUCK_PUNS, DUCK_PUNS, NERD_LINES, NERD_LINES, TRAVEL_LINES, TRAVEL_LINES, DUCK_LINES, DUCK_FACTS, WHOLESOME, THOUGHTS, THOUGHTS, JOKES, PLACES, PLACES, FOOD_LINES, NATURE, NATURE]).map(fill) : captions;
      const fresh = src.filter((c) => !this.recent.includes(c));
      const pool = fresh.length ? fresh : src;
      this.ambientCaption = (!fun && n % 4 === 0 ? pool[0] : pick(pool)) ?? '';
      // once in a while, a thank-you to someone who supports the trip
      if (fun && supporterNames.length && Math.random() < 0.04) {
        const who = pick(supporterNames);
        this.ambientCaption = pick(THANKS_LINES).split('{name}').join(who);
      }
      this.ambientFun = fun;
      this.recent = [this.ambientCaption, ...this.recent].slice(0, 500);
    }
    const r = this.reaction;
    const big = e.biome === 'city' && e.near.pop >= 1e6;
    this.duck.set(LOOKS[r?.look ?? look] ?? LOOKS.normal, {
      band: Boolean(r?.band) || e.turbo || e.mode === 'run',
      bow: big || r?.look === 'love',
      umbrella: (e.rain || e.snow) && e.mode !== 'swim' && e.mode !== 'fly',
      hat: e.fest.hat,
    });
    if (this.offscreen) return;
    const cap = $('cam-caption')!;
    const text = r?.caption ?? this.ambientCaption;
    if (cap.textContent !== text) {
      cap.textContent = text;
      cap.classList.remove('pop');
      void cap.offsetWidth;
      cap.classList.add('pop');
    }
  }

  info(e: Env) {
    if (this.offscreen) return;
    const w = e.weather;
    const bits = [hhmm(e.local)];
    if (w?.temp != null) bits.unshift(`${Math.round(w.temp)}°C`);
    const word = weatherWord(w);
    if (word) bits.splice(1, 0, word);
    $('cam-info')!.textContent = bits.join(' · ');
    $('cam-place')!.textContent = `${e.place}, ${countryName(e.cc)}`;
  }

  // ───── scenery ─────
  seedProps(e: Env) {
    if (e.biome === 'sky') return;
    const n = e.waiting ? 6 : 8;
    for (let i = 0; i < n; i++) this.props.push(this.newProp(e, ZNEAR + ((ZFAR - ZNEAR) * i) / n + rnd(0, 0.8)));
  }
  newProp(e: Env, z = ZNEAR): Prop {
    const { land, water } = propsFor(e);
    // at the beach or a lake the water is on the left: boats and swans there, everything else on the right
    const side = water.length ? (Math.random() < 0.3 ? e.waterSide : -e.waterSide) : Math.random() < 0.5 ? -1 : 1;
    const onWater = water.length > 0 && side === e.waterSide;
    // now and then something geeky someone left by the road
    const name = Math.random() < 0.007 ? pick(GEEKY) : pick(onWater ? water : land);
    const sea = e.biome === 'sea';
    const size = BIG.has(name) ? rnd(150, 185) : SMALL.has(name) ? rnd(55, 75) : sea || onWater ? 110 : rnd(85, 110);
    return { name, seed: (Math.random() * 9) | 0, side, lx: sea ? rnd(60, 320) : onWater ? rnd(190, 330) : rnd(175, 300), z, size };
  }
  syncClouds(e: Env) {
    const cover = e.weather?.cloud ?? 30;
    const want = e.biome === 'sky' ? 2 : Math.round(clamp(cover / 100) * 6) + (e.rain || e.snow ? 2 : 0);
    while (this.clouds.length < want) this.clouds.push({ x: rnd(-60, W), y: rnd(18, 70), s: rnd(50, 95), v: rnd(3, 8), rain: e.rain || e.thunder, seed: (Math.random() * 9) | 0 });
    while (this.clouds.length > want) this.clouds.pop();
    for (const c of this.clouds) c.rain = e.rain || e.thunder;
  }

  loop() {
    if (this.offscreen) return;
    const run = this.visible && !document.hidden && !reduced;
    if (run && !this.raf) {
      this.last = performance.now();
      const step = (ts: number) => {
        const dt = Math.min(0.1, (ts - this.last) / 1000);
        this.last = ts;
        this.draw(dt);
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    } else if (!run && this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    this.stage.classList.toggle('paused', !run);
  }

  skyShow(kind: 'cheer' | 'supporter', name: string | null, message = '') {
    if (this.shows.length > 3) this.shows.shift();
    // a cheer flies its own words (shortened, and not if they were bleeped)
    let text = message.replace(/\s+/g, ' ').trim();
    if (/\*{2,}/.test(text)) text = '';
    if (text.length > 42) text = `${text.slice(0, 41).trimEnd()}…`;
    this.shows.push({ kind, name: (name ?? '').slice(0, 24), text, t: -this.shows.length * 3, next: 0 });
  }
  drawShows(g: CanvasRenderingContext2D, dt: number) {
    const BURST = ['#ff6b6b', '#ffd93d', '#6bcBff', '#c77dff', '#7cf29a', '#ffffff', '#ff9f43'];
    for (const s of this.shows) {
      s.t += dt;
      if (s.t < 0) continue;
      const big = s.kind === 'supporter';
      const dur = big ? 14 : 9;
      // fireworks for a supporter
      if (big && s.t < dur - 2 && s.t >= s.next) {
        s.next = s.t + rnd(0.35, 0.8);
        const x = rnd(30, W - 30), y = rnd(20, 70), col = pick(BURST), n = 26;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2, v = rnd(28, 46);
          this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, col });
        }
      }
      // a little plane pulling a banner across the sky
      const text = big ? `THANK YOU ${s.name || 'FRIEND'}!` : s.text || `GO KUGO! ♥ ${s.name || 'a friend'}`;
      g.font = `700 11px "Patrick Hand", "Comic Sans MS", cursive`;
      const tw = g.measureText(text).width + 14;
      const k = s.t / dur;
      const px = -40 + (W + tw + 90) * k, py = (big ? 44 : 52) + Math.sin(s.t * 2) * 3;
      // rope and banner (behind the plane)
      const bx = px - 22 - tw, wave = (x: number) => Math.sin(s.t * 6 + x * 0.08) * 2;
      g.strokeStyle = '#6b3d1c';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px - 14, py);
      g.lineTo(bx + tw, py + wave(tw));
      g.stroke();
      g.beginPath();
      g.moveTo(bx, py - 8 + wave(0));
      for (let x = 0; x <= tw; x += 6) g.lineTo(bx + x, py - 8 + wave(x));
      for (let x = tw; x >= 0; x -= 6) g.lineTo(bx + x, py + 8 + wave(x));
      g.closePath();
      g.fillStyle = big ? '#ffe08a' : '#fff7e6';
      g.fill();
      g.lineWidth = 1.6;
      g.stroke();
      g.fillStyle = big ? '#b8432f' : '#2b1d14';
      g.textBaseline = 'middle';
      g.fillText(text, bx + 7, py + 1 + wave(tw / 2));
      g.textBaseline = 'alphabetic';
      // the plane
      g.lineWidth = 1.8;
      g.fillStyle = big ? '#f2c94c' : '#e2574c';
      g.beginPath();
      g.ellipse(px, py, 15, 5, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(px - 4, py);
      g.lineTo(px - 9, py - 11);
      g.lineTo(px + 2, py - 11);
      g.lineTo(px + 5, py);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(px - 15, py);
      g.lineTo(px - 18, py - 8);
      g.lineTo(px - 11, py - 3);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#a8e0f0';
      g.beginPath();
      g.arc(px + 6, py - 1.5, 2.6, 0, Math.PI * 2);
      g.fill();
      // spinning propeller
      g.strokeStyle = '#6b3d1c';
      g.beginPath();
      const pr = 6 * Math.abs(Math.sin(s.t * 40));
      g.moveTo(px + 16, py - pr);
      g.lineTo(px + 16, py + pr);
      g.stroke();
      // little hearts / stars falling out of the banner
      if (Math.random() < dt * (big ? 10 : 5)) this.sparks.push({ x: bx + rnd(0, tw), y: py + 8, vx: rnd(-6, 6), vy: rnd(4, 14), life: 1.4, col: big ? pick(BURST) : '#ff7aa2' });
    }
    this.shows = this.shows.filter((s) => s.t < (s.kind === 'supporter' ? 14 : 9));
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 22 * dt;
      p.vx *= 1 - dt * 0.9;
      p.life -= dt * 0.75;
      g.globalAlpha = Math.max(0, Math.min(1, p.life));
      g.fillStyle = p.col;
      g.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
    }
    g.globalAlpha = 1;
    this.sparks = this.sparks.filter((p) => p.life > 0 && p.y < H);
  }

  /** Screen x of a compass direction (3 px per degree, like the panorama), or null if out of view. */
  skyX(az: number) {
    const diff = ((((az - this.look) % 360) + 540) % 360) - 180;
    return Math.abs(diff) > 75 ? null : CX + diff * (PANW / 360);
  }

  /** Sun and moon at their real height: rising at sunrise / moonrise on the left, setting on the right. */
  drawSunMoon(g: CanvasRenderingContext2D, e: Env, skyCol: string) {
    const span = e.hor - 24; // pixels from the horizon to the top of the sky
    const yOf = (elevDeg: number) => e.hor + 6 - (clamp(elevDeg / 75) * span);
    // sun
    if (e.polar !== 'night') {
      let f: number | null = null;
      if (e.polar === 'day') f = 0.5 + 0.35 * Math.sin(((e.at % 86400e3) / 86400e3) * 2 * Math.PI);
      else if (e.rise != null && e.set != null && e.at > e.rise - 20 * 60e3 && e.at < e.set + 20 * 60e3) f = (e.at - e.rise) / (e.set - e.rise);
      if (f != null) {
        // left/right by its real compass direction, seen from where the camera looks
        const x = this.skyX(arcAzimuth(clamp(f), sunDeclination(e.at), e.lat));
        const y = yOf(Math.sin(Math.PI * clamp(f)) * sunNoonElevation(e.at, e.lat));
        if (x != null) {
        g.beginPath();
        g.arc(x, y, 13, 0, Math.PI * 2);
        g.fillStyle = e.warm > 0.3 ? '#f7a35b' : '#f9d65c';
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = '#e9a13b';
        g.stroke();
        }
      }
    }
    // moon, with its real phase (faint in daylight)
    const m = moonArc(e.at, e.lat, e.lon);
    if (m.f == null) return;
    const illum = (1 - Math.cos(2 * Math.PI * m.phase)) / 2;
    if (illum < 0.03) return; // new moon: nothing to see
    const mx = this.skyX(arcAzimuth(m.f, m.dec, e.lat));
    if (mx == null) return;
    const x = mx, y = yOf(Math.sin(Math.PI * m.f) * m.elev), r = 11;
    g.save();
    g.globalAlpha = e.dark > 0.5 ? 1 : 0.35 + e.dark * 0.6;
    g.translate(x, y);
    if (e.lat < 0) g.scale(-1, 1); // seen upside down from the southern hemisphere
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(40,50,90,.35)'; // the dark part, faintly
    g.fill();
    const waxing = m.phase < 0.5;
    if (!waxing) g.scale(-1, 1);
    const q = waxing ? m.phase : 1 - m.phase; // 0..0.5
    const rx = r * Math.abs(Math.cos(2 * Math.PI * q));
    g.beginPath();
    g.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, false); // lit edge (right)
    g.ellipse(0, 0, rx, r, 0, Math.PI / 2, -Math.PI / 2, q < 0.25); // terminator back up
    g.closePath();
    g.fillStyle = '#f6f0d2';
    g.fill();
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.lineWidth = 1.6;
    g.strokeStyle = '#c9c0a0';
    g.stroke();
    g.restore();
    void skyCol;
  }

  // ───── festive particles: fireworks, confetti, hearts, petals, leaves, bats, colours ─────
  parts: { k: Particles | 'rocket'; x: number; y: number; vx: number; vy: number; life: number; c: string; r: number; a: number }[] = [];
  drawParticles(f: CanvasRenderingContext2D, e: Env, dt: number) {
    // a proper fireworks show (New Year, Lunar New Year): rockets shoot up from the horizon and burst, day and night
    if (e.fest.particles.includes('show') && this.parts.length < 420 && Math.random() < (e.dark > 0.55 ? 1.6 : 0.6) * dt) {
      const n = Math.random() < 0.25 ? 3 : 1;
      for (let i = 0; i < n; i++)
        this.parts.push({ k: 'rocket', x: rnd(30, W - 30), y: e.hor - 4, vx: rnd(-10, 10), vy: rnd(-170, -120), life: rnd(0.55, 0.95) + i * 0.15, c: pick(['#ffd93d', '#ff6b6b', '#6bcbff', '#c77dff', '#7cf29a', '#ffffff', '#ff9f43']), r: 1.6, a: 0 });
    }
    const kinds = e.fest.particles.filter((k) => k !== 'show').filter((k) => (k === 'fireworks' || k === 'bats' ? e.dark > 0.55 : k === 'leaves' ? !['sea', 'sky', 'desert', 'snow', 'tundra'].includes(e.biome) : true));
    const rate: Record<Particles, number> = { show: 0, fireworks: 0.9, confetti: 14, hearts: 2, petals: 6, leaves: 3, bats: 0.25, colors: 10 };
    const palette = ['#e0453a', '#f6c33b', '#4fa3d9', '#6dbb5a', '#e85d75', '#f29a2e', '#b37fd6'];
    for (const k of kinds) {
      if (this.parts.length > 160 || Math.random() > rate[k] * dt) continue;
      const c = pick(k === 'leaves' ? ['#e0763a', '#d9a23b', '#b8543a', '#c9b45a'] : k === 'petals' ? ['#f9c5d5', '#f7a6c1', '#fff'] : palette);
      if (k === 'fireworks') {
        const x = rnd(40, W - 40), y = rnd(20, e.hor - 40);
        for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, v = rnd(30, 55); this.parts.push({ k, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.3, c, r: 1.8, a: 0 }); }
      } else if (k === 'hearts') this.parts.push({ k, x: rnd(20, W - 20), y: H + 10, vx: rnd(-6, 6), vy: rnd(-34, -22), life: 6, c: pick(['#e85d75', '#e0453a', '#f7a6c1']), r: rnd(4, 7), a: 0 });
      else if (k === 'bats') this.parts.push({ k, x: -20, y: rnd(20, e.hor - 30), vx: rnd(40, 70), vy: 0, life: 9, c, r: 14, a: rnd(0, 6) });
      else this.parts.push({ k, x: rnd(-20, W), y: -10, vx: rnd(-10, 20), vy: k === 'confetti' || k === 'colors' ? rnd(40, 70) : rnd(18, 34), life: 9, c, r: k === 'colors' ? rnd(3, 6) : rnd(2.5, 4.5), a: rnd(0, 6) });
    }
    const bat = doodle('bat', 3);
    for (const p of this.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += dt * 3;
      if (p.k === 'fireworks') p.vy += 18 * dt;
      if (p.k === 'rocket') {
        p.vy += 40 * dt;
        f.globalAlpha = 0.9;
        f.strokeStyle = '#ffe9a8';
        f.lineWidth = 1.4;
        f.beginPath();
        f.moveTo(p.x, p.y);
        f.lineTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07);
        f.stroke();
        if (p.life <= 0) this.burst(p.x, p.y, p.c);
        continue;
      }
      if (p.k === 'leaves' || p.k === 'petals') p.x += Math.sin(p.a) * 12 * dt;
      f.globalAlpha = p.k === 'fireworks' ? clamp(p.life / 1.3) : 1;
      f.fillStyle = p.c;
      if (p.k === 'hearts') {
        const r = p.r;
        f.beginPath();
        f.moveTo(p.x, p.y + r * 0.9);
        f.bezierCurveTo(p.x - r * 1.6, p.y - r * 0.2, p.x - r * 0.6, p.y - r * 1.4, p.x, p.y - r * 0.4);
        f.bezierCurveTo(p.x + r * 0.6, p.y - r * 1.4, p.x + r * 1.6, p.y - r * 0.2, p.x, p.y + r * 0.9);
        f.fill();
      } else if (p.k === 'bats') {
        if (bat) f.drawImage(bat, p.x - 12, p.y + Math.sin(p.a * 3) * 4 - 12, 24, 24);
      } else if (p.k === 'confetti') {
        f.save();
        f.translate(p.x, p.y);
        f.rotate(p.a);
        f.fillRect(-p.r, -p.r / 2, p.r * 2, p.r);
        f.restore();
      } else if (p.k === 'leaves' || p.k === 'petals') {
        f.beginPath();
        f.ellipse(p.x, p.y, p.r * (p.k === 'leaves' ? 1.5 : 1.2), p.r * 0.7, p.a, 0, Math.PI * 2);
        f.fill();
      } else {
        f.beginPath();
        f.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        f.fill();
      }
    }
    f.globalAlpha = 1;
    this.parts = this.parts.filter((p) => p.life > 0 && p.y < H + 20 && p.y > -30 && p.x < W + 30);
  }

  /** One firework bursting: a ring, a two-colour peony or a slow golden willow. */
  burst(x: number, y: number, c: string) {
    const style = pick(['ring', 'peony', 'peony', 'willow']);
    const c2 = pick(['#ffd93d', '#ff6b6b', '#6bcbff', '#c77dff', '#7cf29a', '#ffffff']);
    const n = style === 'ring' ? 32 : 40;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.05, 0.05);
      const v = style === 'ring' ? 52 : style === 'willow' ? rnd(18, 34) : rnd(16, 58);
      this.parts.push({ k: 'fireworks', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: style === 'willow' ? 2.4 : rnd(1.1, 1.6), c: style === 'willow' ? '#ffd27a' : i % 2 ? c : c2, r: style === 'willow' ? 1.4 : 1.8, a: 0 });
    }
  }

  flagT = 0;
  drawBunting(g: CanvasRenderingContext2D, e: Env, dk: number, wm: number, dt: number) {
    const cols = FLAG[e.cc];
    if (!cols) return;
    const wind = e.weather?.wind ?? 8; // km/h
    const amp = Math.min(38, 5 + wind * 0.75); // degrees
    this.flagT += dt * (1.2 + wind / 12);
    const sag = 18 + Math.sin(this.flagT * 0.7) * Math.min(6, wind / 8);
    const y = (x: number) => 6 + sag * 4 * (x / W) * (1 - x / W);
    g.strokeStyle = '#6b3d1c';
    g.lineWidth = 1.4;
    g.beginPath();
    for (let x = -4; x <= W + 4; x += 6) x === -4 ? g.moveTo(x, y(x)) : g.lineTo(x, y(x));
    g.stroke();
    const n = 15;
    for (let i = 0; i < n; i++) {
      const x = -4 + ((i + 0.5) / n) * (W + 8);
      const c = cols[i % cols.length];
      const im = svgImage(`flag:${c}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48"><defs>${waxFilter(i % 5, 1)}</defs><g filter="url(#wax)"><path d="M3 3L21 4L12 21Z" fill="${c}" stroke="#6b3d1c" stroke-width="1.6" stroke-linejoin="round"/></g></svg>`);
      if (!im) continue;
      const a = (Math.sin(this.flagT * 2.1 + i * 0.9) * amp + Math.sin(this.flagT * 5.3 + i * 2.1) * amp * 0.25) * (Math.PI / 180);
      g.save();
      g.translate(x, y(x));
      g.rotate(a);
      g.drawImage(shade(`flag:${c}`, im, dk, wm), -9, -2, 18, 18);
      g.restore();
    }
  }

  speed(e: Env) {
    if (e.waiting || e.mode === 'idle') return 0;
    const base = e.mode === 'fly' ? 2.6 : e.mode === 'swim' ? 0.55 : 0.9;
    return base * (e.turbo || e.mode === 'run' ? 2.3 : 1);
  }

  draw(dt: number) {
    const e = this.env;
    if (!e) return;
    let g = this.bctx;
    const hor = e.hor;
    const dk = Math.round(e.dark * 10) / 10, wm = Math.round(e.warm * 10) / 10;
    // sky
    const grey = e.rain || e.snow || e.fog || (e.weather?.cloud ?? 0) > 85 ? 0.6 : 0;
    const dayTop = mix([126, 196, 236], [176, 188, 200], grey), dayBot = mix([222, 242, 250], [226, 230, 234], grey);
    let top = mix(dayTop, [16, 26, 62], e.dark), bot = mix(dayBot, [44, 60, 108], e.dark);
    top = mix(top, [150, 140, 200], e.warm * 0.6);
    bot = mix(bot, [248, 178, 132], e.warm);
    const sky = g.createLinearGradient(0, 0, 0, hor);
    sky.addColorStop(0, rgb(top));
    sky.addColorStop(1, rgb(bot));
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // stars, moon, sun
    if (e.dark > 0.3) {
      g.fillStyle = `rgba(255,248,220,${(e.dark - 0.3) * 1.4})`;
      for (const [x, y, s] of this.stars) g.fillRect(x, y, s > 0.8 ? 2 : 1.2, s > 0.8 ? 2 : 1.2);
    }
    if (!grey) this.drawSunMoon(g, e, rgb(top));
    // clouds drifting
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > W + 10) c.x = -c.s - 10;
      const im = doodle(c.rain ? 'raincloud' : 'cloud', c.seed);
      if (im) g.drawImage(shade(`c${c.rain}${c.seed}`, im, dk * 0.8, wm), c.x, c.y - c.s / 2, c.s, c.s);
    }
    this.drawShows(g, dt);
    // birds in good weather
    if (!e.rain && e.dark < 0.4 && e.biome !== 'city') {
      if (Math.random() < dt * 0.05 && this.birds.length < 3) this.birds.push({ x: -20, y: rnd(30, 80), v: rnd(14, 24) });
      const bim = doodle('bird', 2);
      for (const b of this.birds) {
        b.x += b.v * dt;
        if (bim) g.drawImage(bim, b.x, b.y + Math.sin(b.x / 9) * 2, 16, 16);
      }
      this.birds = this.birds.filter((b) => b.x < W + 20);
    }
    const v = this.speed(e);
    const proj = (z: number) => ({ y: hor + (H - hor) / z, s: 1 / z });
    // smooth turning: the panorama slides, the road bends
    const turnBy = ((((this.viewTarget - this.viewDir) % 360) + 540) % 360) - 180;
    this.viewDir = (this.viewDir + turnBy * Math.min(1, dt * 1.2) + 360) % 360;
    // the road behind follows his real route (eased, so it never jumps)
    const wantTr = this.trail ?? [];
    if (this.trailShown.length !== wantTr.length) this.trailShown = wantTr.map((p) => [...p] as [number, number]);
    else {
      const k = Math.min(1, dt * 2);
      this.trailShown.forEach((p, i) => {
        p[0] += (wantTr[i][0] - p[0]) * k;
        p[1] += (wantTr[i][1] - p[1]) * k;
      });
    }
    const pano = this.backdropKey.startsWith('pano:');
    /** Centre of the road at depth z: depth ↔ metres behind Kugo, sideways offset from his real route. */
    const tr = this.trailShown;
    const cx = (z: number) => {
      if (tr.length < 2 || z <= 1) return CX;
      const sBack = (z - 1) * 40;
      let i = 1;
      while (i < tr.length - 1 && tr[i][0] < sBack) i++;
      const [b0, l0] = tr[i - 1], [b1, l1] = tr[i];
      const lat = b1 > b0 ? l0 + ((l1 - l0) * (sBack - b0)) / (b1 - b0) : l1; // keeps going straight past the last point
      // his right is our left (he walks towards us); squeeze big offsets so the road stays in the picture
      return CX - 170 * Math.tanh(((lat * 18) / z) / 170);
    };
    // the far landscape swings with the road: whatever was behind the road's end stays behind it
    this.look = (this.viewDir - (cx(ZFAR) - CX) / (PANW / 360) + 360) % 360;
    if (this.backdrop && pano) {
      // the far landscape, one wide picture for all directions
      const img = shade(`bg:${this.backdropKey}`, this.backdrop, dk, wm);
      const ph = (this.backdrop.height / 2);
      const off = ((((CX - this.look * (PANW / 360)) % PANW) + PANW) % PANW) - PANW;
      for (let x = off; x < W; x += PANW) g.drawImage(img, x, 0, PANW, ph);
      // ground: the same colour as the panorama's nearest hills, fading in over their lower part
      const top = hor + PANO_BOTTOM - 20, full = hor + PANO_BOTTOM - 4;
      const gc = tint(groundOf(e), dk, wm);
      const fade = g.createLinearGradient(0, top, 0, full);
      fade.addColorStop(0, gc.replace('rgb', 'rgba').replace(')', ',0)'));
      fade.addColorStop(1, gc);
      g.fillStyle = fade;
      g.fillRect(0, top, W, H - top);
      // speckles: smaller further away, and only a light touch over the far hills
      const pat = g.createPattern(grain(), 'repeat')!;
      g.fillStyle = pat;
      for (let y = H; y > hor + 2; ) {
        const z = (H - hor) / (y - hor), sc = Math.max(0.22, 1 / Math.sqrt(z));
        const h = Math.max(3, 14 * sc), y0 = Math.max(hor + 2, y - h);
        pat.setTransform(new DOMMatrix([sc, 0, 0, sc, 0, y0]));
        g.globalAlpha = y0 >= full ? 0.8 : 0.25 + 0.55 * clamp((y0 - top) / (full - top));
        g.fillRect(0, y0, W, y - y0);
        y = y0;
      }
      g.globalAlpha = 1;
      // the road and fields are drawn on their own layer, then faded out before they reach the far hills
      const lay = layer(W * this.dpr, H * this.dpr);
      lay.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const main = g;
      g = lay;
      g.clearRect(0, 0, W, H);
      const zs = [0.55, 0.7, 0.85, 1, 1.2, 1.45, 1.8, 2.2, 2.8, 3.5, 4.5, 6, 8, 11, 16, 26, 60];
      const edge = (side: number, lat: number) => zs.map((z) => [cx(z) + side * lat / z, proj(z).y] as [number, number]);
      const poly = (pts: [number, number][], fill: string, line = 0) => {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
        g.fillStyle = tint(fill, dk, wm);
        g.fill();
        if (line) {
          g.lineWidth = line;
          g.strokeStyle = '#6b3d1c';
          g.stroke();
        }
      };
      // fields in rows that follow the road
      if (e.biome === 'farmland') {
        const cols = ['#e9d68a', '#b9d77e', '#d8c08a', '#a9cf74', '#efe0a0'];
        const lats = [150, 250, 380, 560, 820, 1200, 2200];
        for (const side of [-1, 1])
          for (let i = 0; i < lats.length - 1; i++) poly([...edge(side, lats[i]), ...edge(side, lats[i + 1]).reverse()], cols[(i + (side > 0 ? 2 : 0)) % 5], 1.1);
      }
      // the sea or the lake on one side of the road
      if (e.biome === 'beach' || e.biome === 'lake') {
        g = main; // water runs all the way to the horizon
        const ws = e.waterSide, sx = ws < 0 ? -10 : W + 10;
        const shore = edge(ws, 172);
        poly([[sx, hor], ...shore.slice().reverse(), [sx, H + 30]], e.biome === 'beach' ? '#6fbde3' : '#7cc0dc', 2);
        if (e.biome === 'beach') {
          g.strokeStyle = '#4f8fbf';
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(sx, hor);
          g.lineTo(shore[shore.length - 1][0], hor);
          g.stroke();
        }
        this.waveT += dt * 0.6;
        g.strokeStyle = 'rgba(255,255,255,.95)';
        for (let i = 0; i < 8; i++) {
          const z = 0.9 + ((i * 1.7 + this.waveT) % 13);
          const y = proj(z).y, x = cx(z) + ws * (172 / z + 6 / z), w = 16 / z + 3;
          g.lineWidth = Math.max(0.8, 3 / z);
          g.beginPath();
          g.moveTo(x - w, y);
          g.quadraticCurveTo(x, y - w * 0.4, x + w, y);
          g.stroke();
        }
        g = lay;
      }
      // the road
      poly([...edge(-1, 150), ...edge(1, 150).reverse()], ROAD[e.biome] ?? '#e8d3a6', 2.2);
      g.globalCompositeOperation = 'destination-out';
      const mask = g.createLinearGradient(0, top - 8, 0, full - 6);
      mask.addColorStop(0, 'rgba(0,0,0,1)');
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = mask;
      g.fillRect(0, 0, W, full - 6);
      g.globalCompositeOperation = 'source-over';
      g = main;
      g.drawImage(lay.canvas, 0, 0, W, H);
    } else if (this.backdrop) g.drawImage(shade(`bg:${this.backdropKey}`, this.backdrop, dk, wm), 0, 0, W, H);
    // road dashes / water ripples
    if (e.biome === 'sea') {
      this.waveT += dt * v;
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) {
        const z = ((this.waveT * 2 + i * 1.6) % (ZFAR - 0.9)) + 0.9;
        const { y, s } = proj(z);
        for (const side of [-1, 1]) {
          const x = CX + side * (40 + i * 13) * s * 4;
          g.beginPath();
          g.moveTo(x - 12 * s * 3, y);
          g.quadraticCurveTo(x, y - 4 * s * 3, x + 12 * s * 3, y);
          g.stroke();
        }
      }
    } else if (e.biome !== 'sky') {
      g.strokeStyle = e.biome === 'city' ? 'rgba(255,255,255,.85)' : 'rgba(255,250,235,.8)';
      g.lineCap = 'round';
      for (let i = 0; i < this.dashes.length; i++) {
        this.dashes[i] += v * dt;
        if (this.dashes[i] > ZFAR) this.dashes[i] = ZNEAR + 0.5;
        const z = this.dashes[i];
        if (z > ZFAR) continue;
        const a = proj(z + 0.5), b = proj(z);
        // fade out with the road before the far hills
        const fadeA = clamp((a.y - (hor + PANO_BOTTOM - 26)) / 22);
        if (fadeA <= 0) continue;
        g.globalAlpha = fadeA;
        g.lineWidth = Math.max(0.6, 5 * b.s);
        g.beginPath();
        g.moveTo(cx(z + 0.5), a.y);
        g.lineTo(cx(z), b.y);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    // roadside things, far to near
    if (e.biome === 'sky') {
      // flying: clouds rush past
      this.spawnIn -= dt;
      if (this.spawnIn <= 0 && this.props.length < 7) {
        this.spawnIn = rnd(0.35, 0.9);
        this.props.push({ name: 'cloud', seed: (Math.random() * 9) | 0, side: Math.random() < 0.5 ? -1 : 1, lx: rnd(120, 320), ly: rnd(-120, 20), z: ZNEAR, size: 240 });
      }
    } else if (v > 0) {
      this.spawnIn -= dt * v;
      if (this.spawnIn <= 0) {
        this.spawnIn = rnd(0.8, 2.2);
        const np = this.newProp(e);
        this.props.push(np);
        if (GEEKY.includes(np.name) && !this.reaction) this.react('wonder', GEEK_LINE[np.name] ?? 'wait, what was that?', 3500);
      }
      this.signIn -= dt;
      if (this.signIn <= 0 && e.biome !== 'sea' && e.remainingKm > 1) {
        this.signIn = rnd(25, 45);
        const sign = signCanvas(`${e.to.name} ${Math.max(1, Math.round(e.remainingKm))} km`);
        if (sign) this.props.push({ id: ++signIds, name: 'sign', seed: 5, side: 1, lx: 200, z: ZNEAR, size: 120, sign });
      }
    }
    for (const p of this.props) p.z += v * dt;
    this.props = this.props.filter((p) => p.z < ZFAR);
    this.props.sort((a, b) => b.z - a.z);
    for (const p of this.props) {
      const im = p.sign ?? doodle(p.name, p.seed);
      if (!im) continue;
      const s = 1 / p.z;
      const size = p.size * s;
      const x = (e.biome === 'sky' ? CX : cx(p.z)) + p.side * p.lx * s - size / 2;
      const y = e.biome === 'sky' ? hor - 40 + (p.ly ?? 0) * s - size / 2 : hor + (H - hor) * s - size * 0.97;
      const fade = clamp((ZFAR - p.z) / 3);
      g.globalAlpha = fade;
      g.drawImage(shade(p.sign ? `sign:${p.id}` : `p:${p.name}:${p.seed}`, im, dk, wm), x, y, size, size);
      g.globalAlpha = 1;
    }
    // flag bunting, waving with the wind
    if (e.biome !== 'sky') this.drawBunting(g, e, dk, wm, dt);
    // turbo streaks
    if (e.turbo || e.mode === 'run') {
      if (this.streaks.length < 14 && Math.random() < 0.6) this.streaks.push({ a: rnd(0, Math.PI * 2), r: rnd(200, 260), v: rnd(220, 380) });
      g.strokeStyle = 'rgba(255,255,255,.8)';
      g.lineWidth = 2;
      for (const s of this.streaks) {
        s.r -= s.v * dt;
        const x = CX + Math.cos(s.a) * s.r, y = 130 + Math.sin(s.a) * s.r * 0.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(s.a) * 22, y + Math.sin(s.a) * 15);
        g.stroke();
      }
      this.streaks = this.streaks.filter((s) => s.r > 30);
    } else this.streaks = [];

    // ───── in front of Kugo ─────
    const f = this.fctx;
    f.clearRect(0, 0, W, H);
    if (e.biome === 'sea' || e.mode === 'swim') {
      const wl = H - 44;
      this.waveT += dt * 0.2;
      f.beginPath();
      f.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) f.lineTo(x, wl + Math.sin(x / 18 + this.last / 380) * 3);
      f.lineTo(W, H);
      f.closePath();
      f.fillStyle = e.dark > 0.5 ? 'rgba(60,100,150,.92)' : 'rgba(100,180,225,.9)';
      f.fill();
      f.strokeStyle = 'rgba(255,255,255,.9)';
      f.lineWidth = 2;
      f.stroke();
    }
    // rain / snow
    const want = e.thunder ? 120 : e.rain ? 70 : e.snow ? 60 : 0;
    while (this.drops.length < want) this.drops.push({ x: rnd(0, W), y: rnd(-H, H), v: e.snow ? rnd(20, 45) : rnd(260, 380), l: e.snow ? rnd(1.5, 3) : rnd(7, 12) });
    if (this.drops.length > want) this.drops.length = want;
    if (want) {
      f.strokeStyle = 'rgba(180,205,235,.85)';
      f.fillStyle = 'rgba(255,255,255,.95)';
      f.lineWidth = 1.3;
      const wind = clamp((e.weather?.wind ?? 0) / 60, 0, 1) * 0.5 + 0.12;
      for (const d of this.drops) {
        d.y += d.v * dt;
        d.x += (e.snow ? Math.sin(d.y / 20) * 10 : d.v * wind) * dt;
        if (d.y > H) (d.y = -10), (d.x = rnd(-40, W));
        if (e.snow) {
          f.beginPath();
          f.arc(d.x, d.y, d.l, 0, Math.PI * 2);
          f.fill();
        } else {
          f.beginPath();
          f.moveTo(d.x, d.y);
          f.lineTo(d.x - d.l * wind, d.y - d.l);
          f.stroke();
        }
      }
    }
    if (e.thunder) {
      if (Math.random() < dt * 0.12) this.flash = 1;
      if (this.flash > 0) {
        f.fillStyle = `rgba(255,255,240,${this.flash * 0.7})`;
        f.fillRect(0, 0, W, H);
        this.flash -= dt * 3;
      }
    }
    if (e.fog) {
      f.fillStyle = 'rgba(235,238,242,.45)';
      f.fillRect(0, 0, W, H);
    }
    this.drawParticles(f, e, dt);
    // blink
    const now = Date.now();
    if (now > this.blinkAt) {
      this.blinkAt = now + rnd(2500, 6000);
      this.duckEl.classList.add('blink');
      setTimeout(() => this.duckEl.classList.remove('blink'), 150);
    }
    if (this.reaction && now > this.reaction.until) this.mood(e);
  }
}

// ───────── wiring ─────────
let cam: Cam | null = null;
export function initCam() {
  if (!$('cam-stage')) return;
  cam = new Cam();
  if (DEMO) (window as any).kugoCam = cam; // demo mode only: lets you try scenes from the console
  if (!DEMO)
    setTimeout(async () => {
      try {
        const r = await api<{ supporters: { name: string | null }[] }>('/api/supporters?limit=300');
        supporterNames = [...new Set(r.supporters.map((x) => x.name).filter((n): n is string => Boolean(n)).map((n) => n.slice(0, 24)))];
      } catch {
        /* no thank-yous this time */
      }
    }, rnd(20e3, 60e3));
  bus.addEventListener('cam', (ev) => !(window as any).kugoCamLock && cam?.update((ev as CustomEvent<CamTick>).detail));
  bus.addEventListener('cheer', (ev) => {
    const c = (ev as CustomEvent<{ name: string; message: string }>).detail;
    if (!cam || !c) return;
    cam.skyShow('cheer', c.name && c.name !== 'Anonymous' ? c.name : null, c.message ?? '');
    const who = c.name && c.name !== 'Anonymous' ? c.name : 'someone';
    if (/\*{2,}/.test(`${c.message} ${c.name}`)) cam.react('evil', 'when someone uses bad words', 3500), cam.react('normal', 'anyway…', 2000);
    else if (/\b(love|luv|ti amo|ti voglio bene|cuore|adoro|heart)\b|<3|♥/i.test(c.message)) cam.react('love', `when ${who} says they love you`, 5000);
    else cam.react('happy', `when ${who} cheers for you`, 4500);
  });
  bus.addEventListener('cam-thanks', (ev) => {
    const n = (ev as CustomEvent<{ name: string | null }>).detail?.name;
    cam?.skyShow('supporter', n ?? null);
    cam?.react('love', `when ${n ?? 'someone'} joins the pond`, 5000);
    cam?.react('star', 'thank you thank you thank you', 4000, true);
  });
}


// ───────── postcards: the same scene, drawn once off-screen ─────────
let rigImg: Promise<HTMLImageElement> | null = null;
const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((ok, bad) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = bad;
    im.src = src;
  });

/** Kugo, happy, drawn straight from the puppet atlas. */
async function drawKugo(g: CanvasRenderingContext2D, x: number, bottom: number, width: number) {
  rigImg ??= loadImg('/img/cam/kugo-rig.webp');
  const atlas = await rigImg;
  const look = LOOKS.happy;
  const on = new Set(['Body', 'Seam L', 'Seam R', 'Foot L', 'Foot R', 'Blush L', 'Blush R', 'Brow L', 'Brow R', 'Wing L', 'Wing R', 'Crest', look.beak, 'Beak Top', `Eye L ${look.eyes}`, `Eye R ${look.eyes}`, 'Sparkle']);
  const k = width / RIG.w;
  const x0 = x - width / 2, y0 = bottom - RIG.h * k;
  for (const n of RIG.order as readonly string[]) {
    if (!on.has(n)) continue;
    const p = (RIG.parts as Record<string, readonly number[]>)[n];
    if (p) g.drawImage(atlas, p[0], p[1], p[2], p[3], x0 + p[4] * k, y0 + p[5] * k, p[2] * k, p[3] * k);
  }
}

/**
 * The live-cam picture of Kugo in a city he reached, at the moment he arrived (720×480).
 * `t` is the traveler from /api/state; only its name, speeds and stats are used.
 */
export async function postcardScene(t: CamTraveler, city: City, next: City | null, arrivedAt: number): Promise<HTMLCanvasElement> {
  const c = new Cam(true);
  const tick: CamTick = {
    t: { ...t, terrain: null, weather: null, poll: { ...t.poll, next: null }, leg: { ...t.leg, id: -1, from: city, to: next ?? city, arriveAt: arrivedAt + 3600e3, waiting: false } },
    d: 0, mode: 'idle', pos: [city.lat, city.lon], turbo: false, at: arrivedAt + 60e3, heading: null, trail: null, resting: true,
  } as CamTick;
  // the backdrop and doodles load as images: give them a moment, keep the scene ticking meanwhile
  for (let i = 0; i < 40; i++) {
    c.update(tick);
    for (let j = 0; j < 4; j++) c.draw(1 / 20);
    await new Promise((ok) => setTimeout(ok, 40));
    if (i > 12 && c.backdrop) break;
  }
  for (let j = 0; j < 30; j++) c.draw(1 / 20);
  const out = document.createElement('canvas');
  out.width = W * 2;
  out.height = H * 2;
  const g = out.getContext('2d')!;
  g.drawImage(c.back, 0, 0, out.width, out.height);
  await drawKugo(g, out.width / 2, out.height * 1.04, out.width * 0.5);
  g.drawImage(c.front, 0, 0, out.width, out.height);
  return out;
}
