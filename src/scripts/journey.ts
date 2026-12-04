import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { SITE } from '../config';
import facts from '../data/facts.json';
import { characterById, type Anim } from '../data/characters';
import type { Weather } from './cam';
import { DEMO, MODE_ICON, MODE_LABEL, api, bus, countryName, escapeHtml, flag, fmtDuration, fmtShort, setAnim } from './common';
import { clearTurnstile, turnstileToken } from './turnstile';

// ───────── types (mirror the Worker's /api/state) ─────────
interface City { id: number; name: string; cc: string; lat: number; lon: number; pop: number }
interface Segment { mode: 'walk' | 'swim' | 'fly'; d0: number; d1: number; t0: number; t1: number }
interface Option { city: City; distanceKm: number; bearing: number; compass: string; hours: number; crossing: boolean; modes: Record<string, number>; votes: number }
interface Traveler {
  id: string;
  name: string;
  speeds: { walk: number; swim: number; fly: number };
  leg: { id: number; from: City; to: City; departAt: number; arriveAt: number; boostMs: number; distanceKm: number; chosenBy: string; waiting: boolean; segments: Segment[]; path?: string | null };
  poll: { closesAt: number; closed?: boolean; next?: City | null; options: Option[]; totalVotes: number; myVote: number | null };
  stops: { city: City; arrivedAt: number; chosenBy?: string; trail?: string }[];
  histKey?: string;
  weather?: Weather | null;
  stats: { kmTravelledBefore: number; citiesVisited: number };
  boosts: Boost[];
}
interface Boost { id: number; legId: number; kind: 'cheer' | 'supporter'; name: string | null; ms: number; windowMs: number; at: number }
interface State { now: number; travelers: Traveler[]; turnstile: boolean; cheers?: Cheer[] }
interface Cheer { id: number; traveler: string; name: string; message: string; createdAt: number }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const HOUR = 3600e3;

// ───────── geo helpers ─────────
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
function interp(a: { lat: number; lon: number }, b: { lat: number; lon: number }, t: number): [number, number] {
  const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d < 1e-9) return [a.lat, a.lon];
  const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  let lon = deg(Math.atan2(y, x));
  // keep longitudes continuous with the start point, so routes across the 180° line don't streak across the map
  while (lon - a.lon > 180) lon -= 360;
  while (lon - a.lon < -180) lon += 360;
  return [deg(Math.atan2(z, Math.hypot(x, y))), lon];
}
/** Same city, with its longitude shifted by ±360° to be next to `refLon` (for drawing only). */
const near = <T extends { lon: number }>(c: T, refLon: number): T => {
  let lon = c.lon;
  while (lon - refLon > 180) lon -= 360;
  while (lon - refLon < -180) lon += 360;
  return lon === c.lon ? c : { ...c, lon };
};
/** The leg's cities, shifted so the whole journey is drawn as one continuous line. */
function drawLeg(t: Traveler) {
  const stops: City[] = [];
  for (const st of t.stops) stops.push(stops.length ? near(st.city, stops[stops.length - 1].lon) : st.city);
  const from = stops.length ? near(t.leg.from, stops[stops.length - 1].lon) : t.leg.from;
  const to = near(t.leg.to, from.lon);
  return { stops, from, to, options: t.poll.options.map((o) => ({ ...o, city: near(o.city, to.lon) })) };
}
// ───────── street paths (encoded polylines from the server) ─────────
type Pt = [number, number];
function decode(str: string): Pt[] {
  const pts: Pt[] = [];
  let i = 0, lat = 0, lon = 0;
  const next = () => {
    let r = 0, sh = 0, b: number;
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
    pts.push([lat / 1e5, lon / 1e5]);
  }
  return pts;
}
interface Path { pts: Pt[]; cum: number[] }
const pathCache = new Map<string, { ref: number; p: Path }>();
/** Decoded path with longitudes unwrapped next to `refLon` and cumulative lengths (for "x% along"). */
function pathOf(enc: string | null | undefined, refLon: number): Path | null {
  if (!enc) return null;
  const hit = pathCache.get(enc);
  let p = hit && Math.abs(hit.ref - refLon) < 1e-9 ? hit.p : undefined;
  if (!p) {
    const pts = decode(enc);
    if (pts.length < 2) return null;
    let ref = refLon;
    for (const q of pts) {
      while (q[1] - ref > 180) q[1] -= 360;
      while (q[1] - ref < -180) q[1] += 360;
      ref = q[1];
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      const dy = pts[i][0] - pts[i - 1][0], dx = (pts[i][1] - pts[i - 1][1]) * Math.cos(rad(pts[i][0]));
      cum.push(cum[i - 1] + Math.hypot(dx, dy));
    }
    p = { pts, cum };
    if (pathCache.size > 300) pathCache.clear();
    pathCache.set(enc, { ref: refLon, p });
  }
  return p;
}
function along(p: Path, d: number): Pt {
  const total = p.cum[p.cum.length - 1] || 1;
  const target = Math.min(1, Math.max(0, d)) * total;
  let lo = 0, hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.cum[mid] < target) lo = mid;
    else hi = mid;
  }
  const seg = p.cum[hi] - p.cum[lo] || 1;
  const k = (target - p.cum[lo]) / seg;
  return [p.pts[lo][0] + (p.pts[hi][0] - p.pts[lo][0]) * k, p.pts[lo][1] + (p.pts[hi][1] - p.pts[lo][1]) * k];
}
function slice(p: Path, d0: number, d1: number): Pt[] {
  const total = p.cum[p.cum.length - 1] || 1;
  const out: Pt[] = [along(p, d0)];
  for (let i = 0; i < p.pts.length; i++) if (p.cum[i] > d0 * total && p.cum[i] < d1 * total) out.push(p.pts[i]);
  out.push(along(p, d1));
  return out;
}
/** The current leg's line between distance fractions d0..d1: the street path, or the great circle. */
function legLine(t: Traveler, d0: number, d1: number, n = 16): Pt[] {
  const dl = drawLeg(t);
  const p = pathOf(t.leg.path, dl.from.lon);
  return p ? slice(p, d0, d1) : arc(dl.from, dl.to, d0, d1, n);
}
function legPoint(t: Traveler, d: number): Pt {
  const dl = drawLeg(t);
  const p = pathOf(t.leg.path, dl.from.lon);
  return p ? along(p, d) : interp(dl.from, dl.to, d);
}

const arc = (a: City, b: City, t0 = 0, t1 = 1, n = 20) => Array.from({ length: n + 1 }, (_, i) => interp(a, b, t0 + ((t1 - t0) * i) / n));

// ───────── demo data (used until SITE.apiUrl is set) ─────────
const VENICE: City = { id: 3164603, name: 'Venice', cc: 'IT', lat: 45.4371, lon: 12.3326, pop: 51298 };
const TREVISO: City = { id: 3165201, name: 'Treviso', cc: 'IT', lat: 45.6667, lon: 12.2416, pop: 77604 };
const DEMO_OPTIONS: Option[] = [
  { city: { id: 3178197, name: 'Conegliano', cc: 'IT', lat: 45.8881, lon: 12.302, pop: 30765 }, distanceKm: 25, bearing: 11, compass: 'N', hours: 5.2, crossing: false, modes: { walk: 25 }, votes: 4 },
  { city: { id: 3168429, name: 'San Donà di Piave', cc: 'IT', lat: 45.6302, lon: 12.5681, pop: 32819 }, distanceKm: 26, bearing: 99, compass: 'E', hours: 5.4, crossing: false, modes: { walk: 26 }, votes: 2 },
  { city: { id: 3164419, name: 'Vicenza', cc: 'IT', lat: 45.5467, lon: 11.5475, pop: 107129 }, distanceKm: 56, bearing: 256, compass: 'W', hours: 11.6, crossing: false, modes: { walk: 56 }, votes: 5 },
  { city: { id: 3182297, name: 'Bassano del Grappa', cc: 'IT', lat: 45.7666, lon: 11.7274, pop: 38224 }, distanceKm: 41, bearing: 286, compass: 'W', hours: 8.6, crossing: false, modes: { walk: 41 }, votes: 3 },
  { city: { id: 3181913, name: 'Bolzano', cc: 'IT', lat: 46.4907, lon: 11.3398, pop: 99049 }, distanceKm: 115, bearing: 323, compass: 'NW', hours: 24, crossing: false, modes: { walk: 115 }, votes: 6 },
];
function demoState(): State {
  const now = Date.now();
  let mine: number | null = null;
  let boosts: Boost[] = [];
  let departAt = now - 1.6 * HOUR;
  try {
    mine = Number(localStorage.getItem('demo-vote')) || null;
    boosts = JSON.parse(localStorage.getItem('demo-boosts') || '[]');
    const saved = Number(localStorage.getItem('demo-depart'));
    if (saved && now - saved < 5 * HOUR) departAt = saved;
    else localStorage.setItem('demo-depart', String(departAt));
  } catch {}
  // Venice → Treviso: 26.5 km on foot.
  const km = [26.5];
  const modes: Segment['mode'][] = ['walk'];
  const sp = { walk: 4.8, swim: 2.5, fly: 35 };
  const hrs = km.map((k, i) => k / sp[modes[i]]);
  const total = hrs.reduce((a, b) => a + b, 0);
  let acc = 0, dacc = 0;
  const segments = km.map((k, i) => {
    const s = { mode: modes[i], d0: dacc / 26.5, d1: (dacc + k) / 26.5, t0: acc / total, t1: (acc + hrs[i]) / total };
    acc += hrs[i]; dacc += k;
    return s;
  });
  const options = DEMO_OPTIONS.map((o) => ({ ...o, votes: o.votes + (mine === o.city.id ? 1 : 0) }));
  const boostMs = Math.min(boosts.reduce((a, b) => a + b.ms, 0), total * HOUR * 0.5);
  return {
    now,
    turnstile: false,
    travelers: [{
      id: 'kugo', name: 'Kugo', speeds: sp,
      leg: { id: 1, from: VENICE, to: TREVISO, departAt, arriveAt: departAt + total * HOUR - boostMs, boostMs, distanceKm: 26.5, chosenBy: 'start', waiting: false, segments },
      poll: { closesAt: departAt + total * HOUR - boostMs - 20 * 60e3, options, totalVotes: options.reduce((a, o) => a + o.votes, 0), myVote: mine },
      stops: [],
      stats: { kmTravelledBefore: 0, citiesVisited: 1 },
      boosts: boosts.filter((b) => now - b.at < 15 * 60e3),
    }],
  };
}

/** Demo only: pretend a boost happened (cheer or new supporter). */
function demoBoost(kind: Boost['kind'], name: string | null) {
  try {
    const list: Boost[] = JSON.parse(localStorage.getItem('demo-boosts') || '[]');
    list.push({ id: Date.now(), legId: 1, kind, name, ms: (kind === 'cheer' ? SITE.boostMinutes : 60) * 60e3, windowMs: kind === 'cheer' ? 6000 : 10 * 60e3, at: Date.now() });
    localStorage.setItem('demo-boosts', JSON.stringify(list.slice(-20)));
  } catch {}
}

// ───────── state ─────────
let state: State | null = null;
let selected = 'kugo';
let skew = 0;
const now = () => Date.now() + skew;
const sel = () => state?.travelers.find((t) => t.id === selected) ?? state?.travelers[0] ?? null;

/** Where is a traveler right now? Returns distance fraction, mode, lat/lon. */
function where(t: Traveler, at = now()) {
  const { leg } = t;
  if (leg.waiting || !leg.segments.length) return { d: 0, mode: 'idle' as Anim, pos: [leg.from.lat, leg.from.lon] as [number, number], f: 0 };
  // just arrived: a few minutes' rest in the city before setting off
  if (at < leg.departAt) return { d: 0, mode: 'idle' as Anim, pos: legPoint(t, 0), f: 0 };
  const f = Math.min(1, Math.max(0, (at - leg.departAt) / (leg.arriveAt - leg.departAt)));
  let seg = leg.segments[leg.segments.length - 1];
  for (const s of leg.segments) if (f <= s.t1) { seg = s; break; }
  const local = seg.t1 > seg.t0 ? (f - seg.t0) / (seg.t1 - seg.t0) : 1;
  let d = seg.d0 + local * (seg.d1 - seg.d0);
  const rp = ramps.get(t.id);
  if (rp && at < rp.start + rp.dur) {
    const k = (at - rp.start) / rp.dur;
    d = rp.from + (d - rp.from) * (1 - (1 - k) ** 3); // ease-out: the traveler visibly speeds up
  }
  return { d, mode: seg.mode as Anim, pos: legPoint(t, d), f };
}

async function load() {
  try {
    const prev = state;
    // tell the server which version of the trip-so-far we already have, so it isn't sent again every minute
    const known = prev?.travelers.filter((t) => t.histKey).map((t) => `${t.id}~${t.histKey}`).join(',');
    let s = DEMO ? demoState() : await api<State>(`/api/state${known ? `?h=${encodeURIComponent(known)}` : ''}`);
    if (!DEMO && s.travelers.some((t) => t.stops === null && !prev?.travelers.find((x) => x.id === t.id)?.stops)) s = await api<State>('/api/state');
    for (const t of s.travelers) if (t.stops === null) t.stops = prev!.travelers.find((x) => x.id === t.id)!.stops;
    skew = DEMO ? 0 : s.now - Date.now();
    for (const t of s.travelers) {
      const fresh = t.boosts.filter((b) => !seenBoosts.has(b.id));
      fresh.forEach((b) => seenBoosts.add(b.id));
      if (!prev) {
        // just arrived on the page: thank a supporter from the last couple of minutes
        const recent = fresh.filter((b) => b.kind === 'supporter' && now() - b.at < 120e3).pop();
        if (recent) queueMicrotask(() => thank(t.id, recent.name));
        continue;
      }
      const old = prev.travelers.find((x) => x.id === t.id);
      if (!fresh.length || !old || old.leg.id !== t.leg.id) continue;
      const supporter = fresh.filter((b) => b.kind === 'supporter').pop();
      ramps.set(t.id, { from: where(old).d, start: now(), dur: supporter ? 45000 : 5000 });
      tempAnim.set(t.id, { anim: 'run', until: now() + (supporter ? 45000 : 5000) });
      if (supporter) queueMicrotask(() => thank(t.id, supporter.name));
    }
    state = s;
    if (s.cheers) bus.dispatchEvent(new CustomEvent('state-cheers', { detail: { cheers: s.cheers, turnstile: s.turnstile } }));
    $('journey-error').hidden = true;
    render();
  } catch (e) {
    console.error(e);
    const box = $('journey-error');
    box.hidden = false;
    box.textContent = 'Kugo is napping (could not reach the server). Retrying soon…';
  }
}

// ───────── map ─────────
let map: L.Map;
interface Layers { marker: L.Marker; done: L.Polyline; todo: L.Polyline; past: L.Polyline; stops: L.LayerGroup }
const layers = new Map<string, Layers>();
let candLayer: L.LayerGroup;
let destMarker: L.Marker | null = null;
let follow = false;
let fittedKey = '';

function initMap() {
  map = L.map('map', { worldCopyJump: true, scrollWheelZoom: false }).setView([45.43, 12.33], 9);
  L.tileLayer(SITE.map.tiles, { maxZoom: SITE.map.maxZoom, attribution: SITE.map.attribution }).addTo(map);
  map.on('click', () => map.scrollWheelZoom.enable());
  map.on('dragstart', () => setFollow(false));
  candLayer = L.layerGroup().addTo(map);
  new ResizeObserver(() => map.invalidateSize()).observe($('map'));
}

function layersFor(t: Traveler): Layers {
  let l = layers.get(t.id);
  if (l) return l;
  const color = characterById(t.id).color;
  const icon = L.divIcon({
    className: 'traveler-marker',
    html: `<div class="bubble"></div><div class="sprite" data-anim="walk" data-character="${t.id}" role="img" aria-label="${escapeHtml(t.name)}"></div>`,
    iconSize: [64, 64],
    iconAnchor: [32, 58],
  });
  l = {
    past: L.polyline([], { color: '#2b1d14', weight: 4, opacity: 0.75, lineCap: 'round' }).addTo(map),
    done: L.polyline([], { color, weight: 5, opacity: 0.95, lineCap: 'round' }).addTo(map),
    todo: L.polyline([], { color: '#2b1d14', weight: 3, opacity: 0.7, dashArray: '2 10', lineCap: 'round' }).addTo(map),
    stops: L.layerGroup().addTo(map),
    marker: L.marker([t.leg.from.lat, t.leg.from.lon], { icon, zIndexOffset: 1000, keyboard: false }).addTo(map),
  };
  l.marker.on('click', () => {
    selected = t.id;
    render();
    say(t.id, QUACKS[(Math.random() * QUACKS.length) | 0], 2500, 'fly');
  });
  layers.set(t.id, l);
  return l;
}
const markerEl = (id: string) => layers.get(id)?.marker.getElement() as HTMLElement | undefined;
const spriteEl = (id: string) => markerEl(id)?.querySelector<HTMLElement>('.sprite') ?? null;

// ───────── animation: speech bubbles, speed-ups, thank-yous ─────────
const tempAnim = new Map<string, { anim: Anim; until: number }>();
const ramps = new Map<string, { from: number; start: number; dur: number }>();
const seenBoosts = new Set<number>();
const QUACKS = ['Quack!', 'Hi!', 'Weee!', 'Are we there yet?', 'Snack break?', '*waddle waddle*'];

function say(id: string, html: string, ms: number, anim?: Anim) {
  const el = markerEl(id);
  if (!el) return;
  el.querySelector('.bubble')!.innerHTML = html;
  el.classList.add('talk');
  clearTimeout((el as any)._talk);
  (el as any)._talk = setTimeout(() => el.classList.remove('talk'), ms);
  if (anim) tempAnim.set(id, { anim, until: now() + ms });
}

/** Is a supporter "turbo" running right now? Returns the boost or null. */
function turbo(t: Traveler) {
  return t.boosts.filter((b) => b.kind === 'supporter' && now() < b.at + b.windowMs).pop() ?? null;
}

const thanksLine = (name: string | null) => (name ? `Thank you, ${escapeHtml(name)}!` : 'Thank you, kind friend!');

function thank(travelerId: string, name: string | null) {
  bus.dispatchEvent(new CustomEvent('cam-thanks', { detail: { travelerId, name } }));
  say(travelerId, thanksLine(name), 9000);
  const dlg = document.getElementById('thanks-dialog');
  if (dlg) {
    document.getElementById('thanks-text')!.innerHTML = `${name ? `<b>${escapeHtml(name)}</b>` : 'Someone'} joined the pond!`;
    (document.getElementById('thanks-img') as HTMLImageElement).src = `/img/pond/${['chick-4', 'turtle-6', 'chick-2', 'turtle-2'][(Math.random() * 4) | 0]}.webp`;
    dlg.hidden = false;
    clearTimeout((dlg as any)._t);
    (dlg as any)._t = setTimeout(() => (dlg.hidden = true), 12000);
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let i = 0; i < 40; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      c.textContent = ['★', '✦', '♥', '✶', '●', '✧'][(Math.random() * 6) | 0];
      c.style.color = ['#f6c33b', '#f39bb0', '#7cc4e8', '#8bc34a', '#f29a2e'][(Math.random() * 5) | 0];
      c.style.left = `${Math.random() * 100}vw`;
      c.style.animationDuration = `${2.5 + Math.random() * 2.5}s`;
      c.style.animationDelay = `${Math.random() * 0.8}s`;
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 6000);
    }
  }
}
document.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('#thanks-dialog [data-close]')) document.getElementById('thanks-dialog')!.hidden = true;
});

function updateAnim(t: Traveler, mode: Anim) {
  const sp = spriteEl(t.id);
  if (!sp) return;
  const temp = tempAnim.get(t.id);
  let want: Anim = temp && now() < temp.until ? temp.anim : mode;
  if (want === 'walk' && turbo(t)) want = 'run';
  if (want === 'idle' && t.leg.waiting && Math.floor(now() / 20000) % 3 === 2) want = 'swim';
  if (sp.dataset.anim !== want || !sp.style.backgroundImage) setAnim(sp, want, t.id);
}

// cheers float above the traveler now and then; a new cheer makes him sprint
let cheers: Cheer[] = [];
bus.addEventListener('cheers', (e) => (cheers = (e as CustomEvent<Cheer[]>).detail));
bus.addEventListener('cheer', async (e) => {
  const c = (e as CustomEvent<Cheer & { own?: boolean }>).detail;
  const t = state?.travelers.find((x) => x.id === c.traveler) ?? sel();
  if (!t) return;
  if (DEMO) demoBoost('cheer', c.name);
  if (c.own || DEMO) await load(); // your own cheer: fetch the new boost now (others arrive with the regular refresh)
  say(t.id, `<b>${escapeHtml(c.name)}:</b>${escapeHtml(c.message)}`, 7000);
});
function randomBubble() {
  const t = sel();
  const el = t && markerEl(t.id);
  if (t && el && !document.hidden && !el.classList.contains('talk')) {
    const tb = turbo(t);
    if (tb) say(t.id, thanksLine(tb.name), 6500);
    else if (cheers.length) {
      const c = cheers[(Math.random() * Math.min(cheers.length, 20)) | 0];
      say(t.id, `<b>${escapeHtml(c.name)}:</b>${escapeHtml(c.message)}`, 6500);
    }
  }
  setTimeout(randomBubble, 14000 + Math.random() * 8000);
}

// ───────── drawing ─────────
function setFollow(on: boolean) {
  follow = on;
  $('btn-follow').textContent = `${on ? '✔' : '⌖'} Follow the traveler`;
  const t = sel();
  if (on && t) map.setView(where(t).pos, Math.max(map.getZoom(), 11), { animate: true });
}

function drawStatic() {
  const s = state!;
  for (const t of s.travelers) {
    const l = layersFor(t);
    const dl = drawLeg(t);
    const past: [number, number][] = [];
    for (let i = 1; i < dl.stops.length; i++) {
      const tr = pathOf(t.stops[i].trail, dl.stops[i - 1].lon);
      past.push(...(tr ? tr.pts : arc(dl.stops[i - 1], dl.stops[i], 0, 1, 12)));
    }
    l.past.setLatLngs(past);
    l.stops.clearLayers();
    for (const st of [...dl.stops, ...(t.leg.waiting ? [] : [dl.from])]) {
      L.marker([st.lat, st.lon], { icon: L.divIcon({ className: '', html: '<div class="dot-marker"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) })
        .bindTooltip(`${flag(st.cc)} ${escapeHtml(st.name)}`, { direction: 'top' })
        .addTo(l.stops);
    }
  }
  // destination + candidates for the selected traveler
  const t = sel()!;
  const dl = drawLeg(t);
  destMarker?.remove();
  destMarker = L.marker([dl.to.lat, dl.to.lon], {
    icon: L.divIcon({ className: '', html: `<div class="dot-marker dest"></div><span class="stamp-marker">${escapeHtml(t.leg.to.name)}</span>`, iconSize: [16, 16], iconAnchor: [8, 8] }),
  }).addTo(map);
  candLayer.clearLayers();
  for (const o of dl.options) {
    L.polyline(arc(dl.to, o.city, 0, 1, 10), { color: o.crossing ? '#1084d0' : '#000080', weight: 2, opacity: 0.55, dashArray: '4 8' }).addTo(candLayer);
    L.marker([o.city.lat, o.city.lon], { icon: L.divIcon({ className: '', html: '<div class="dot-marker cand"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }) })
      .bindTooltip(`Option: ${escapeHtml(o.city.name)}${o.crossing ? ' (across the sea)' : ''}`, { direction: 'top' })
      .addTo(candLayer);
  }
  const key = `${t.id}:${t.leg.id}`;
  if (fittedKey !== key) {
    fittedKey = key;
    fitOptions();
  }
}

function fitOptions() {
  const t = sel();
  if (!t) return;
  const dl = drawLeg(t);
  const pts = [[dl.from.lat, dl.from.lon], [dl.to.lat, dl.to.lon], ...dl.options.map((o) => [o.city.lat, o.city.lon]), ...(pathOf(t.leg.path, dl.from.lon)?.pts ?? [])] as [number, number][];
  map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 10 });
}

/**
 * Turn Kugo the way he is going right now: look ~300 m behind and ahead on his route, measure the direction
 * on screen, face left or right, and lean towards it (a little when walking, more when flying).
 */
const lastTilt = new Map<string, string>();
function orient(t: Traveler, w: ReturnType<typeof where>, to: City) {
  const el = markerEl(t.id);
  if (!el) return;
  let tilt = 0, flip = false;
  if (!t.leg.waiting) {
    const step = Math.min(0.02, Math.max(0.0005, 0.3 / Math.max(0.3, t.leg.distanceKm)));
    const a = map.latLngToLayerPoint(legPoint(t, Math.max(0, w.d - step)));
    const b = map.latLngToLayerPoint(legPoint(t, Math.min(1, w.d + step)));
    let dx = b.x - a.x, dy = b.y - a.y;
    if (Math.hypot(dx, dy) < 0.5) {
      // too close to tell on screen (zoomed far out): head for the destination
      const p = map.latLngToLayerPoint(w.pos), q = map.latLngToLayerPoint([to.lat, to.lon]);
      dx = q.x - p.x;
      dy = q.y - p.y;
    }
    flip = dx < 0;
    let deg = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI; // 0 = straight ahead, + = downhill on screen
    const max = w.mode === 'fly' ? 50 : 30;
    tilt = Math.round(Math.max(-max, Math.min(max, deg)));
  }
  const key = `${flip}|${tilt}`;
  if (lastTilt.get(t.id) === key) return;
  lastTilt.set(t.id, key);
  el.classList.toggle('flip', flip);
  el.style.setProperty('--tilt', `${tilt}deg`);
}

function drawLive() {
  for (const t of state!.travelers) {
    const l = layersFor(t);
    const w = where(t);
    const dl = drawLeg(t);
    l.done.setLatLngs(t.leg.waiting ? [] : legLine(t, 0, w.d));
    l.todo.setLatLngs(t.leg.waiting ? [] : legLine(t, w.d, 1));
    l.marker.setLatLng(w.pos);
    orient(t, w, dl.to);
    markerEl(t.id)?.classList.toggle('turbo', Boolean(turbo(t)));
    updateAnim(t, w.mode);
    if (follow && t.id === selected) map.panTo(w.pos, { animate: false });
  }
}

// ───────── panels ─────────
function renderTabs() {
  const box = $('journey-tabs');
  const ts = state!.travelers;
  box.hidden = ts.length < 2;
  if (ts.length < 2) return;
  box.innerHTML = ts
    .map((t) => `<button role="tab" aria-selected="${t.id === selected}" data-t="${t.id}"><img src="/sprites/${t.id}/icon.png" alt="">${escapeHtml(t.name)}</button>`)
    .join('');
}

function render() {
  const t = sel();
  if (!t) return;
  selected = t.id;
  $('demo-banner').hidden = !DEMO;
  renderTabs();
  const { from, to } = t.leg;
  $('route-from').textContent = `${flag(from.cc)} ${from.name}`;
  $('route-to').textContent = t.leg.waiting ? '???' : `${flag(to.cc)} ${to.name}`;
  const why = t.leg.chosenBy === 'random' ? ' (nobody voted, so he picked it himself)' : t.leg.chosenBy === 'admin' ? ' (special detour!)' : '';
  $('status-line').innerHTML = t.leg.waiting
    ? `${escapeHtml(t.name)} is packing his tiny suitcase in <b>${escapeHtml(from.name)}</b>.`
    : `${escapeHtml(t.name)} is travelling from <b>${escapeHtml(from.name)}</b> to <b>${escapeHtml(to.name)}</b>${why}.`;
  $('cd-label').textContent = t.leg.waiting ? 'Leaves in' : 'Arrives in';
  $('st-leg').textContent = t.leg.waiting ? '-' : `${t.leg.distanceKm} km`;
  $('st-cities').textContent = String(t.stats.citiesVisited);
  $('st-boost').textContent = t.leg.boostMs ? `-${Math.round(t.leg.boostMs / 60e3)} min` : '-';
  $('poll-who').textContent = t.name;
  renderPostcard(t.leg.waiting ? from : to, t.leg.waiting ? 'Greetings from' : 'Next stop');
  renderPoll(t);
  drawStatic();
  tick();
}

/** Compass bearing he is walking towards at fraction d of the leg (~300 m before → after, so street bends count). */
function headingAt(t: Traveler, d: number) {
  const step = Math.min(0.02, Math.max(0.0005, 0.3 / Math.max(0.3, t.leg.distanceKm)));
  const a = legPoint(t, Math.max(0, d - step)), b = legPoint(t, Math.min(1, d + step));
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/**
 * The real route behind Kugo, for the cam's road: [metres behind him, metres to his right] at a few distances,
 * measured in his own direction of walking. Stops at the start of the leg.
 */
/** His direction over the last few dozen metres: the bit of road right behind him points straight at the camera. */
function camHeading(t: Traveler, d: number) {
  const back = 50 / (t.leg.distanceKm * 1000);
  if (d - back < 0) return headingAt(t, d);
  const a = legPoint(t, d - back), b = legPoint(t, d);
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x = Math.cos(rad(a[0])) * Math.sin(rad(b[0])) - Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return x === 0 && y === 0 ? headingAt(t, d) : ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function trailBehind(t: Traveler, d: number, heading: number): [number, number][] {
  const h = rad(heading);
  const [lat0, lon0] = legPoint(t, d);
  const fx = Math.sin(h), fy = Math.cos(h);
  const out: [number, number][] = [];
  for (const s of [0, 25, 50, 75, 100, 130, 160, 200, 250, 300, 360, 430, 510, 600, 700, 820, 960, 1120, 1300, 1500, 1750, 2050, 2400, 2800]) {
    const f = d - s / (t.leg.distanceKm * 1000);
    if (f < 0) break;
    const [la, lo] = legPoint(t, f);
    const dx = (lo - lon0) * 111320 * Math.cos(rad(lat0)), dy = (la - lat0) * 110540;
    out.push([-(dx * fx + dy * fy), dx * fy - dy * fx]);
  }
  return out;
}

const resting = (t: Traveler, at = now()) => !t.leg.waiting && at < t.leg.departAt;

function camView(t: Traveler, d: number) {
  if (t.leg.waiting) return { heading: null, trail: null };
  if (resting(t)) return { heading: headingAt(t, 0), trail: null };
  const heading = camHeading(t, d);
  return { heading, trail: trailBehind(t, d, heading) };
}

function tick() {
  const t = sel();
  if (!t) return;
  const at = now();
  const w = where(t, at);
  const rest = resting(t, at);
  bus.dispatchEvent(new CustomEvent('cam', { detail: { t, d: w.d, mode: w.mode, pos: w.pos, turbo: Boolean(turbo(t)), at, resting: rest, ...camView(t, w.d) } }));
  const left = t.leg.arriveAt - at;
  // arrived: say so on the map and in the poll box, and fetch the next trip
  if (rest !== wasResting.get(t.id)) {
    const first = !wasResting.has(t.id);
    wasResting.set(t.id, rest);
    renderPoll(t);
    if (rest && !first) say(t.id, `Arrived in <b>${escapeHtml(t.leg.from.name)}</b>! I sent you a postcard`, 9000);
  }
  if (left <= -8000 && !arrivalLoaded.has(t.leg.id)) {
    arrivalLoaded.add(t.leg.id);
    load();
  }
  const p = t.leg.waiting ? Math.min(1, (at - t.leg.departAt) / (t.leg.arriveAt - t.leg.departAt)) : w.d;
  $('progress-bar').style.width = `${Math.max(0, p) * 100}%`;
  $('progress-label').textContent = t.leg.waiting ? 'packing…' : rest ? `exploring ${t.leg.from.name}` : `${(w.d * 100).toFixed(1)}%`;
  $('countdown').textContent = left > 0 ? fmtDuration(left) : 'any second now…';
  const pollLeft = t.poll.closesAt - at;
  $('poll-closes').textContent = pollLeft > 0 ? fmtDuration(pollLeft) : 'closed';
  if (pollLeft <= 0 && !t.poll.closed && !pollClosedShown.has(t.leg.id)) {
    pollClosedShown.add(t.leg.id);
    renderPoll(t);
    setTimeout(() => load(), 4000); // fetch the winner
  }
  // votes closed but the winner isn't known yet: ask again every 20 s until it is
  if (pollLeft <= 0 && !t.poll.next && left > 0 && at - lastWinnerCheck > 20e3) {
    lastWinnerCheck = at;
    load();
  }
  // announce the next city once
  if (t.poll.next && !announced.has(t.leg.id)) {
    announced.add(t.leg.id);
    say(t.id, `Next stop after ${escapeHtml(t.leg.to.name)}: <b>${escapeHtml(t.poll.next.name)}</b>!`, 9000);
  }
  const togo = t.leg.waiting ? 0 : t.leg.distanceKm * (1 - w.d);
  $('st-togo').textContent = t.leg.waiting ? '-' : `${togo.toFixed(2)} km`;
  $('st-total').textContent = `${(t.stats.kmTravelledBefore + (t.leg.waiting ? 0 : t.leg.distanceKm * w.d)).toFixed(2)} km`;
  const temp = tempAnim.get(t.id);
  const shown = temp && at < temp.until ? temp.anim : w.mode;
  const speed = shown === 'walk' || shown === 'swim' || shown === 'fly' ? ` at ${t.speeds[shown]} km/h` : '';
  const tb = turbo(t);
  $('mode-now').innerHTML = `${MODE_LABEL[shown] ?? ''}${tb ? '' : speed}${tb ? ` <span class="pill turbo">TURBO ${fmtDuration(tb.at + tb.windowMs - at)}</span>` : ''}`;
  $('sb-mode').textContent = `${MODE_LABEL[shown] ?? ''}`;
  $('sb-togo').textContent = t.leg.waiting ? 'waiting for votes' : rest ? `exploring ${t.leg.from.name}, off in ${fmtDuration(t.leg.departAt - at)}` : `${togo.toFixed(1)} km to go`;
  $('sb-eta').textContent = left > 0 ? `ETA ${new Date(t.leg.arriveAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}` : 'arriving…';
  const tray = document.getElementById('tray-kugo');
  if (tray) tray.textContent = `${t.leg.waiting ? t.leg.from.name : t.leg.to.name}`;
  $('ticker').textContent = t.leg.waiting
    ? `★ ${t.name} leaves ${t.leg.from.name} in ${fmtDuration(left)} ★ Vote for his first destination! ★ ${t.poll.totalVotes} votes so far ★ Send a cheer to give him a speed boost ★ He is collecting facts from cities and towns all over the world ★`
    : `★ ${t.name} is ${MODE_LABEL[w.mode] ?? 'travelling'} from ${t.leg.from.name} to ${t.leg.to.name} ★ ${togo.toFixed(1)} km to go ★ Arrives in ${fmtDuration(left)} ${t.poll.next ? `★ Votes are in! Next stop after ${t.leg.to.name}: ${t.poll.next.name} ★` : `★ Vote where he goes after ${t.leg.to.name}! ★`} Send a cheer = speed boost ★ He is collecting facts from cities and towns all over the world ★`;
  drawLive();
  if (left < -1500 && !reloading) {
    reloading = true;
    setTimeout(() => load().finally(() => (reloading = false)), 2000);
  }
}
let reloading = false;
const pollClosedShown = new Set<number>();
const announced = new Set<number>();
// the postcard from the city he just reached
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('#pc-open')) return;
  const t = sel();
  if (!t?.stops?.length) return;
  const i = t.stops.findLastIndex((x) => x.city.id === t.leg.from.id);
  import('./postcards').then((m) => m.openPostcard(t as never, i >= 0 ? i : t.stops.length - 1));
});
const wasResting = new Map<string, boolean>();
const arrivalLoaded = new Set<number>();
let lastWinnerCheck = 0;

// ───────── postcard facts ─────────
const factCache = new Map<number, { text: string; source: string } | null>();
async function wikiFact(c: City) {
  for (const title of [c.name, `${c.name}, ${countryName(c.cc)}`]) {
    try {
      const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`, { signal: AbortSignal.timeout(6000) });
      if (!r.ok) continue;
      const d = await r.json();
      if (d.type !== 'standard' || !d.extract) continue;
      if (d.coordinates) {
        const dLat = d.coordinates.lat - c.lat, dLon = (d.coordinates.lon - c.lon) * Math.cos(rad(c.lat));
        if (Math.hypot(dLat, dLon) * 111 > 40) continue; // a different place with the same name
      }
      const sentences = d.extract.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [d.extract];
      let text = '';
      for (const sentence of sentences) {
        if ((text + sentence).length > 280 && text) break;
        text += sentence;
      }
      return { text: text.trim(), source: d.content_urls?.desktop?.page ?? 'https://en.wikipedia.org' };
    } catch {}
  }
  return null;
}
async function renderPostcard(c: City, heading: string) {
  $('pc-heading').textContent = heading;
  $('pc-city').textContent = c.name;
  $('pc-stamp').textContent = c.cc;
  $('pc-country').textContent = `${flag(c.cc)} ${countryName(c.cc)} · pop. ${c.pop.toLocaleString('en')}`;
  const own = (facts as Record<string, string>)[String(c.id)];
  if (own) {
    $('pc-text').textContent = own;
    $('pc-source').textContent = '';
    return;
  }
  $('pc-text').textContent = 'Looking for a fun fact…';
  $('pc-source').textContent = '';
  if (!factCache.has(c.id)) factCache.set(c.id, await wikiFact(c));
  const f = factCache.get(c.id);
  if ($('pc-city').textContent !== c.name) return;
  if (f) {
    $('pc-text').textContent = f.text;
    $('pc-source').innerHTML = `from <a href="${f.source}" rel="noopener" target="_blank">Wikipedia</a>`;
  } else $('pc-text').textContent = `No fun fact about ${c.name} yet. Send one in!`;
}

// ───────── poll ─────────
function renderPoll(t: Traveler) {
  const closed = Boolean(t.poll.closed) || (!t.leg.waiting && now() >= t.poll.closesAt);
  const voted = t.poll.myVote !== null || closed;
  const win = t.poll.next?.id ?? null;
  const res = $('poll-result');
  const rest = resting(t);
  res.hidden = !closed && !rest;
  res.innerHTML = rest
    ? `${escapeHtml(t.name)} arrived in <b>${flag(t.leg.from.cc)} ${escapeHtml(t.leg.from.name)}</b>! Exploring the city for a bit, then off to <b>${flag(t.leg.to.cc)} ${escapeHtml(t.leg.to.name)}</b>.${t.stops?.length ? ` <button class="btn duck" type="button" id="pc-open">Read his postcard</button>` : ''}`
    : !closed ? '' : t.poll.next
    ? `Votes are in! Next stop after ${escapeHtml(t.leg.to.name)}: <b>${flag(t.poll.next.cc)} ${escapeHtml(t.poll.next.name)}</b>. ${escapeHtml(t.name)} is planning the route. A new round opens when he arrives.`
    : `Votes are in! ${escapeHtml(t.name)} is counting them and planning the route…`;
  $('poll-after').textContent = t.leg.waiting ? t.leg.from.name : t.leg.to.name;
  $('poll-total').textContent = `${t.poll.totalVotes} vote${t.poll.totalVotes === 1 ? '' : 's'}`;
  $('options').innerHTML = t.poll.options
    .map((o) => {
      const pct = t.poll.totalVotes ? Math.round((o.votes / t.poll.totalVotes) * 100) : 0;
      const modes = Object.entries(o.modes).map(([m, km]) => `<span class="pill ${m}">${MODE_ICON[m]} ${km} km</span>`).join('');
      return `<li class="option crayon-box${t.poll.myVote === o.city.id || win === o.city.id ? ' mine' : ''}${o.crossing ? ' sea' : ''}">
        ${o.crossing ? '<span class="pill sea">across the sea!</span>' : ''}
        <span class="name">${flag(o.city.cc)} ${escapeHtml(o.city.name)}</span>
        <span class="meta"><svg class="arrow" viewBox="0 0 24 24" style="transform:rotate(${o.bearing}deg)" aria-hidden="true"><path d="M12 2 L19 20 L12 15 L5 20 Z" fill="#f29a2e" stroke="#2b1d14" stroke-width="2" stroke-linejoin="round"/></svg>${o.compass} · ${o.distanceKm} km · ~${fmtShort(o.hours)}</span>
        <span class="modes">${modes}</span>
        ${voted ? `<span class="bar" title="${o.votes} votes"><i style="width:${pct}%"></i></span><span class="ui" style="font-size:.85rem">${o.votes} vote${o.votes === 1 ? '' : 's'} · ${pct}%</span>` : ''}
        <button class="btn${voted ? '' : ' duck'}" data-vote="${o.city.id}" ${voted ? 'disabled' : ''}>${win === o.city.id ? '★ Next stop!' : t.poll.myVote === o.city.id ? '✔ Your pick!' : closed ? 'Closed' : voted ? 'Voted' : 'Go here!'}</button>
      </li>`;
    })
    .join('');
}

async function vote(cityId: number) {
  const t = sel()!;
  const msg = $('vote-msg');
  msg.className = 'msg';
  msg.textContent = 'Sending your vote by carrier duck…';
  document.querySelectorAll<HTMLButtonElement>('#options button').forEach((b) => (b.disabled = true));
  try {
    if (DEMO) {
      localStorage.setItem('demo-vote', String(cityId));
      state = demoState();
    } else {
      const token = await turnstileToken($('turnstile-vote'), state!.turnstile);
      const r = await api<{ traveler: Traveler }>('/api/vote', { method: 'POST', body: JSON.stringify({ legId: t.leg.id, cityId, turnstileToken: token }) });
      clearTurnstile($('turnstile-vote'));
      state!.travelers = state!.travelers.map((x) => (x.id === r.traveler.id ? r.traveler : x));
    }
    const name = sel()!.poll.options.find((o) => o.city.id === cityId)?.city.name ?? 'there';
    msg.textContent = `Thanks! Your vote for ${name} is in. Here's how everyone has voted so far.`;
    say(t.id, 'Yay!', 2200, 'fly');
    render();
  } catch (e: any) {
    msg.className = 'msg err';
    msg.textContent = e.message || 'Something went wrong.';
    if (e.data?.traveler) {
      state!.travelers = state!.travelers.map((x) => (x.id === e.data.traveler.id ? e.data.traveler : x));
      render();
    } else if (e.status === 409) load();
    else renderPoll(t);
  }
}

// ───────── boot ─────────
function boot() {
  initMap();
  $('options').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-vote]');
    if (b && !b.disabled) vote(Number(b.dataset.vote));
  });
  $('journey-tabs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-t]');
    if (b) {
      selected = b.dataset.t!;
      fittedKey = '';
      render();
    }
  });
  const closeMenus = () => document.querySelectorAll('#journey details[open]').forEach((d) => d.removeAttribute('open'));
  $('btn-follow').addEventListener('click', () => (setFollow(!follow), closeMenus()));
  $('btn-options').addEventListener('click', () => (setFollow(false), fitOptions(), closeMenus()));
  $('btn-overview').addEventListener('click', () => {
    closeMenus();
    if (!state) return;
    setFollow(false);
    const pts: [number, number][] = [];
    for (const t of state.travelers) {
      const dl = drawLeg(t);
      pts.push(...dl.stops.map((c) => [c.lat, c.lon] as [number, number]), [dl.to.lat, dl.to.lon]);
    }
    map.fitBounds(L.latLngBounds(pts).pad(0.2), { maxZoom: 10 });
  });
  load().then(() => {
    // Demo preview of the supporter thank-you: open the site with ?thanks=Name
    const q = new URLSearchParams(location.search).get('thanks');
    if (DEMO && q !== null) {
      demoBoost('supporter', q || null);
      load();
    }
  });
  // the live cam (the heaviest part of the page) only loads and runs once it scrolls into view
  const stage = document.getElementById('cam-stage');
  if (stage) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      import('./cam').then((m) => m.initCam());
    }, { rootMargin: '200px' });
    io.observe(stage);
  }
  setInterval(tick, 1000);
  // Refresh: every 60 s while someone is looking, every 5 min if they've been idle for 5 min, never in a hidden tab.
  // This keeps the API far inside Cloudflare's free daily limits.
  let lastActive = Date.now();
  let lastLoad = Date.now();
  for (const ev of ['pointermove', 'keydown', 'scroll', 'touchstart']) addEventListener(ev, () => (lastActive = Date.now()), { passive: true });
  setInterval(() => {
    if (DEMO || document.hidden) return;
    const idle = Date.now() - lastActive > 5 * 60e3;
    if (Date.now() - lastLoad >= (idle ? 300e3 : 60e3)) {
      lastLoad = Date.now();
      load();
    }
  }, 5000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastLoad > 20e3) {
      lastLoad = Date.now();
      load();
    }
  });
  setTimeout(randomBubble, 6000);
}

boot();
