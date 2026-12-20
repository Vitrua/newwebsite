// Pond Soccer: one-on-one, big heads, tiny legs. Kugo (left) against Gus the goose (right), 60 seconds.
// Keys: ←/→ or A/D move, ↑/W jump, Space or S kick. Phones: the buttons under the pitch.

const W = 520, H = 300, GROUND = 262, GOAL_W = 42, BAR = 150;
const MATCH = 60;
type Body = { x: number; y: number; vx: number; vy: number };
interface Player extends Body { r: number; kick: number; face: 1 | -1; ai: boolean }

let win: HTMLElement | null = null;

export function openSoccer() {
  if (win) {
    win.hidden = false;
    return;
  }
  win = document.createElement('div');
  win.className = 'dialog soccer';
  win.setAttribute('role', 'dialog');
  win.setAttribute('aria-label', 'Pond Soccer');
  win.innerHTML = `<div class="titlebar"><span class="t">pond_soccer.exe</span><button class="x" type="button" aria-label="Close">×</button></div>
    <div class="sc-top"><span>KUGO <b id="sc-a">0</b></span><span class="sc-clock" id="sc-clock">${MATCH}</span><span><b id="sc-b">0</b> GUS</span></div>
    <div class="sc-frame"><canvas width="${W * 2}" height="${H * 2}"></canvas><button class="btn duck sc-go" type="button">Kick off!</button></div>
    <div class="sc-pad"><button type="button" data-k="left" aria-label="Left">◀</button><button type="button" data-k="right" aria-label="Right">▶</button><span></span><button type="button" data-k="jump">Jump</button><button type="button" data-k="kick">Kick</button></div>`;
  document.body.append(win);
  const w = win;
  const cv = w.querySelector('canvas')!;
  const g = cv.getContext('2d')!;
  g.scale(2, 2);
  const go = w.querySelector<HTMLButtonElement>('.sc-go')!;
  const $ = (id: string) => w.querySelector<HTMLElement>(`#${id}`)!;

  const keys = new Set<string>();
  const me: Player = { x: 130, y: GROUND, vx: 0, vy: 0, r: 25, kick: 0, face: 1, ai: false };
  const gus: Player = { x: 390, y: GROUND, vx: 0, vy: 0, r: 25, kick: 0, face: -1, ai: true };
  const ball: Body = { x: W / 2, y: 120, vx: 0, vy: 0 };
  const BR = 11;
  let score = [0, 0];
  let state: 'idle' | 'play' | 'goal' | 'over' = 'idle';
  let clock = MATCH, pause = 0, raf = 0, last = 0, spin = 0, msg = '', stuck = 0;
  const ai = { t: 0, lag: 0, react: 0.1, mode: 'rush' as 'rush' | 'defend' | 'runup', slack: 10, target: 390, jump: false };

  function kickoff(toward: 1 | -1 = Math.random() < 0.5 ? 1 : -1) {
    Object.assign(me, { x: 130, y: GROUND, vx: 0, vy: 0, kick: 0 });
    Object.assign(gus, { x: 390, y: GROUND, vx: 0, vy: 0, kick: 0 });
    Object.assign(ball, { x: W / 2, y: 110, vx: toward * 40, vy: -60 });
  }

  // ───────── drawing ─────────
  function pitch() {
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, '#9fd8f0');
    sky.addColorStop(1, '#e6f6fb');
    g.fillStyle = sky;
    g.fillRect(0, 0, W, GROUND);
    // the crowd: little ducks along the stand
    g.fillStyle = '#c9b48a';
    g.fillRect(0, 70, W, 26);
    for (let x = 10; x < W; x += 16) {
      const bob = Math.sin(performance.now() / 200 + x) * (state === 'goal' ? 4 : 1);
      g.fillStyle = ['#f6d35b', '#fff7e6', '#c9a27a', '#b9c3cf'][(x / 16) % 4 | 0];
      g.beginPath();
      g.arc(x, 78 + bob, 5, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#6fbf5a';
    g.fillRect(0, GROUND, W, H - GROUND);
    for (let x = 0; x < W; x += 40) {
      g.fillStyle = (x / 40) % 2 ? '#64b552' : '#79c864';
      g.fillRect(x, GROUND, 40, H - GROUND);
    }
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(W / 2, GROUND);
    g.lineTo(W / 2, H);
    g.stroke();
    // goals with nets
    for (const side of [0, 1]) {
      const x0 = side ? W - GOAL_W : 0;
      g.strokeStyle = 'rgba(255,255,255,.75)';
      g.lineWidth = 1;
      for (let x = x0; x <= x0 + GOAL_W; x += 7) g.beginPath(), g.moveTo(x, BAR), g.lineTo(x, GROUND), g.stroke();
      for (let y = BAR; y <= GROUND; y += 7) g.beginPath(), g.moveTo(x0, y), g.lineTo(x0 + GOAL_W, y), g.stroke();
      g.strokeStyle = '#f4f1ea';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(side ? W : 0, BAR);
      g.lineTo(side ? W - GOAL_W : GOAL_W, BAR);
      g.lineTo(side ? W - GOAL_W : GOAL_W, GROUND);
      g.stroke();
    }
  }

  /** A big-headed duck footballer, drawn facing right (mirrored for Gus). */
  function drawPlayer(p: Player) {
    const f = p.face;
    const t = performance.now() / 1000;
    const moving = Math.abs(p.vx) > 1 && p.y >= GROUND;
    const step = moving ? Math.sin(t * 18) : 0;
    const swing = p.kick > 0 ? Math.sin((1 - p.kick / 0.22) * Math.PI) : 0;
    const airborne = p.y < GROUND;
    const ink = '#3a2a1e';
    const kit = p.ai ? { shirt: '#3b6fb6', dark: '#2a5191', shorts: '#f4f1ea', num: '9' } : { shirt: '#e0453a', dark: '#b8322a', shorts: '#2b2b2b', num: '1' };
    const look = p.ai
      ? { head: '#d9dcdf', shade: '#b9bec4', bill: '#f29a2e', billDark: '#c96f14', blush: '#f4a7a0' }
      : { head: '#fffaf0', shade: '#f1e2c4', bill: '#f6c33b', billDark: '#d99a1c', blush: '#f7a8b0' };
    g.save();
    g.translate(p.x, p.y);
    g.scale(f, 1);
    g.lineJoin = g.lineCap = 'round';
    g.strokeStyle = ink;

    // shadow on the grass
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.beginPath();
    g.ellipse(0, GROUND - p.y + 1, 22 * (1 - Math.min(0.5, (GROUND - p.y) / 200)), 4, 0, 0, Math.PI * 2);
    g.fill();

    // legs with webbed feet; the front one kicks
    const leg = (hipX: number, footX: number, footY: number, tilt: number) => {
      g.strokeStyle = '#e08a2a';
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(hipX, -13);
      g.lineTo(footX, footY - 2);
      g.stroke();
      g.save();
      g.translate(footX, footY);
      g.rotate(tilt);
      g.fillStyle = '#f29a2e';
      g.strokeStyle = ink;
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-4, -2);
      g.lineTo(9, -3);
      g.quadraticCurveTo(11, 0, 9, 2);
      g.lineTo(-4, 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(2, -2.5);
      g.lineTo(3, 1.5);
      g.stroke();
      g.restore();
    };
    const tuck = airborne ? -6 : 0;
    leg(-4, -6 - step * 4, -1 + tuck + Math.max(0, step) * -3, 0);
    leg(4, 5 + step * 4 + swing * 15, -1 + tuck - swing * 12 + Math.max(0, -step) * -3, -swing * 0.9);

    // shorts and shirt (a round little body)
    g.lineWidth = 2;
    g.strokeStyle = ink;
    g.fillStyle = kit.shorts;
    g.beginPath();
    g.roundRect(-10, -20, 20, 9, 3);
    g.fill();
    g.stroke();
    g.fillStyle = kit.shirt;
    g.beginPath();
    g.ellipse(0, -28, 13, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = kit.dark;
    g.beginPath();
    g.ellipse(-4, -24, 7, 6, 0, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.scale(f, 1); // keep the number readable
    g.fillStyle = '#fff';
    g.font = '700 11px "Pixelify Sans", sans-serif';
    g.textAlign = 'center';
    g.fillText(kit.num, 0, -24);
    g.restore();
    // wing waving like an arm
    const flap = airborne ? -0.9 : moving ? Math.sin(t * 18 + 1.5) * 0.5 : 0.1;
    g.save();
    g.translate(-7, -31);
    g.rotate(0.5 + flap);
    g.fillStyle = look.head;
    g.beginPath();
    g.ellipse(-2, 6, 5, 9, 0.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();

    // THE BIG HEAD
    const hy = -40 - p.r * 0.85;
    g.save();
    g.translate(0, hy);
    g.rotate(swing * 0.12 - (airborne ? 0.08 : 0));
    const R = p.r;
    const grad = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.2, 0, 0, R);
    grad.addColorStop(0, look.head);
    grad.addColorStop(1, look.shade);
    g.fillStyle = grad;
    g.lineWidth = 2.4;
    if (p.ai) {
      // Gus: a goose, a little taller, with a darker back of the head
      g.beginPath();
      g.ellipse(0, 0, R * 0.95, R * 1.05, 0, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#9aa0a8';
      g.beginPath();
      g.ellipse(-R * 0.55, -R * 0.1, R * 0.38, R * 0.8, 0.15, 0, Math.PI * 2);
      g.fill();
    } else {
      // Kugo: round and fluffy, with his tuft
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = look.head;
      g.beginPath();
      g.moveTo(-6, -R + 2);
      g.quadraticCurveTo(-10, -R - 12, -1, -R - 9);
      g.quadraticCurveTo(2, -R - 16, 7, -R - 7);
      g.quadraticCurveTo(10, -R - 8, 8, -R + 3);
      g.fill();
      g.stroke();
      // headband in the team colour
      g.strokeStyle = kit.shirt;
      g.lineWidth = 5;
      g.beginPath();
      g.arc(0, 0, R - 3, Math.PI * 1.08, Math.PI * 1.72);
      g.stroke();
      g.strokeStyle = ink;
    }
    // blush
    g.fillStyle = look.blush;
    g.globalAlpha = 0.8;
    g.beginPath();
    g.ellipse(R * 0.25, R * 0.38, 6, 3.6, 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    // eye: big, shiny; Gus frowns, Kugo grins when he kicks
    const ex = R * 0.32, ey = -R * 0.12;
    g.fillStyle = '#fff';
    g.lineWidth = 1.8;
    g.beginPath();
    g.ellipse(ex, ey, 8, 9.5, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(ex + 2.5, ey + 1, 4.6, 5.6, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ex + 4, ey - 1.5, 1.8, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 3;
    g.beginPath();
    if (p.ai) {
      g.moveTo(ex - 8, ey - 15);
      g.lineTo(ex + 9, ey - 9);
    } else {
      g.moveTo(ex - 7, ey - 13 - swing * 3);
      g.quadraticCurveTo(ex + 1, ey - 17 - swing * 3, ex + 8, ey - 13 - swing * 3);
    }
    g.stroke();
    // bill: flat and round for Kugo, long with a dark tip for Gus
    g.lineWidth = 2;
    g.fillStyle = look.bill;
    g.beginPath();
    if (p.ai) {
      g.moveTo(R * 0.78, -2);
      g.quadraticCurveTo(R + 22, -2, R + 24, 6);
      g.quadraticCurveTo(R + 14, 12, R * 0.78, 10);
    } else {
      g.moveTo(R * 0.8, 0);
      g.quadraticCurveTo(R + 16, -4, R + 15, 6);
      g.quadraticCurveTo(R + 12, 14, R * 0.8, 12);
    }
    g.closePath();
    g.fill();
    g.stroke();
    g.strokeStyle = look.billDark;
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(R * 0.85, 6);
    g.lineTo(p.ai ? R + 20 : R + 12, 6);
    g.stroke();
    if (p.ai) {
      g.fillStyle = '#3a2a1e';
      g.beginPath();
      g.ellipse(R + 21, 3, 3, 2.4, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    g.restore();
  }

  function drawBall() {
    g.save();
    g.translate(ball.x, ball.y);
    g.fillStyle = 'rgba(0,0,0,.18)';
    g.beginPath();
    g.ellipse(0, GROUND - ball.y + 2, BR * (1 - Math.min(0.6, (GROUND - ball.y) / 300)), 3, 0, 0, Math.PI * 2);
    g.fill();
    g.rotate(spin);
    g.fillStyle = '#fff';
    g.strokeStyle = '#2b1d14';
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(0, 0, BR, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = '#2b1d14';
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
      g.lineTo(Math.cos(a) * 4.5, Math.sin(a) * 4.5);
    }
    g.fill();
    g.restore();
  }

  // ───────── physics ─────────
  function movePlayer(p: Player, dir: number, jump: boolean, kick: boolean, dt: number) {
    p.vx = dir * (p.ai ? 190 : 230); // Gus is a bit slower than you
    if (dir) p.face = dir > 0 ? 1 : -1;
    if (jump && p.y >= GROUND) p.vy = -560;
    if (kick && p.kick <= 0) p.kick = 0.22;
    p.vy += 1500 * dt;
    p.x += p.vx * dt;
    p.y = Math.min(GROUND, p.y + p.vy * dt);
    if (p.y >= GROUND) p.vy = 0;
    p.x = Math.max(GOAL_W - 6 + p.r * 0.3, Math.min(W - GOAL_W + 6 - p.r * 0.3, p.x));
    p.kick = Math.max(0, p.kick - dt);
  }

  /** Ball against a circle (a head, or the body): bounce off it, taking some of the player's speed. */
  function bump(cx: number, cy: number, r: number, p: Player) {
    const dx = ball.x - cx, dy = ball.y - cy, d = Math.hypot(dx, dy);
    if (d >= r + BR || d === 0) return;
    const nx = dx / d, ny = dy / d;
    ball.x = cx + nx * (r + BR);
    ball.y = cy + ny * (r + BR);
    const rel = (ball.vx - p.vx) * nx + (ball.vy - p.vy) * ny;
    if (rel < 0) {
      ball.vx -= 1.75 * rel * nx;
      ball.vy -= 1.75 * rel * ny;
    }
    ball.vx += p.vx * 0.35;
    ball.vy += Math.min(0, p.vy) * 0.3;
  }

  function step(dt: number) {
    // you
    const dir = (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0);
    movePlayer(me, dir, keys.has('jump'), keys.has('kick'), dt);
    // Gus: stays between the ball and his goal, jumps for high balls, kicks when it's in front of him
    // Gus changes his mind every now and then: rush the ball, hang back and defend, or take a run-up
    ai.t -= dt;
    if (ai.t <= 0) {
      ai.t = 0.5 + Math.random() * 1.1;
      const r = Math.random();
      ai.mode = ball.x > W * 0.7 ? (r < 0.75 ? 'defend' : 'rush') : r < 0.55 ? 'rush' : r < 0.8 ? 'runup' : 'defend';
      ai.slack = 6 + Math.random() * 18;
      ai.react = 0.12 + Math.random() * 0.25;
    }
    ai.lag -= dt;
    let target = gus.x;
    if (ai.lag <= 0) {
      ai.lag = ai.react;
      const wrongSide = ball.x > gus.x + 4; // the ball got behind him
      if (wrongSide) target = ball.x + 30;
      else if (ai.mode === 'rush') target = ball.x + 14;
      else if (ai.mode === 'runup') target = ball.x + 70;
      else target = Math.min(W - GOAL_W - 20, Math.max(ball.x + 40, W * 0.72));
      ai.target = target;
      ai.jump = (wrongSide && Math.abs(ball.x - gus.x) < 40 && ball.y > GROUND - 40) || // hop over the ball
        (Math.abs(ball.x - gus.x) < 70 && ball.y < GROUND - 60 && ball.vy > -150 && Math.random() < 0.5); // header
    }
    const gdir = Math.abs(ai.target - gus.x) > ai.slack ? Math.sign(ai.target - gus.x) : 0;
    const inFront = ball.x < gus.x && ball.x > gus.x - 40 && ball.y > GROUND - 50;
    movePlayer(gus, gdir, ai.jump, inFront && Math.random() < 0.12, dt);
    ai.jump = false;
    gus.face = gdir > 0 && ball.x > gus.x ? 1 : -1;
    // players can't walk through each other (heads can still bump in the air)
    const gap = gus.x - me.x, minGap = 46;
    if (Math.abs(gap) < minGap && Math.abs(gus.y - me.y) < 60) {
      const push = (minGap - Math.abs(gap)) / 2 * Math.sign(gap || 1);
      me.x -= push;
      gus.x += push;
    }
    // ball
    ball.vy += 900 * dt;
    ball.vx *= 1 - 0.25 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    spin += (ball.vx / BR) * dt;
    if (ball.y > GROUND - BR) {
      ball.y = GROUND - BR;
      ball.vy *= -0.68;
      ball.vx *= 0.92;
      if (Math.abs(ball.vy) < 40) ball.vy = 0;
    }
    if (ball.y < BR) (ball.y = BR), (ball.vy = Math.abs(ball.vy) * 0.6);
    // crossbars: solid on top and at the front tip
    for (const side of [0, 1]) {
      const tipX = side ? W - GOAL_W : GOAL_W;
      const inX = side ? ball.x > W - GOAL_W : ball.x < GOAL_W;
      if (inX && Math.abs(ball.y - BAR) < BR) {
        ball.y = ball.vy > 0 ? BAR - BR : BAR + BR;
        ball.vy *= -0.6;
      }
      const dx = ball.x - tipX, dy = ball.y - BAR, d = Math.hypot(dx, dy);
      if (d < BR + 3) {
        ball.x = tipX + (dx / d) * (BR + 3);
        ball.y = BAR + (dy / d) * (BR + 3);
        const dot = ball.vx * (dx / d) + ball.vy * (dy / d);
        if (dot < 0) (ball.vx -= 1.6 * dot * (dx / d)), (ball.vy -= 1.6 * dot * (dy / d));
      }
    }
    // walls above the goals
    if (ball.x < BR) (ball.x = BR), (ball.vx = Math.abs(ball.vx) * 0.7);
    if (ball.x > W - BR) (ball.x = W - BR), (ball.vx = -Math.abs(ball.vx) * 0.7);
    // heads, bodies and kicks
    for (const p of [me, gus]) {
      bump(p.x, p.y - 40 - p.r * 0.85, p.r, p);
      bump(p.x, p.y - 26, 13, p);
      if (p.kick > 0.08) {
        const fx = p.x + p.face * 18, fy = p.y - 8;
        if (Math.hypot(ball.x - fx, ball.y - fy) < BR + 14) {
          ball.vx = p.face * ((p.ai ? 330 : 420) + Math.random() * 80);
          ball.vy = -320 - Math.random() * 120;
          p.kick = 0.07;
        }
      }
    }
    // squeezed between the two of them for too long: it pops up into the air
    const slow = Math.hypot(ball.vx, ball.vy) < 90;
    const between = Math.abs(me.x - gus.x) < 80 && ball.x > Math.min(me.x, gus.x) - 10 && ball.x < Math.max(me.x, gus.x) + 10;
    stuck = slow && between ? stuck + dt : 0;
    if (stuck > 0.8) {
      ball.vy = -480 - Math.random() * 120;
      ball.vx = (Math.random() - 0.5) * 160;
      stuck = 0;
    }
    ball.vx = Math.max(-700, Math.min(700, ball.vx));
    ball.vy = Math.max(-800, Math.min(800, ball.vy));
    // goals
    if (ball.y > BAR + 4) {
      if (ball.x < GOAL_W - BR * 0.4) goal(1);
      else if (ball.x > W - GOAL_W + BR * 0.4) goal(0);
    }
  }

  function goal(who: 0 | 1) {
    score[who]++;
    $('sc-a').textContent = String(score[0]);
    $('sc-b').textContent = String(score[1]);
    state = 'goal';
    pause = 1.6;
    msg = who === 0 ? 'GOAL! QUACK!' : 'Honk… goal for Gus';
  }

  function frame(t: number) {
    const dt = Math.min(0.033, (t - last) / 1000);
    last = t;
    if (state === 'play') {
      step(dt);
      clock -= dt;
      $('sc-clock').textContent = String(Math.max(0, Math.ceil(clock)));
      if (clock <= 0) end();
    } else if (state === 'goal') {
      pause -= dt;
      if (pause <= 0) {
        kickoff(msg.startsWith('GOAL') ? 1 : -1);
        msg = '';
        if (clock > 0) state = 'play';
        else end();
      }
    }
    pitch();
    drawPlayer(me);
    drawPlayer(gus);
    drawBall();
    if (msg) {
      g.font = '700 40px "Pixelify Sans", sans-serif';
      g.textAlign = 'center';
      g.lineWidth = 5;
      g.strokeStyle = '#2b1d14';
      g.fillStyle = '#f6d35b';
      g.strokeText(msg, W / 2, 140);
      g.fillText(msg, W / 2, 140);
    }
    if (!w.hidden) raf = requestAnimationFrame(frame);
  }

  function end() {
    state = 'over';
    const [a, b] = score;
    go.textContent = `${a > b ? 'You win' : a < b ? 'Gus wins' : 'A draw'} ${a}-${b}! Again?`;
    go.hidden = false;
  }

  function start() {
    score = [0, 0];
    $('sc-a').textContent = $('sc-b').textContent = '0';
    clock = MATCH;
    kickoff();
    state = 'play';
    go.hidden = true;
  }

  const KEY: Record<string, string> = { ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'jump', w: 'jump', ' ': 'kick', s: 'kick', ArrowDown: 'kick' };
  document.addEventListener('keydown', (e) => {
    if (w.hidden || !KEY[e.key]) return;
    if (state === 'play' || state === 'goal') e.preventDefault();
    keys.add(KEY[e.key]);
  });
  document.addEventListener('keyup', (e) => KEY[e.key] && keys.delete(KEY[e.key]));
  w.querySelectorAll<HTMLButtonElement>('.sc-pad button').forEach((b) => {
    const k = b.dataset.k!;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      keys.add(k);
    });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => keys.delete(k));
  });
  go.addEventListener('click', start);
  w.querySelector('.x')!.addEventListener('click', () => {
    w.hidden = true;
    cancelAnimationFrame(raf);
    if (state === 'play' || state === 'goal') end();
  });
  const open = () => {
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  };
  kickoff();
  open();
  new MutationObserver(() => !w.hidden && open()).observe(w, { attributes: true, attributeFilter: ['hidden'] });
}
