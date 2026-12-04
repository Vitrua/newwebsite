// Cheers box (inside the map window). New cheers make the traveler sprint and show up in his bubble.
import { DEMO, api, bus, escapeHtml, timeAgo } from './common';
import { clearTurnstile, turnstileToken } from './turnstile';

export interface Cheer { id: number; traveler: string; name: string; message: string; createdAt: number }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let cheers: Cheer[] = [];
let lastSeen = 0;
let needsTurnstile = false;

const DEMO_CHEERS: Cheer[] = [
  { id: 3, traveler: 'kugo', name: 'Giulia', message: 'Go Kugo go!!', createdAt: Date.now() - 40 * 60e3 },
  { id: 2, traveler: 'kugo', name: 'Marco', message: 'Swim, little duck, swim!', createdAt: Date.now() - 3 * 3600e3 },
  { id: 1, traveler: 'kugo', name: 'Anonymous', message: 'quack quack', createdAt: Date.now() - 26 * 3600e3 },
];

function render(freshId?: number) {
  const list = $('cheer-list');
  list.innerHTML = cheers.length
    ? cheers
        .slice(0, 20)
        .map((c) => `<li${c.id === freshId ? ' class="fresh"' : ''}><time>${timeAgo(c.createdAt)}</time><b>${escapeHtml(c.name)}</b>${escapeHtml(c.message)}</li>`)
        .join('')
    : '<li>Be the first to cheer!<img class="scene" src="/img/ui/music.webp" alt="" width="160" height="124" style="width:160px" /></li>';
}

let initialDone = false;
function update(list: Cheer[]) {
  const initial = !initialDone;
  initialDone = true;
  cheers = list;
  const newest = cheers[0];
  // every cheer that arrived since the last check gets its own plane (oldest first, at most 3)
  if (!initial)
    cheers
      .filter((c) => c.createdAt > lastSeen)
      .slice(0, 3)
      .reverse()
      .forEach((c) => bus.dispatchEvent(new CustomEvent('cheer', { detail: c })));
  lastSeen = Math.max(lastSeen, newest?.createdAt ?? 0);
  render(initial ? undefined : newest?.id);
  bus.dispatchEvent(new CustomEvent('cheers', { detail: cheers }));
}

async function submit(e: SubmitEvent) {
  e.preventDefault();
  const name = $<HTMLInputElement>('cheer-name').value.trim();
  const message = $<HTMLInputElement>('cheer-msg').value.trim();
  const status = $('cheer-status');
  const btn = $<HTMLButtonElement>('cheer-submit');
  status.className = 'msg';
  status.textContent = '';
  if (message.length < 2) {
    status.className = 'msg err';
    status.textContent = 'Write a little something first!';
    return;
  }
  btn.disabled = true;
  try {
    let c: Cheer;
    let pending = false;
    if (DEMO) {
      c = { id: Date.now() % 100000, traveler: 'kugo', name: name || 'Anonymous', message, createdAt: Date.now() };
      localStorage.setItem('demo-cheers', JSON.stringify([c, ...JSON.parse(localStorage.getItem('demo-cheers') || '[]')].slice(0, 10)));
    } else {
      const token = await turnstileToken($('turnstile-cheer'), needsTurnstile);
      const r = await api<{ cheer: Cheer; pending: boolean }>('/api/cheers', { method: 'POST', body: JSON.stringify({ name, message, turnstileToken: token }) });
      clearTurnstile($('turnstile-cheer'));
      c = r.cheer;
      pending = r.pending;
    }
    $<HTMLInputElement>('cheer-msg').value = '';
    if (pending) {
      status.textContent = 'Thanks! It will appear soon.';
    } else {
      lastSeen = c.createdAt;
      cheers = [c, ...cheers.filter((x) => x.id !== c.id)];
      render(c.id);
      bus.dispatchEvent(new CustomEvent('cheers', { detail: cheers }));
      bus.dispatchEvent(new CustomEvent('cheer', { detail: { ...c, own: true } }));
    }
  } catch (err: any) {
    status.className = 'msg err';
    status.textContent = err.message || 'Something went wrong.';
  } finally {
    btn.disabled = false;
  }
}

$('cheer-form').addEventListener('submit', submit);
// Live: cheers arrive together with the map refresh (one request instead of two). Demo: local list.
if (DEMO) update([...JSON.parse(localStorage.getItem('demo-cheers') || '[]'), ...DEMO_CHEERS]);
else
  bus.addEventListener('state-cheers', (e) => {
    const d = (e as CustomEvent<{ cheers: Cheer[]; turnstile: boolean }>).detail;
    needsTurnstile = d.turnstile;
    update(d.cheers);
  });
