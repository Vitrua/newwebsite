// kugo_cam.exe: a little live view of Kugo on the road. The scenery comes from where he is (city, hills,
// mountains, sea, snow, desert…), the country (landmark, flag bunting, local snacks by the road), the real
// weather and time of day there; his face reacts to cheers, new supporters, arrivals and the weather.
import { RIG } from '../data/kugo-rig';
import { CACTUS_LANDS, COUNTRY, DESERT, DOODLES, FLAG, doodleSvg, waxFilter } from './cam-doodles';
import { DEMO, bus, countryName } from './common';

// ───────── types coming from the map script ─────────
interface City { id: number; name: string; cc: string; lat: number; lon: number; pop: number }
export interface Weather { temp: number | null; code: number; wind: number; cloud: number; precip: number; isDay: boolean; sunrise: number | null; sunset: number | null; elevation: number; utcOffset: number }
interface CamTraveler {
  id: string;
  name: string;
  leg: { id: number; from: City; to: City; distanceKm: number; waiting: boolean; arriveAt: number };
  poll: { closed?: boolean; next?: City | null; closesAt: number };
  weather?: Weather | null;
}
export interface CamTick { t: CamTraveler; d: number; mode: string; pos: [number, number]; turbo: boolean; at: number }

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
type Biome = 'city' | 'country' | 'forest' | 'mountain' | 'snow' | 'desert' | 'tropical' | 'sea' | 'sky';
interface Env {
  biome: Biome; cc: string; place: string; near: City; mode: string; waiting: boolean; turbo: boolean;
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
function light(at: number, lon: number, w: Weather | null) {
  let rise = w?.sunrise, set = w?.sunset;
  if (!rise || !set) {
    // no weather yet: local solar time, sunrise ~6:30, sunset ~18:30
    const solar = at + (lon / 15) * 3600e3;
    const day0 = Math.floor(solar / 86400e3) * 86400e3 - (lon / 15) * 3600e3;
    rise = day0 + 6.5 * 3600e3;
    set = day0 + 18.5 * 3600e3;
  }
  // bring the sunrise/sunset to the day we're in
  while (at - rise > 86400e3) { rise += 86400e3; set += 86400e3; }
  while (rise - at > 86400e3) { rise -= 86400e3; set -= 86400e3; }
  const ramp = 50 * 60e3;
  const sinceRise = (at - rise) / ramp, toSet = (set - at) / ramp;
  const dayness = clamp(Math.min(sinceRise + 0.5, toSet + 0.5));
  const warm = clamp(1 - Math.min(Math.abs(at - rise), Math.abs(at - set)) / (70 * 60e3)) * 0.9;
  return { dark: 1 - dayness, warm, rise, set };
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
  else if (DESERT.has(cc)) biome = 'desert';
  else if (Math.abs(lat) < 23.5) biome = 'tropical';
  else if (Math.abs(lat) > 54) biome = 'forest';
  else biome = 'country';
  const L = light(k.at, k.pos[1], w);
  const offset = w ? w.utcOffset * 1000 : Math.round(k.pos[1] / 15) * 3600e3;
  return {
    biome, cc, mode, waiting: leg.waiting, turbo: k.turbo, near, to: leg.to,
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
    default:
      parts.push(`<path d="${wave(hor + 2, 22, 5, 1.3)}" fill="#bcdf92" ${stroke}/>`, lm(), `<path d="${wave(hor + 6, 12, 6, 4.1)}" fill="#a5d07a" ${stroke}/>`, road('#e8d3a6'));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}"><defs>${waxFilter(11, 1.4)}</defs><g filter="url(#wax)">${parts.join('')}</g></svg>`;
}

// ───────── moving things ─────────
interface Prop { id?: number; name: string; seed: number; side: number; lx: number; z: number; ly?: number; sign?: HTMLCanvasElement | null; size: number }
// Kugo walks towards the camera, so things appear beside the camera (z = ZNEAR) and fall behind to the horizon.
const ZFAR = 14;
const ZNEAR = 0.45;
let signIds = 0;

function propsFor(e: Env): string[] {
  const look = COUNTRY[e.cc];
  const snacks = look?.snacks ?? [];
  const base: Record<Biome, string[]> = {
    city: ['lamp', 'tower', 'shop', 'house', 'tree', 'lamp'],
    country: ['tree', 'tree', 'bush', 'flower', 'house', 'rock', 'flower'],
    forest: ['pine', 'pine', 'pine', 'bush', 'rock'],
    mountain: ['pine', 'rock', 'pine', 'rock'],
    snow: ['snowpine', 'snowpine', 'snowman', 'rock'],
    desert: CACTUS_LANDS.has(e.cc) ? ['cactus', 'rock', 'cactus'] : ['rock', 'palm', 'rock'],
    tropical: ['palm', 'palm', 'bush', 'flower'],
    sea: ['buoy', 'boat', 'fish'],
    sky: ['cloud', 'cloud', 'cloud'],
  };
  const list = [...base[e.biome]];
  if (!['sea', 'sky'].includes(e.biome)) for (const s of snacks) if (s !== 'palm' || e.biome !== 'snow') list.push(s);
  return list;
}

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
    root.append(body, feet);
  }

  set(look: Look, acc: { band: boolean; bow: boolean; umbrella: boolean }) {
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
  // mood
  reaction: { look: string; caption: string; until: number; band?: boolean } | null = null;
  queue: { look: string; caption: string; ms: number; band?: boolean }[] = [];
  captionIdx = 0;
  captionAt = 0;
  ambientCaption = '';
  sleepyPhase = 0;
  blinkAt = 0;
  lastLeg = 0;
  lastNext = -1;
  wasTurbo = false;
  fidgetAt = Date.now() + 25e3;

  constructor() {
    this.stage = $('cam-stage')!;
    this.back = $('cam-back') as HTMLCanvasElement;
    this.front = $('cam-front') as HTMLCanvasElement;
    for (const c of [this.back, this.front]) {
      c.width = W * this.dpr;
      c.height = H * this.dpr;
    }
    this.bctx = this.back.getContext('2d')!;
    this.fctx = this.front.getContext('2d')!;
    this.bctx.scale(this.dpr, this.dpr);
    this.fctx.scale(this.dpr, this.dpr);
    this.duckEl = $('cam-duck')!;
    this.duck = new Duck(this.duckEl);
    this.duck.set(LOOKS.normal, { band: false, bow: false, umbrella: false });
    const resize = () => this.stage.style.setProperty('--k', String((this.stage.clientWidth * 0.5) / RIG.w));
    new ResizeObserver(resize).observe(this.stage);
    resize();
    new IntersectionObserver((es) => {
      this.visible = es[0].isIntersecting;
      this.loop();
    }).observe(this.stage);
    document.addEventListener('visibilitychange', () => this.loop());
    for (let i = 0; i < 8; i++) this.dashes.push(1 + i * 1.7);
  }

  // ───── data from the map, once per second ─────
  update(k: CamTick) {
    const prev = this.env;
    this.tickData = k;
    const e = (this.env = computeEnv(k));
    const t = k.t;
    // events
    if (this.lastLeg && t.leg.id !== this.lastLeg && !t.leg.waiting)
      this.react('star', `POV: you finally made it to ${t.leg.from.name}`, 6000), this.react('shock', `next stop: ${t.leg.to.name}`, 3500);
    this.lastLeg = t.leg.id;
    if (t.poll.next && this.lastNext !== -1 && this.lastNext !== t.poll.next.id) this.react('shock', `when the votes say ${t.poll.next.name}`, 3500), this.react('happy', `${t.poll.next.name}, here I come`, 4000);
    this.lastNext = t.poll.next?.id ?? 0;
    if (k.turbo && !this.wasTurbo) this.react('star', 'TURBO MODE', 5000, true);
    this.wasTurbo = k.turbo;
    // scene changes
    if (!prev || prev.biome !== e.biome || prev.cc !== e.cc || prev.near.id !== e.near.id) {
      this.props = [];
      this.seedProps(e);
    }
    const key = `${e.biome}|${e.cc}|${e.near.id}`;
    if (key !== this.backdropKey) {
      const im = svgImage(`bg:${key}`, backdropSvg(e));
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
    } else if (e.waiting) {
      look = night ? 'sleepy' : 'normal';
      captions.push(`packing my tiny backpack in ${e.near.name}`, night ? `${hhmm(e.local)} in ${e.near.name}. sleepy` : `tourist mode: ${e.near.name}`);
    } else {
      if (e.mode === 'swim') captions.push('just keep swimming', 'POV: the sea is bigger than you thought');
      else if (e.mode === 'fly') captions.push('wheee!', `flying over the sea to ${e.to.name}`);
      else if (e.biome === 'city') captions.push(e.remainingKm < 2.5 ? `${e.to.name}! I can see it!` : `bye bye ${e.near.name}`);
      else captions.push(`waddling through ${countryName(e.cc)}`, `POV: ${Math.round(e.remainingKm)} km to ${e.to.name}`);
      if (hours > 10 && e.mode === 'walk') captions.push(`${Math.round(hours)} more hours… are we there yet?`);
      const snack = COUNTRY[e.cc]?.snacks?.[0];
      if (snack && e.biome !== 'sea' && e.biome !== 'sky') captions.push(`smells like ${snack === 'palm' ? 'adventure' : snack} around here`);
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
    }
    // little fidgets now and then
    if (now > this.fidgetAt && !this.reaction && !e.waiting) {
      this.fidgetAt = now + rnd(25e3, 50e3);
      const f = pick(['wonder', 'happy', 'effort', 'dizzy']);
      this.react(f, f === 'dizzy' ? 'POV: you looked at the map upside down' : f === 'effort' ? 'one more step… one more step…' : f === 'wonder' ? `wait, is ${e.to.name} this way?` : 'life is good', 3000);
    }
    if (now - this.captionAt > 12e3 || !captions.includes(this.ambientCaption)) {
      this.captionAt = now;
      this.ambientCaption = captions[this.captionIdx++ % Math.max(1, captions.length)] ?? '';
    }
    const r = this.reaction;
    const big = e.biome === 'city' && e.near.pop >= 1e6;
    this.duck.set(LOOKS[r?.look ?? look] ?? LOOKS.normal, {
      band: Boolean(r?.band) || e.turbo || e.mode === 'run',
      bow: big || r?.look === 'love',
      umbrella: (e.rain || e.snow) && e.mode !== 'swim' && e.mode !== 'fly',
    });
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
    const names = propsFor(e);
    if (e.biome === 'sky') return;
    const n = e.waiting ? 6 : 7;
    for (let i = 0; i < n; i++) this.props.push(this.newProp(names, ZNEAR + ((ZFAR - ZNEAR) * i) / n + rnd(0, 0.8)));
  }
  newProp(names: string[], z = ZNEAR): Prop {
    const name = pick(names);
    const big = ['tower', 'house', 'shop', 'palm', 'pine', 'snowpine', 'tree'].includes(name);
    const sea = ['buoy', 'boat', 'fish'].includes(name);
    return { name, seed: (Math.random() * 9) | 0, side: Math.random() < 0.5 ? -1 : 1, lx: sea ? rnd(60, 320) : rnd(175, 300), z, size: big ? rnd(150, 185) : sea ? 110 : rnd(85, 110) };
  }
  syncClouds(e: Env) {
    const cover = e.weather?.cloud ?? 30;
    const want = e.biome === 'sky' ? 2 : Math.round(clamp(cover / 100) * 6) + (e.rain || e.snow ? 2 : 0);
    while (this.clouds.length < want) this.clouds.push({ x: rnd(-60, W), y: rnd(18, 70), s: rnd(50, 95), v: rnd(3, 8), rain: e.rain || e.thunder, seed: (Math.random() * 9) | 0 });
    while (this.clouds.length > want) this.clouds.pop();
    for (const c of this.clouds) c.rain = e.rain || e.thunder;
  }

  loop() {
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
    const g = this.bctx;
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
    const local = e.local.getUTCHours() + e.local.getUTCMinutes() / 60;
    if (!grey || e.dark > 0.5) {
      const arcT = e.dark > 0.5 ? ((local + 6) % 24) / 12 : clamp((local - 6) / 12);
      const sx = 30 + arcT * (W - 60), sy = 86 - Math.sin(arcT * Math.PI) * 44;
      g.beginPath();
      g.arc(sx, sy, 13, 0, Math.PI * 2);
      g.fillStyle = e.dark > 0.5 ? '#f6f0d2' : e.warm > 0.3 ? '#f7a35b' : '#f9d65c';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = e.dark > 0.5 ? '#c9c0a0' : '#e9a13b';
      g.stroke();
      if (e.dark > 0.5) {
        g.beginPath();
        g.arc(sx + 6, sy - 4, 11, 0, Math.PI * 2);
        g.fillStyle = rgb(top);
        g.fill();
      }
    }
    // clouds drifting
    for (const c of this.clouds) {
      c.x += c.v * dt;
      if (c.x > W + 10) c.x = -c.s - 10;
      const im = doodle(c.rain ? 'raincloud' : 'cloud', c.seed);
      if (im) g.drawImage(shade(`c${c.rain}${c.seed}`, im, dk * 0.8, wm), c.x, c.y - c.s / 2, c.s, c.s);
    }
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
    // backdrop
    if (this.backdrop) g.drawImage(shade(`bg:${this.backdropKey}`, this.backdrop, dk, wm), 0, 0, W, H);
    const v = this.speed(e);
    const proj = (z: number) => ({ y: hor + (H - hor) / z, s: 1 / z });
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
        g.lineWidth = Math.max(0.6, 5 * b.s);
        g.beginPath();
        g.moveTo(CX, a.y);
        g.lineTo(CX, b.y);
        g.stroke();
      }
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
        this.props.push(this.newProp(propsFor(e)));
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
      const x = CX + p.side * p.lx * s - size / 2;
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
  bus.addEventListener('cam', (ev) => !(window as any).kugoCamLock && cam?.update((ev as CustomEvent<CamTick>).detail));
  bus.addEventListener('cheer', (ev) => {
    const c = (ev as CustomEvent<{ name: string; message: string }>).detail;
    if (!cam || !c) return;
    const who = c.name && c.name !== 'Anonymous' ? c.name : 'someone';
    if (/\*{2,}/.test(`${c.message} ${c.name}`)) cam.react('evil', 'when someone uses bad words', 3500), cam.react('normal', 'anyway…', 2000);
    else if (/\b(love|luv|ti amo|ti voglio bene|cuore|adoro|heart)\b|<3|♥/i.test(c.message)) cam.react('love', `when ${who} says they love you`, 5000);
    else cam.react('happy', `when ${who} cheers for you`, 4500);
  });
  bus.addEventListener('cam-thanks', (ev) => {
    const n = (ev as CustomEvent<{ name: string | null }>).detail?.name;
    cam?.react('love', `when ${n ?? 'someone'} joins the pond`, 5000);
    cam?.react('star', 'thank you thank you thank you', 4000, true);
  });
}
