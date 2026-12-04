// Duck Sweeper: Minesweeper, but the mines are sleeping ducks and the flags are bread.
// Left click: open. Right click / long press: put bread. Click a number with enough bread around it: open the rest.

const LEVELS = {
  Beginner: { w: 9, h: 9, n: 10 },
  Intermediate: { w: 16, h: 16, n: 40 },
} as const;
type Level = keyof typeof LEVELS;

let win: HTMLElement | null = null;

export function openSweeper() {
  if (win) {
    win.hidden = false;
    return;
  }
  win = document.createElement('div');
  win.className = 'dialog sweeper';
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', 'Duck Sweeper');
  win.innerHTML = `<div class="titlebar"><span class="t">ducksweeper.exe</span><button class="x" type="button" aria-label="Close">×</button></div>
    <div class="sw-menu"><button type="button" data-l="Beginner">Beginner</button><button type="button" data-l="Intermediate">Intermediate</button></div>
    <div class="sw-frame">
      <div class="sw-top"><span class="sw-lcd" id="sw-left">010</span><button class="sw-face" type="button" aria-label="New game"><img src="/sprites/kugo/icon.png" alt="" width="26" height="26" /></button><span class="sw-lcd" id="sw-time">000</span></div>
      <div class="sw-grid" role="grid"></div>
    </div>`;
  document.body.append(win);
  const w = win;
  w.querySelector('.x')!.addEventListener('click', () => (w.hidden = true));
  const grid = w.querySelector<HTMLElement>('.sw-grid')!;
  const face = w.querySelector<HTMLButtonElement>('.sw-face')!;
  const left = w.querySelector<HTMLElement>('#sw-left')!;
  const time = w.querySelector<HTMLElement>('#sw-time')!;

  let level: Level = 'Beginner';
  let W = 9, H = 9, N = 10;
  let duck: boolean[] = [], open: boolean[] = [], bread: boolean[] = [];
  let started = false, over = false, t0 = 0, timer = 0;
  const lcd = (n: number) => String(Math.max(-99, Math.min(999, n))).padStart(3, '0');
  const around = (i: number) => {
    const x = i % W, y = (i / W) | 0, out: number[] = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < W && ny < H) out.push(ny * W + nx);
    }
    return out;
  };
  const count = (i: number) => around(i).filter((j) => duck[j]).length;

  function reset(l: Level = level) {
    level = l;
    ({ w: W, h: H, n: N } = LEVELS[l]);
    duck = Array(W * H).fill(false);
    open = Array(W * H).fill(false);
    bread = Array(W * H).fill(false);
    started = over = false;
    clearInterval(timer);
    time.textContent = '000';
    left.textContent = lcd(N);
    face.classList.remove('dead', 'won');
    grid.style.gridTemplateColumns = `repeat(${W}, 22px)`;
    grid.innerHTML = Array.from({ length: W * H }, (_, i) => `<button type="button" class="sw-c" data-i="${i}" aria-label="cell"></button>`).join('');
    w.querySelectorAll<HTMLButtonElement>('.sw-menu button').forEach((b) => b.classList.toggle('on', b.dataset.l === l));
  }

  /** Ducks are placed after the first click, never on it or next to it. */
  function place(first: number) {
    const safe = new Set([first, ...around(first)]);
    let k = 0;
    while (k < N) {
      const i = (Math.random() * W * H) | 0;
      if (duck[i] || safe.has(i)) continue;
      duck[i] = true;
      k++;
    }
    started = true;
    t0 = Date.now();
    timer = window.setInterval(() => (time.textContent = lcd(Math.floor((Date.now() - t0) / 1000))), 500);
  }

  const cell = (i: number) => grid.children[i] as HTMLButtonElement;
  function paint(i: number) {
    const c = cell(i);
    c.className = 'sw-c';
    c.textContent = '';
    if (open[i]) {
      c.classList.add('open');
      if (duck[i]) c.classList.add('duck');
      else {
        const n = count(i);
        if (n) (c.textContent = String(n)), c.classList.add(`n${n}`);
      }
    } else if (bread[i]) c.classList.add('bread');
  }

  function reveal(i: number) {
    const stack = [i];
    while (stack.length) {
      const j = stack.pop()!;
      if (open[j] || bread[j]) continue;
      open[j] = true;
      paint(j);
      if (!duck[j] && count(j) === 0) stack.push(...around(j).filter((k) => !open[k]));
    }
  }

  function end(won: boolean, hit?: number) {
    over = true;
    clearInterval(timer);
    face.classList.add(won ? 'won' : 'dead');
    duck.forEach((d, i) => {
      if (d && !won) (open[i] = true), paint(i);
      if (d && won) (bread[i] = true), paint(i);
      if (!d && bread[i] && !won) cell(i).classList.add('wrong');
    });
    if (hit != null) cell(hit).classList.add('boom');
    if (won) left.textContent = '000';
  }

  function check() {
    if (open.every((o, i) => o || duck[i])) end(true);
  }

  function click(i: number) {
    if (over || bread[i]) return;
    if (!started) place(i);
    if (open[i]) {
      // chord: as much bread around as the number says → open the rest
      const n = count(i);
      if (n && around(i).filter((j) => bread[j]).length === n) for (const j of around(i)) if (!bread[j] && !open[j]) {
        if (duck[j]) return end(false, j);
        reveal(j);
      }
    } else if (duck[i]) return end(false, i);
    else reveal(i);
    check();
  }

  function toggleBread(i: number) {
    if (over || open[i]) return;
    bread[i] = !bread[i];
    paint(i);
    left.textContent = lcd(N - bread.filter(Boolean).length);
  }

  grid.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.sw-c');
    if (b && !longPressed) click(Number(b.dataset.i));
    longPressed = false;
  });
  grid.addEventListener('contextmenu', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.sw-c');
    if (!b) return;
    e.preventDefault();
    toggleBread(Number(b.dataset.i));
  });
  // long press on touch screens = bread
  let press = 0, longPressed = false;
  grid.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const b = (e.target as HTMLElement).closest<HTMLElement>('.sw-c');
    if (!b) return;
    press = window.setTimeout(() => {
      longPressed = true;
      toggleBread(Number(b.dataset.i));
    }, 420);
  });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) grid.addEventListener(ev, () => clearTimeout(press));
  face.addEventListener('click', () => reset());
  w.querySelectorAll<HTMLButtonElement>('.sw-menu button').forEach((b) => b.addEventListener('click', () => reset(b.dataset.l as Level)));
  reset();
}
