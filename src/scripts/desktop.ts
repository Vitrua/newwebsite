// Desktop chrome: Start menu, taskbar highlight, clock, visitor counter, webring, cursor sparkles.
import { DEMO, api, initSprites } from './common';

function startMenu() {
  const btn = document.getElementById('start-btn')!;
  const menu = document.getElementById('start-menu')!;
  const set = (open: boolean) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-pressed', String(open));
    if (open) menu.querySelector<HTMLElement>('a')?.focus();
  };
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    set(menu.hidden);
  });
  document.addEventListener('click', (e) => {
    if (!menu.hidden && !menu.contains(e.target as Node)) set(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      set(false);
      btn.focus();
    }
  });
  // Games ▸ opens its little submenu (hover on computers, tap on phones)
  menu.querySelectorAll<HTMLElement>('.sm-sub').forEach((li) => {
    const b = li.querySelector<HTMLButtonElement>('.sm-subbtn')!;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = !li.classList.contains('open');
      li.classList.toggle('open', open);
      b.setAttribute('aria-expanded', String(open));
    });
  });
  menu.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    set(false);
    if (a.dataset.game === 'sweeper') {
      e.preventDefault();
      import('./sweeper').then((m) => m.openSweeper());
    }
    if (a.dataset.game === 'ducklings') {
      e.preventDefault();
      import('./ducklings').then((m) => m.openDucklings());
    }
    if (a.dataset.game === 'racer') {
      e.preventDefault();
      import('./racer').then((m) => m.openRacer());
    }
    if (a.dataset.game === 'soccer') {
      e.preventDefault();
      import('./soccer').then((m) => m.openSoccer());
    }
  });
}

function clock() {
  const el = document.getElementById('clock')!;
  const tick = () => (el.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  tick();
  setInterval(tick, 15000);
}

function taskbarHighlight() {
  const items = [...document.querySelectorAll<HTMLAnchorElement>('#task-items a[data-target]')];
  const sections = items.map((a) => document.getElementById(a.dataset.target!)).filter(Boolean) as HTMLElement[];
  if (!sections.length || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        items.forEach((a) => a.classList.toggle('active', a.dataset.target === e.target.id));
        document.querySelectorAll('.win').forEach((w) => w.classList.toggle('inactive', w.id !== e.target.id && sections.includes(w as HTMLElement)));
      }
    },
    { rootMargin: '-45% 0px -50% 0px' },
  );
  sections.forEach((s) => io.observe(s));
}

function webring() {
  const ids = ['journey', 'videos', 'guests', 'drops', 'support'].filter((id) => document.getElementById(id));
  document.querySelectorAll<HTMLAnchorElement>('[data-ring]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      if (!ids.length) return void (location.href = '/');
      const current = ids.findIndex((id) => (document.getElementById(id)!.getBoundingClientRect().top ?? 0) > -100);
      const kind = a.dataset.ring;
      const i = kind === 'random' ? Math.floor(Math.random() * ids.length) : kind === 'next' ? (current + 1) % ids.length : (current - 1 + ids.length) % ids.length;
      document.getElementById(ids[i])!.scrollIntoView({ behavior: 'smooth' });
    }),
  );
}

async function counter() {
  const box = document.getElementById('counter');
  if (!box || DEMO) return;
  let count: number | null = null;
  try {
    const cached = sessionStorage.getItem('kugo-count');
    if (cached) count = Number(cached);
  } catch {}
  if (count === null) {
    try {
      count = (await api<{ count: number }>('/api/hit', { method: 'POST' })).count;
      sessionStorage.setItem('kugo-count', String(count));
    } catch {
      return;
    }
  }
  box.innerHTML = String(count).padStart(6, '0').split('').map((d) => `<span>${d}</span>`).join('');
}

function sparkles() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return;
  const glyphs = ['✦', '✧', '★', '·', '✶'];
  const colors = ['#f6c344', '#f4a7a0', '#6cc3ea', '#ffffff', '#f29a2e'];
  let last = 0;
  document.addEventListener('pointermove', (e) => {
    const now = performance.now();
    if (now - last < 45) return;
    last = now;
    const s = document.createElement('span');
    s.className = 'sparkle';
    s.textContent = glyphs[(Math.random() * glyphs.length) | 0];
    s.style.left = `${e.clientX + 6}px`;
    s.style.top = `${e.clientY + 6}px`;
    s.style.color = colors[(Math.random() * colors.length) | 0];
    document.body.appendChild(s);
    setTimeout(() => s.remove(), 800);
  });
}

export function startDesktop() {
  initSprites();
  startMenu();
  clock();
  taskbarHighlight();
  webring();
  counter();
  sparkles();
}
