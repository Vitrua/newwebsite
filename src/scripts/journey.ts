import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { SITE } from '../config';
import facts from '../data/facts.json';
import type { Anim } from '../data/characters';
import { API, DEMO, api, countryName, escapeHtml, flag, fmtDuration, fmtShort, setAnim, setSkin } from './common';

// ───────── types (mirror the Worker's /api/state) ─────────
interface City { id: number; name: string; cc: string; lat: number; lon: number; pop: number }
interface Option { city: City; distanceKm: number; bearing: number; compass: string; votes: number }
interface State {
  now: number;
  speedKmh: number;
  leg: { id: number; from: City; to: City; departAt: number; arriveAt: number; distanceKm: number; chosenBy: string; waiting: boolean };
  poll: { closesAt: number; options: Option[]; totalVotes: number; myVote: number | null };
  stops: { city: City; arrivedAt: number; chosenBy?: string }[];
  stats: { kmTravelled: number; citiesVisited: number };
  turnstile: boolean;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ───────── geo helpers ─────────
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
function interp(a: City, b: City, t: number): [number, number] {
  // great-circle interpolation
  const φ1 = rad(a.lat), λ1 = rad(a.lon), φ2 = rad(b.lat), λ2 = rad(b.lon);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((φ2 - φ1) / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin((λ2 - λ1) / 2) ** 2));
  if (d < 1e-9) return [a.lat, a.lon];
  const A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
  const x = A * Math.cos(φ1) * Math.cos(λ1) + B * Math.cos(φ2) * Math.cos(λ2);
  const y = A * Math.cos(φ1) * Math.sin(λ1) + B * Math.cos(φ2) * Math.sin(λ2);
  const z = A * Math.sin(φ1) + B * Math.sin(φ2);
  return [deg(Math.atan2(z, Math.hypot(x, y))), deg(Math.atan2(y, x))];
}
const arc = (a: City, b: City, n = 24) => Array.from({ length: n + 1 }, (_, i) => interp(a, b, i / n));

// ───────── demo data (used until SITE.apiUrl is set) ─────────
const DEMO_CITIES: Record<string, City> = {
  venice: { id: 3164603, name: 'Venice', cc: 'IT', lat: 45.4371, lon: 12.3326, pop: 51298 },
  padova: { id: 3171728, name: 'Padova', cc: 'IT', lat: 45.408, lon: 11.8859, pop: 203725 },
};
const DEMO_OPTIONS: [City, number, number, string][] = [
  [{ id: 3182297, name: 'Bassano del Grappa', cc: 'IT', lat: 45.7666, lon: 11.7274, pop: 38224 }, 42, 343, 'N'],
  [{ id: 3168843, name: 'Rovigo', cc: 'IT', lat: 45.0698, lon: 11.7902, pop: 39347 }, 38, 192, 'S'],
  [{ id: 3181928, name: 'Bologna', cc: 'IT', lat: 44.4938, lon: 11.3387, pop: 366133 }, 112, 203, 'SW'],
  [{ id: 3164527, name: 'Verona', cc: 'IT', lat: 45.4299, lon: 10.9844, pop: 219103 }, 71, 272, 'W'],
  [{ id: 3164419, name: 'Vicenza', cc: 'IT', lat: 45.5467, lon: 11.5475, pop: 107129 }, 30, 299, 'NW'],
];
const DEMO_VOTES = [4, 2, 6, 5, 3];
function demoState(): State {
  const now = Date.now();
  const hour = 3600e3;
  const start = Math.floor(now / (24 * hour)) * 24 * hour; // stable within a day
  const departAt = start - 4 * hour;
  let mine: number | null = null;
  try { mine = Number(localStorage.getItem('demo-vote')) || null; } catch {}
  const options = DEMO_OPTIONS.map(([city, distanceKm, bearing, compass], i) => ({ city, distanceKm, bearing, compass, votes: DEMO_VOTES[i] + (mine === city.id ? 1 : 0) }));
  const progress = Math.min(1, (now - departAt) / (17.5 * hour));
  return {
    now,
    speedKmh: 2,
    leg: { id: 2, from: DEMO_CITIES.venice, to: DEMO_CITIES.padova, departAt, arriveAt: departAt + 17.5 * hour, distanceKm: 35, chosenBy: 'vote', waiting: false },
    poll: { closesAt: departAt + 17.5 * hour, options, totalVotes: options.reduce((a, o) => a + o.votes, 0), myVote: mine },
    stops: [{ city: DEMO_CITIES.venice, arrivedAt: departAt - 24 * hour }],
    stats: { kmTravelled: Math.round(35 * progress * 10) / 10, citiesVisited: 1 },
    turnstile: false,
  };
}

// ───────── state ─────────
let state: State | null = null;
let clockSkew = 0; // server time - local time
const now = () => Date.now() + clockSkew;

async function load() {
  try {
    const s = DEMO ? demoState() : await api<State>('/api/state');
    clockSkew = DEMO ? 0 : s.now - Date.now();
    state = s;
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
let kugoMarker: L.Marker;
let doneLine: L.Polyline, todoLine: L.Polyline, pastLine: L.Polyline;
let stopsLayer: L.LayerGroup, candLayer: L.LayerGroup, destMarker: L.Marker | null = null;
let follow = false;
let fittedLeg = -1;

function initMap() {
  map = L.map('map', { worldCopyJump: true, zoomControl: true, attributionControl: true, scrollWheelZoom: false }).setView([45.43, 12.33], 9);
  L.tileLayer(SITE.map.tiles, { maxZoom: SITE.map.maxZoom, attribution: SITE.map.attribution }).addTo(map);
  map.on('click', () => map.scrollWheelZoom.enable());
  map.on('dragstart', () => setFollow(false));
  pastLine = L.polyline([], { color: '#3b2a20', weight: 4, opacity: 0.8, lineCap: 'round' }).addTo(map);
  doneLine = L.polyline([], { color: '#f29a2e', weight: 5, opacity: 0.95, lineCap: 'round' }).addTo(map);
  todoLine = L.polyline([], { color: '#3b2a20', weight: 3, opacity: 0.7, dashArray: '2 10', lineCap: 'round' }).addTo(map);
  stopsLayer = L.layerGroup().addTo(map);
  candLayer = L.layerGroup().addTo(map);
  const icon = L.divIcon({
    className: 'kugo-marker',
    html: '<div class="bubble">Quack!</div><div class="sprite" data-anim="walk" role="img" aria-label="Kugo"></div>',
    iconSize: [64, 64],
    iconAnchor: [32, 58],
  });
  kugoMarker = L.marker([45.43, 12.33], { icon, zIndexOffset: 1000, keyboard: false }).addTo(map);
  kugoMarker.on('click', () => flap());
  new ResizeObserver(() => map.invalidateSize()).observe(document.getElementById('map')!);
}

const kugoEl = () => kugoMarker.getElement() as HTMLElement | null;
const kugoSprite = () => kugoEl()?.querySelector<HTMLElement>('.sprite') ?? null;
let tempAnimUntil = 0;
function baseAnim(): Anim {
  if (!state) return 'idle';
  if (state.leg.waiting) return Math.floor(now() / 20000) % 2 ? 'swim' : 'idle';
  return 'walk';
}
function updateAnim() {
  const sp = kugoSprite();
  if (!sp || now() < tempAnimUntil) return;
  const want = baseAnim();
  if (sp.dataset.anim !== want || !sp.style.backgroundImage) setAnim(sp, want);
}
function playFor(anim: Anim, ms: number, say?: string) {
  const sp = kugoSprite();
  if (!sp) return;
  setAnim(sp, anim);
  tempAnimUntil = now() + ms;
  const el = kugoEl();
  if (say && el) {
    el.querySelector('.bubble')!.textContent = say;
    el.classList.add('talk');
    setTimeout(() => el.classList.remove('talk'), ms);
  }
  setTimeout(updateAnim, ms + 50);
}
const QUACKS = ['Quack!', 'Hi!', 'Weee!', 'Are we there yet?', 'Snack break?', '*waddle waddle*'];
function flap() {
  playFor('fly', 2400, QUACKS[Math.floor(Math.random() * QUACKS.length)]);
}
function randomFidget() {
  if (state && !state.leg.waiting && now() >= tempAnimUntil && !document.hidden) playFor('run', 2200);
  setTimeout(randomFidget, 25000 + Math.random() * 30000);
}

function kugoPos(): [number, number] {
  const s = state!;
  const t = s.leg.waiting ? 0 : Math.min(1, Math.max(0, (now() - s.leg.departAt) / (s.leg.arriveAt - s.leg.departAt)));
  return interp(s.leg.from, s.leg.to, t);
}

function setFollow(on: boolean) {
  follow = on;
  $('btn-follow').setAttribute('aria-pressed', String(on));
  if (on && state) map.setView(kugoPos(), Math.max(map.getZoom(), 11), { animate: true });
}

function drawMap() {
  const s = state!;
  // past legs
  const past: [number, number][] = [];
  for (let i = 1; i < s.stops.length; i++) past.push(...arc(s.stops[i - 1].city, s.stops[i].city, 12));
  pastLine.setLatLngs(past);
  stopsLayer.clearLayers();
  s.stops.forEach((st) => {
    L.marker([st.city.lat, st.city.lon], { icon: L.divIcon({ className: '', html: '<div class="dot-marker"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) })
      .bindTooltip(`${flag(st.city.cc)} ${escapeHtml(st.city.name)}`, { direction: 'top' })
      .addTo(stopsLayer);
  });
  if (!s.leg.waiting) {
    L.marker([s.leg.from.lat, s.leg.from.lon], { icon: L.divIcon({ className: '', html: '<div class="dot-marker"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }) }).addTo(stopsLayer);
  }
  // destination + candidates
  destMarker?.remove();
  destMarker = L.marker([s.leg.to.lat, s.leg.to.lon], {
    icon: L.divIcon({ className: '', html: `<div class="dot-marker dest"></div><span class="stamp-marker">${escapeHtml(s.leg.to.name)}</span>`, iconSize: [16, 16], iconAnchor: [8, 8] }),
  }).addTo(map);
  candLayer.clearLayers();
  s.poll.options.forEach((o) => {
    L.polyline(arc(s.leg.to, o.city, 10), { color: '#2f6fb7', weight: 2, opacity: 0.5, dashArray: '4 8' }).addTo(candLayer);
    L.marker([o.city.lat, o.city.lon], { icon: L.divIcon({ className: '', html: '<div class="dot-marker cand"></div>', iconSize: [12, 12], iconAnchor: [6, 6] }) })
      .bindTooltip(`Option: ${escapeHtml(o.city.name)}`, { direction: 'top' })
      .addTo(candLayer);
  });
  if (fittedLeg !== s.leg.id) {
    fittedLeg = s.leg.id;
    const b = L.latLngBounds([[s.leg.from.lat, s.leg.from.lon], [s.leg.to.lat, s.leg.to.lon], ...s.poll.options.map((o) => [o.city.lat, o.city.lon] as [number, number])]);
    map.fitBounds(b.pad(0.15), { maxZoom: 10 });
  }
  tick();
}

function drawLiveLine() {
  const s = state!;
  const pos = kugoPos();
  const here = { ...s.leg.from, lat: pos[0], lon: pos[1] };
  doneLine.setLatLngs(s.leg.waiting ? [] : arc(s.leg.from, here, 16));
  todoLine.setLatLngs(s.leg.waiting ? [] : arc(here, s.leg.to, 16));
  kugoMarker.setLatLng(pos);
  const el = kugoEl();
  if (el) el.classList.toggle('flip', !s.leg.waiting && s.leg.to.lon < pos[1] - 1e-6);
  if (follow) map.panTo(pos, { animate: false });
}

// ───────── panels ─────────
function render() {
  const s = state!;
  $('demo-banner').hidden = !DEMO;
  const { from, to } = s.leg;
  $('route-from').textContent = `${flag(from.cc)} ${from.name}`;
  $('route-to').textContent = s.leg.waiting ? '???' : `${flag(to.cc)} ${to.name}`;
  $('status-line').innerHTML = s.leg.waiting
    ? `Kugo is packing his tiny suitcase in <b>${escapeHtml(from.name)}</b>.`
    : `Waddling from <b>${escapeHtml(from.name)}</b> to <b>${escapeHtml(to.name)}</b>${s.leg.chosenBy === 'random' ? ' (nobody voted, so he picked it himself)' : s.leg.chosenBy === 'admin' ? ' (special detour!)' : ''}.`;
  $('cd-label').textContent = s.leg.waiting ? 'Leaves in' : 'Arrives in';
  $('st-leg').textContent = s.leg.waiting ? '-' : `${s.leg.distanceKm} km`;
  $('st-speed').textContent = `${s.speedKmh} km/h`;
  $('st-cities').textContent = String(s.stats.citiesVisited);
  renderPostcard(s.leg.waiting ? from : to, s.leg.waiting ? 'Greetings from' : 'Next stop');
  renderPoll();
  drawMap();
}

function tick() {
  if (!state) return;
  const s = state;
  const t = now();
  const p = s.leg.waiting ? 0 : Math.min(1, Math.max(0, (t - s.leg.departAt) / (s.leg.arriveAt - s.leg.departAt)));
  $('progress-bar').style.width = `${(s.leg.waiting ? Math.min(1, (t - s.leg.departAt) / (s.leg.arriveAt - s.leg.departAt)) : p) * 100}%`;
  $('progress-label').textContent = s.leg.waiting ? 'packing…' : `${(p * 100).toFixed(1)}%`;
  const left = s.leg.arriveAt - t;
  $('countdown').textContent = left > 0 ? fmtDuration(left) : 'any second now…';
  $('poll-closes').textContent = left > 0 ? fmtDuration(left) : 'now';
  const togo = s.leg.waiting ? 0 : s.leg.distanceKm * (1 - p);
  $('st-togo').textContent = s.leg.waiting ? '-' : `${togo.toFixed(2)} km`;
  const prevDone = s.stats.kmTravelled - (s.leg.distanceKm || 0) * (s.leg.waiting ? 0 : (s.now - s.leg.departAt) / (s.leg.arriveAt - s.leg.departAt));
  $('st-total').textContent = `${Math.max(0, prevDone + s.leg.distanceKm * p).toFixed(2)} km`;
  $('ticker').textContent = s.leg.waiting
    ? `★ Kugo leaves ${s.leg.from.name} in ${fmtDuration(left)} ★ Vote for his first destination! ★ ${s.poll.totalVotes} votes so far ★ Click Kugo on the map to say hi ★`
    : `★ Kugo is waddling from ${s.leg.from.name} to ${s.leg.to.name} ★ ${togo.toFixed(1)} km to go ★ Arrives in ${fmtDuration(left)} ★ Vote where he goes after ${s.leg.to.name}! ★ ${s.poll.totalVotes} votes so far ★`;
  drawLiveLine();
  updateAnim();
  if (left < -1500 && !reloading) {
    reloading = true;
    setTimeout(() => load().finally(() => (reloading = false)), 2000);
  }
}
let reloading = false;

// ───────── postcard facts ─────────
const factCache = new Map<number, { text: string; source: string } | null>();
async function wikiFact(c: City) {
  const tries = [c.name, `${c.name}, ${countryName(c.cc)}`];
  for (const title of tries) {
    try {
      const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}?redirect=true`);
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
  const text = $('pc-text');
  const src = $('pc-source');
  const own = (facts as Record<string, string>)[String(c.id)];
  if (own) {
    text.textContent = own;
    src.textContent = '';
    return;
  }
  text.textContent = 'Looking for a fun fact…';
  src.textContent = '';
  if (!factCache.has(c.id)) factCache.set(c.id, await wikiFact(c));
  const f = factCache.get(c.id);
  if ($('pc-city').textContent !== c.name) return; // changed meanwhile
  if (f) {
    text.textContent = f.text;
    src.innerHTML = `from <a href="${f.source}" rel="noopener" target="_blank">Wikipedia</a>`;
  } else text.textContent = `Kugo hasn't found a fun fact about ${c.name} yet. Send him one!`;
}

// ───────── poll ─────────
function renderPoll() {
  const s = state!;
  const list = $('options');
  const voted = s.poll.myVote !== null;
  const after = s.leg.waiting ? s.leg.from.name : s.leg.to.name;
  $('poll-after').textContent = after;
  $('poll-total').textContent = `${s.poll.totalVotes} vote${s.poll.totalVotes === 1 ? '' : 's'}`;
  list.innerHTML = s.poll.options
    .map((o) => {
      const pct = s.poll.totalVotes ? Math.round((o.votes / s.poll.totalVotes) * 100) : 0;
      return `<li class="option crayon${s.poll.myVote === o.city.id ? ' mine' : ''}">
        <span class="name">${flag(o.city.cc)} ${escapeHtml(o.city.name)}</span>
        <span class="meta"><svg class="arrow" viewBox="0 0 24 24" style="transform:rotate(${o.bearing}deg)" aria-hidden="true"><path d="M12 2 L19 20 L12 15 L5 20 Z" fill="#f29a2e" stroke="#3b2a20" stroke-width="2" stroke-linejoin="round"/></svg>${o.compass} · ${o.distanceKm} km · ~${fmtShort((o.distanceKm / s.speedKmh) * 3600e3)}</span>
        ${voted ? `<span class="bar" title="${o.votes} votes"><i style="width:${pct}%"></i></span><span class="pixel">${o.votes} vote${o.votes === 1 ? '' : 's'} · ${pct}%</span>` : ''}
        <button class="btn${voted ? ' ghost' : ''}" data-vote="${o.city.id}" ${voted ? 'disabled' : ''}>${s.poll.myVote === o.city.id ? 'Your pick!' : voted ? 'Voted' : 'Go here!'}</button>
      </li>`;
    })
    .join('');
}

let tsLoaded: Promise<void> | null = null;
let tsWidget: string | null = null;
function turnstileToken(): Promise<string> {
  const w = window as any;
  tsLoaded ??= new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = () => res();
    sc.onerror = () => rej(new Error('Could not load the bot check.'));
    document.head.appendChild(sc);
  });
  return tsLoaded.then(
    () =>
      new Promise<string>((res, rej) => {
        const box = $('turnstile-box');
        if (tsWidget) w.turnstile.remove(tsWidget);
        tsWidget = w.turnstile.render(box, { sitekey: SITE.turnstileSiteKey, callback: res, 'error-callback': () => rej(new Error('Bot check failed.')) });
      }),
  );
}

async function vote(cityId: number) {
  const s = state!;
  const msg = $('vote-msg');
  msg.className = 'vote-msg';
  msg.textContent = 'Sending your vote by carrier duck…';
  list().forEach((b) => (b.disabled = true));
  try {
    if (DEMO) {
      localStorage.setItem('demo-vote', String(cityId));
      state = demoState();
    } else {
      let turnstileTokenValue: string | undefined;
      if (s.turnstile && SITE.turnstileSiteKey) turnstileTokenValue = await turnstileToken();
      const r = await api<{ state: State }>('/api/vote', { method: 'POST', body: JSON.stringify({ legId: s.leg.id, cityId, turnstileToken: turnstileTokenValue }) });
      state = r.state;
      $('turnstile-box').innerHTML = '';
    }
    const name = state!.poll.options.find((o) => o.city.id === cityId)?.city.name ?? 'there';
    msg.textContent = `Thanks! Your vote for ${name} is in. Here's how everyone has voted so far.`;
    playFor('fly', 2000, 'Yay!');
    render();
  } catch (e: any) {
    msg.className = 'vote-msg err';
    msg.textContent = e.message || 'Something went wrong.';
    if (e.data?.state) {
      state = e.data.state;
      render();
    } else if (e.status === 409) load();
    else renderPoll();
  }
}
const list = () => [...document.querySelectorAll<HTMLButtonElement>('#options button[data-vote]')];

// ───────── boot ─────────
function boot() {
  initMap();
  $('options').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-vote]');
    if (b && !b.disabled) vote(Number(b.dataset.vote));
  });
  $('btn-follow').addEventListener('click', () => setFollow(!follow));
  $('btn-overview').addEventListener('click', () => {
    if (!state) return;
    setFollow(false);
    const pts = [...state.stops.map((s) => [s.city.lat, s.city.lon]), [state.leg.to.lat, state.leg.to.lon], ...state.poll.options.map((o) => [o.city.lat, o.city.lon])] as [number, number][];
    map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 10 });
  });
  document.querySelectorAll<HTMLButtonElement>('.skins button[data-skin]').forEach((b) => {
    b.addEventListener('click', () => setSkin(b.dataset.skin!));
  });
  const syncSkinButtons = () =>
    document.querySelectorAll<HTMLButtonElement>('.skins button[data-skin]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.skin === document.documentElement.dataset.skin)));
  syncSkinButtons();
  document.addEventListener('skinchange', () => {
    syncSkinButtons();
    const sp = kugoSprite();
    if (sp) setAnim(sp, (sp.dataset.anim as Anim) || 'walk');
  });

  load();
  setInterval(tick, 1000);
  setInterval(() => !document.hidden && load(), DEMO ? 600000 : 60000);
  document.addEventListener('visibilitychange', () => !document.hidden && load());
  setTimeout(randomFidget, 15000);
  void API;
}

boot();
