// Duckling Line: Kugo collects bread, and every piece adds a duckling to the line behind him.
// Arrow keys / WASD, swipes, or the pad. Bumping into the pond's edge or a duckling ends the walk.

const N = 15, CELL = 20, SIZE = N * CELL;
type P = { x: number; y: number };

let win: HTMLElement | null = null;
let stop: (() => void) | null = null;

const img = (src: string) => {
  const i = new Image();
  i.src = src;
  return i;
};

export function openDucklings() {
  if (win) {
    win.hidden = false;
    return;
  }
  win = document.createElement('div');
  win.className = 'dialog ducklings';
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', 'Duckling Line');
  win.innerHTML = `<div class="titlebar"><span class="t">duckling_line.exe</span><button class="x" type="button" aria-label="Close">×</button></div>
    <div class="dl-top"><span>Bread <b id="dl-score">0</b></span><span>Best <b id="dl-best">0</b></span></div>
    <div class="dl-frame"><canvas width="${SIZE * 2}" height="${SIZE * 2}" style="width:${SIZE}px;height:${SIZE}px"></canvas><button class="btn duck dl-go" type="button">Start</button></div>
    <div class="dl-pad"><button type="button" data-d="0,-1" aria-label="Up">▲</button><button type="button" data-d="-1,0" aria-label="Left">◀</button><button type="button" data-d="1,0" aria-label="Right">▶</button><button type="button" data-d="0,1" aria-label="Down">▼</button></div>`;
  document.body.append(win);
  const w = win;
  const cv = w.querySelector('canvas')!;
  const g = cv.getContext('2d')!;
  g.scale(2, 2);
  const go = w.querySelector<HTMLButtonElement>('.dl-go')!;
  const scoreEl = w.querySelector<HTMLElement>('#dl-score')!;
  const bestEl = w.querySelector<HTMLElement>('#dl-best')!;
  const kugo = img('/sprites/kugo/icon.png');
  const bread = img('/img/ui/bread.webp');
  let best = 0;
  try {
    best = Number(localStorage.getItem('kugo-ducklings-best')) || 0;
  } catch {
    /* private mode */
  }
  bestEl.textContent = String(best);

  let line: P[] = [], dir: P = { x: 1, y: 0 }, queue: P[] = [], food: P = { x: 10, y: 7 }, score = 0;
  let running = false, timer = 0, step = 160, flash = 0;

  const free = () => {
    for (;;) {
      const p = { x: (Math.random() * N) | 0, y: (Math.random() * N) | 0 };
      if (!line.some((q) => q.x === p.x && q.y === p.y)) return p;
    }
  };

  function draw() {
    // pond water with a little grid of ripples
    g.fillStyle = '#bfe6f2';
    g.fillRect(0, 0, SIZE, SIZE);
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 1;
    for (let y = 0; y < N; y++)
      for (let x = (y % 2) * 2; x < N; x += 4) {
        g.beginPath();
        g.arc(x * CELL + 10, y * CELL + 12, 4, Math.PI * 1.1, Math.PI * 1.9);
        g.stroke();
      }
    if (bread.complete) g.drawImage(bread, food.x * CELL + 1, food.y * CELL + 1, CELL - 2, CELL - 2);
    // ducklings, smallest at the back
    for (let i = line.length - 1; i >= 1; i--) {
      const p = line[i], r = 6.5 - Math.min(2.5, i * 0.08);
      g.fillStyle = '#f6d35b';
      g.strokeStyle = '#c98d1c';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(p.x * CELL + 10, p.y * CELL + 10, r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#f29a2e';
      g.fillRect(p.x * CELL + 10 + dir.x * r - 1.5, p.y * CELL + 10 + dir.y * r - 1.5, 3, 3);
    }
    const h = line[0];
    if (h && kugo.complete) {
      g.save();
      g.translate(h.x * CELL + 10, h.y * CELL + 10);
      if (dir.x < 0) g.scale(-1, 1);
      g.drawImage(kugo, -13, -14, 26, 26);
      g.restore();
    }
    if (flash > 0) {
      g.fillStyle = `rgba(255,80,60,${flash})`;
      g.fillRect(0, 0, SIZE, SIZE);
    }
  }

  function tickGame() {
    const next = queue.shift();
    if (next && !(next.x === -dir.x && next.y === -dir.y)) dir = next;
    const h = { x: line[0].x + dir.x, y: line[0].y + dir.y };
    if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || line.slice(0, -1).some((p) => p.x === h.x && p.y === h.y)) return over();
    line.unshift(h);
    if (h.x === food.x && h.y === food.y) {
      score++;
      scoreEl.textContent = String(score);
      food = free();
      step = Math.max(70, step - 4);
    } else line.pop();
    draw();
    timer = window.setTimeout(tickGame, step);
  }

  function over() {
    running = false;
    flash = 0.35;
    draw();
    flash = 0;
    if (score > best) {
      best = score;
      bestEl.textContent = String(best);
      try {
        localStorage.setItem('kugo-ducklings-best', String(best));
      } catch {
        /* private mode */
      }
    }
    go.textContent = score > 0 && score === best ? `New best: ${score}! Again?` : `${score} bread. Again?`;
    go.hidden = false;
  }

  function start() {
    clearTimeout(timer);
    line = [{ x: 4, y: 7 }, { x: 3, y: 7 }, { x: 2, y: 7 }];
    dir = { x: 1, y: 0 };
    queue = [];
    score = 0;
    step = 160;
    scoreEl.textContent = '0';
    food = free();
    running = true;
    go.hidden = true;
    draw();
    timer = window.setTimeout(tickGame, step);
  }

  const turn = (d: P) => {
    if (!running) return;
    const last = queue[queue.length - 1] ?? dir;
    if ((d.x === last.x && d.y === last.y) || (d.x === -last.x && d.y === -last.y)) return;
    if (queue.length < 3) queue.push(d);
  };
  const KEYS: Record<string, P> = { ArrowUp: { x: 0, y: -1 }, w: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, s: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, a: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, d: { x: 1, y: 0 } };
  const onKey = (e: KeyboardEvent) => {
    if (w.hidden) return;
    const d = KEYS[e.key];
    if (d && running) {
      e.preventDefault();
      turn(d);
    } else if ((e.key === ' ' || e.key === 'Enter') && !running && document.activeElement?.closest('.ducklings')) {
      e.preventDefault();
      start();
    }
  };
  document.addEventListener('keydown', onKey);
  let sx = 0, sy = 0;
  cv.addEventListener('pointerdown', (e) => ((sx = e.clientX), (sy = e.clientY)));
  cv.addEventListener('pointerup', (e) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    turn(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) });
  });
  cv.style.touchAction = 'none';
  w.querySelectorAll<HTMLButtonElement>('.dl-pad button').forEach((b) =>
    b.addEventListener('click', () => {
      const [x, y] = b.dataset.d!.split(',').map(Number);
      turn({ x, y });
    }),
  );
  go.addEventListener('click', start);
  stop = () => {
    clearTimeout(timer);
    if (running) over();
  };
  w.querySelector('.x')!.addEventListener('click', () => {
    stop?.();
    w.hidden = true;
  });
  line = [{ x: 4, y: 7 }, { x: 3, y: 7 }, { x: 2, y: 7 }];
  bread.onload = kugo.onload = () => !running && draw();
  draw();
}
