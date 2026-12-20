// Pond Grand Prix: a tiny top-down racer. Kugo against three ducklings, 3 laps around a crayon track.
// A new track every day (the same for everyone), or a random one. Best times stay in the browser.
// Keys: ↑/W gas, ↓/S brake, ←→/AD steer. Phones: hold the left / right half of the track to steer (gas is automatic).

const TW = 520, TH = 380, LAPS = 3, ROAD = 44;
type V = { x: number; y: number };
interface Car { name: string; col: string; head: string; x: number; y: number; a: number; v: number; lap: number; next: number; prev: number; done: number | null; ai: boolean; skill: number; wob: number; boost: number }

let win: HTMLElement | null = null;

/** Small seeded random numbers, so a day's track is the same for everyone. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** A closed loop: points around the middle at wobbly distances, smoothed into a curve. */
function makeTrack(seed: number) {
  const r = rng(seed);
  const n = 9 + Math.floor(r() * 4);
  const ctrl: V[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
    const k = 0.55 + r() * 0.45;
    ctrl.push({ x: TW / 2 + Math.cos(a) * (TW / 2 - 50) * k, y: TH / 2 + Math.sin(a) * (TH / 2 - 46) * k });
  }
  // Catmull–Rom through the points
  const pts: V[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let t = 0; t < 1; t += 1 / 24) {
      const t2 = t * t, t3 = t2 * t;
      pts.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  // trees and rocks off the road
  const deco: { x: number; y: number; k: number; s: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const p = { x: 14 + r() * (TW - 28), y: 14 + r() * (TH - 28) };
    if (nearest(pts, p).d > ROAD * 0.9) deco.push({ ...p, k: Math.floor(r() * 3), s: 0.7 + r() * 0.6 });
  }
  const bread = [0.2, 0.45, 0.7, 0.9].map((f) => Math.floor(f * pts.length));
  return { pts, deco, bread };
}

function nearest(pts: V[], p: V, from = -1, span = 0) {
  let best = Infinity, bi = 0;
  const n = pts.length;
  const lo = from < 0 ? 0 : from - span, hi = from < 0 ? n : from + span;
  for (let j = lo; j < hi; j++) {
    const i = ((j % n) + n) % n;
    const d = (pts[i].x - p.x) ** 2 + (pts[i].y - p.y) ** 2;
    if (d < best) (best = d), (bi = i);
  }
  return { i: bi, d: Math.sqrt(best) };
}

const fmt = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms / 1000) % 60)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;
const dayNumber = () => Math.floor(Date.now() / 86400e3);

export function openRacer() {
  if (win) {
    win.hidden = false;
    return;
  }
  win = document.createElement('div');
  win.className = 'dialog racer';
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', 'Pond Grand Prix');
  win.innerHTML = `<div class="titlebar"><span class="t">pond_grand_prix.exe</span><button class="x" type="button" aria-label="Close">×</button></div>
    <div class="rc-menu"><button type="button" data-t="day" class="on">Track of the day</button><button type="button" data-t="random">Random track</button></div>
    <div class="rc-top"><span>Lap <b id="rc-lap">-</b></span><span>Pos <b id="rc-pos">-</b></span><span>Time <b id="rc-time">0:00.00</b></span><span>Best <b id="rc-best">-</b></span></div>
    <div class="rc-frame"><canvas width="${TW * 2}" height="${TH * 2}"></canvas><button class="btn duck rc-go" type="button">Race!</button></div>`;
  document.body.append(win);
  const w = win;
  const cv = w.querySelector('canvas')!;
  const g = cv.getContext('2d')!;
  g.scale(2, 2);
  const go = w.querySelector<HTMLButtonElement>('.rc-go')!;
  const $ = (id: string) => w.querySelector<HTMLElement>(`#${id}`)!;

  let mode: 'day' | 'random' = 'day';
  let seed = dayNumber();
  let track = makeTrack(seed);
  let bg: HTMLCanvasElement | null = null;
  let cars: Car[] = [];
  let state: 'idle' | 'count' | 'race' | 'done' = 'idle';
  let t0 = 0, countFrom = 0, raf = 0, last = 0;
  const keys = new Set<string>();
  let touch: -1 | 0 | 1 = 0, touching = false;
  const bestKey = () => `kugo-race-${mode === 'day' ? `day-${seed}` : 'random'}`;
  const getBest = () => {
    try {
      return Number(localStorage.getItem(bestKey())) || 0;
    } catch {
      return 0;
    }
  };
  const showBest = () => ($('rc-best').textContent = getBest() ? fmt(getBest()) : '-');

  /** The fixed part of the picture (grass, road, kerbs, trees), drawn once per track. */
  function drawBg() {
    bg = document.createElement('canvas');
    bg.width = TW * 2;
    bg.height = TH * 2;
    const b = bg.getContext('2d')!;
    b.scale(2, 2);
    b.fillStyle = '#8fcf6a';
    b.fillRect(0, 0, TW, TH);
    const r = rng(seed + 7);
    for (let i = 0; i < 900; i++) {
      b.strokeStyle = `rgba(${r() < 0.5 ? '60,130,50' : '200,240,160'},.35)`;
      b.lineWidth = 1;
      const x = r() * TW, y = r() * TH;
      b.beginPath();
      b.moveTo(x, y);
      b.lineTo(x + 2 + r() * 3, y - 2 - r() * 3);
      b.stroke();
    }
    const path = () => {
      b.beginPath();
      track.pts.forEach((p, i) => (i ? b.lineTo(p.x, p.y) : b.moveTo(p.x, p.y)));
      b.closePath();
    };
    b.lineJoin = b.lineCap = 'round';
    // kerbs (red/white), road, edge lines
    path();
    b.strokeStyle = '#fff';
    b.lineWidth = ROAD + 8;
    b.stroke();
    b.setLineDash([10, 10]);
    b.strokeStyle = '#e0453a';
    b.stroke();
    b.setLineDash([]);
    path();
    b.strokeStyle = '#8d8a85';
    b.lineWidth = ROAD;
    b.stroke();
    for (let i = 0; i < 500; i++) {
      const p = track.pts[Math.floor(r() * track.pts.length)];
      b.fillStyle = `rgba(${r() < 0.5 ? '70,70,70' : '180,180,180'},.35)`;
      b.fillRect(p.x + (r() - 0.5) * ROAD * 0.9, p.y + (r() - 0.5) * ROAD * 0.9, 1.5, 1.5);
    }
    path();
    b.setLineDash([8, 12]);
    b.strokeStyle = 'rgba(255,255,255,.7)';
    b.lineWidth = 2;
    b.stroke();
    b.setLineDash([]);
    // start / finish line, chequered
    const p0 = track.pts[0], p1 = track.pts[1];
    const a = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    b.save();
    b.translate(p0.x, p0.y);
    b.rotate(a);
    for (let i = -ROAD / 2; i < ROAD / 2; i += 5.5)
      for (let j = 0; j < 2; j++) {
        b.fillStyle = (Math.round(i / 5.5) + j) % 2 ? '#fff' : '#222';
        b.fillRect(j * 5.5 - 5.5, i, 5.5, 5.5);
      }
    b.restore();
    // trees, bushes, rocks
    for (const d of track.deco) {
      b.save();
      b.translate(d.x, d.y);
      b.scale(d.s, d.s);
      b.lineWidth = 1.6;
      b.strokeStyle = '#2b1d14';
      if (d.k === 0) {
        b.fillStyle = 'rgba(0,0,0,.15)';
        b.beginPath();
        b.ellipse(3, 4, 12, 8, 0, 0, Math.PI * 2);
        b.fill();
        b.fillStyle = '#3f8f4a';
        b.beginPath();
        b.arc(0, 0, 11, 0, Math.PI * 2);
        b.fill();
        b.stroke();
        b.fillStyle = '#5fb05a';
        b.beginPath();
        b.arc(-3, -3, 5, 0, Math.PI * 2);
        b.fill();
      } else if (d.k === 1) {
        b.fillStyle = '#b2b0a8';
        b.beginPath();
        b.ellipse(0, 0, 8, 6, 0.4, 0, Math.PI * 2);
        b.fill();
        b.stroke();
      } else {
        b.fillStyle = '#f4a7c0';
        for (let k = 0; k < 5; k++) {
          b.beginPath();
          b.arc(Math.cos(k * 1.26) * 4, Math.sin(k * 1.26) * 4, 2.4, 0, Math.PI * 2);
          b.fill();
        }
        b.fillStyle = '#f6d35b';
        b.beginPath();
        b.arc(0, 0, 2, 0, Math.PI * 2);
        b.fill();
      }
      b.restore();
    }
  }

  function grid() {
    const p0 = track.pts[0], p1 = track.pts[1];
    const a = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const back = (k: number, side: number) => ({ x: p0.x - Math.cos(a) * (14 + k * 22) - Math.sin(a) * side * 10, y: p0.y - Math.sin(a) * (14 + k * 22) + Math.cos(a) * side * 10 });
    const mk = (name: string, col: string, head: string, k: number, side: number, ai: boolean, skill: number): Car => ({ name, col, head, ...back(k, side), a, v: 0, lap: -1, next: track.pts.length - 2, prev: track.pts.length - 2, done: null, ai, skill, wob: Math.random() * 6, boost: 0 });
    const r = rng(seed + (mode === 'random' ? 0 : 3));
    cars = [
      mk('Pip', '#fff7e6', '#fff7e6', 0, -1, true, 0.9 + r() * 0.06),
      mk('Mochi', '#c9a27a', '#8a5a30', 0, 1, true, 0.86 + r() * 0.06),
      mk('Kugo', '#f6d35b', '#f6d35b', 1, -1, false, 1),
      mk('Nube', '#b9c3cf', '#9aa3b0', 1, 1, true, 0.82 + r() * 0.06),
    ];
  }

  function drawCar(c: Car) {
    g.save();
    g.translate(c.x, c.y);
    g.rotate(c.a);
    g.fillStyle = 'rgba(0,0,0,.2)';
    g.beginPath();
    g.ellipse(2, 3, 11, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = '#2b1d14';
    // a little round kart
    g.fillStyle = '#e0453a';
    g.beginPath();
    g.roundRect(-11, -8, 20, 16, 5);
    g.fill();
    g.stroke();
    g.fillStyle = '#2b2b2b';
    for (const [x, y] of [[-8, -9], [4, -9], [-8, 7], [4, 7]]) g.fillRect(x, y, 5, 2.5);
    // the duck in it
    g.fillStyle = c.col;
    g.beginPath();
    g.ellipse(-3, 0, 6.5, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = c.head;
    g.beginPath();
    g.arc(4, 0, 4.6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#f29a2e';
    g.beginPath();
    g.moveTo(8, -2);
    g.lineTo(12, 0);
    g.lineTo(8, 2);
    g.fill();
    if (c.boost > 0) {
      g.fillStyle = 'rgba(255,200,60,.8)';
      g.beginPath();
      g.moveTo(-12, -4);
      g.lineTo(-20 - Math.random() * 6, 0);
      g.lineTo(-12, 4);
      g.fill();
    }
    g.restore();
    if (!c.ai) {
      g.fillStyle = '#2b1d14';
      g.font = '700 9px "Pixelify Sans", sans-serif';
      g.textAlign = 'center';
      g.fillText('YOU', c.x, c.y - 14);
    }
  }

  function progress(c: Car) {
    const n = track.pts.length;
    return c.done != null ? 1e9 - c.done : c.lap * n + (c.prev > n - 20 && c.lap < 0 ? c.prev - n : c.prev);
  }

  function step(dt: number) {
    const n = track.pts.length;
    const now = performance.now();
    for (const c of cars) {
      if (c.done != null && !c.ai) continue;
      let gas = 0, steer = 0;
      const near = nearest(track.pts, c, c.next, 30);
      const off = near.d > ROAD / 2 + 3;
      if (c.ai || c.done != null) {
        // look ahead on the line, a little wobbly
        const look = track.pts[(near.i + 9) % n];
        const want = Math.atan2(look.y + Math.sin(now / 900 + c.wob) * 3 - c.y, look.x + Math.cos(now / 700 + c.wob) * 3 - c.x);
        let da = want - c.a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        steer = Math.max(-1, Math.min(1, da * 3));
        gas = Math.abs(da) > 0.6 ? 0.55 : 1;
        gas *= c.skill;
      } else {
        gas = keys.has('up') || touching ? 1 : 0;
        if (keys.has('down')) gas = -0.6;
        steer = (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0) + touch;
      }
      const top = (off ? 70 : 150) * (c.boost > 0 ? 1.45 : 1);
      c.v += (gas >= 0 ? gas * 190 : gas * 260) * dt;
      c.v -= c.v * (off ? 2.6 : 0.9) * dt;
      c.v = Math.max(-40, Math.min(top, c.v));
      c.a += steer * dt * 3.2 * Math.min(1, Math.abs(c.v) / 60) * Math.sign(c.v || 1);
      c.x += Math.cos(c.a) * c.v * dt;
      c.y += Math.sin(c.a) * c.v * dt;
      c.x = Math.max(6, Math.min(TW - 6, c.x));
      c.y = Math.max(6, Math.min(TH - 6, c.y));
      c.boost = Math.max(0, c.boost - dt);
      // bread on the road: a burst of speed
      for (const bi of track.bread) {
        const p = track.pts[bi];
        if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < 120) c.boost = 1.2;
      }
      // laps: his place on the line is only searched near where he was, so cutting across doesn't count
      if (c.prev > n - 20 && near.i < 20) {
        c.lap++;
        if (c.lap >= LAPS && c.done == null) c.done = now - t0;
      } else if (c.prev < 20 && near.i > n - 20) c.lap--; // backwards over the line
      c.prev = c.next = near.i;
    }
    // bumping into each other
    for (let i = 0; i < cars.length; i++)
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i], b = cars[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0 && d < 16) {
          const push = (16 - d) / 2;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
          a.v *= 0.97;
          b.v *= 0.97;
        }
      }
  }

  function hud() {
    const me = cars.find((c) => !c.ai)!;
    const order = [...cars].sort((x, y) => progress(y) - progress(x));
    $('rc-pos').textContent = `${order.indexOf(me) + 1}/4`;
    $('rc-lap').textContent = `${Math.max(1, Math.min(LAPS, me.lap + 1))}/${LAPS}`;
    $('rc-time').textContent = fmt(me.done ?? performance.now() - t0);
    return order;
  }

  function frame(t: number) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (state === 'race') step(dt);
    g.drawImage(bg!, 0, 0, TW, TH);
    for (const bi of track.bread) {
      const p = track.pts[bi];
      g.fillStyle = '#e8b35c';
      g.strokeStyle = '#8a5a30';
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(p.x, p.y, 7, 4.5, 0.5, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    for (const c of cars) drawCar(c);
    if (state === 'count') {
      const left = 3 - Math.floor((t - countFrom) / 800);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(0, 0, TW, TH);
      g.fillStyle = '#fff';
      g.strokeStyle = '#2b1d14';
      g.lineWidth = 5;
      g.font = '700 72px "Pixelify Sans", sans-serif';
      g.textAlign = 'center';
      const txt = left > 0 ? String(left) : 'QUACK!';
      g.strokeText(txt, TW / 2, TH / 2 + 24);
      g.fillText(txt, TW / 2, TH / 2 + 24);
      if (left <= 0) {
        state = 'race';
        t0 = t;
      }
    }
    if (state === 'race') {
      const order = hud();
      const me = cars.find((c) => !c.ai)!;
      if (me.done != null) finish(order.indexOf(me) + 1, me.done);
    }
    if (!w.hidden) raf = requestAnimationFrame(frame);
  }

  function finish(pos: number, ms: number) {
    state = 'done';
    const best = getBest();
    const record = !best || ms < best;
    if (record)
      try {
        localStorage.setItem(bestKey(), String(Math.round(ms)));
      } catch {
        /* private mode */
      }
    showBest();
    const place = ['1st! Golden bread!', '2nd! So close!', '3rd! On the podium!', '4th… next time!'][pos - 1];
    go.textContent = `${place} ${fmt(ms)}${record ? ' · new best!' : ''} · Again?`;
    go.hidden = false;
  }

  function start() {
    grid();
    state = 'count';
    countFrom = performance.now();
    go.hidden = true;
    $('rc-time').textContent = '0:00.00';
  }

  function load(m: 'day' | 'random') {
    mode = m;
    seed = m === 'day' ? dayNumber() : Math.floor(Math.random() * 1e9);
    track = makeTrack(seed);
    drawBg();
    grid();
    state = 'idle';
    go.textContent = 'Race!';
    go.hidden = false;
    showBest();
    w.querySelectorAll<HTMLButtonElement>('.rc-menu button').forEach((b) => b.classList.toggle('on', b.dataset.t === m));
  }

  const KEY: Record<string, string> = { ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down', ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right' };
  document.addEventListener('keydown', (e) => {
    if (w.hidden || !KEY[e.key]) return;
    if (state === 'race' || state === 'count') e.preventDefault();
    keys.add(KEY[e.key]);
  });
  document.addEventListener('keyup', (e) => KEY[e.key] && keys.delete(KEY[e.key]));
  // touch: hold left/right half to steer; holding anywhere also means gas
  const setTouch = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    touch = e.clientX < r.left + r.width / 2 ? -1 : 1;
  };
  cv.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    touching = true;
    setTouch(e);
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', (e) => touching && setTouch(e));
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => ((touching = false), (touch = 0)));
  cv.style.touchAction = 'none';
  go.addEventListener('click', start);
  w.querySelectorAll<HTMLButtonElement>('.rc-menu button').forEach((b) => b.addEventListener('click', () => load(b.dataset.t as 'day' | 'random')));
  w.querySelector('.x')!.addEventListener('click', () => {
    w.hidden = true;
    cancelAnimationFrame(raf);
    if (state !== 'idle') load(mode);
  });
  const open = () => {
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  };
  load('day');
  open();
  new MutationObserver(() => !w.hidden && open()).observe(w, { attributes: true, attributeFilter: ['hidden'] });
}
