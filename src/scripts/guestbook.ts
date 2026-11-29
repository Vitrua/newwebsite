// Guestbook: list + form. New messages (yours or anyone's) make the traveler sprint on the map.
import { DEMO, api, bus, escapeHtml, timeAgo } from './common';
import { clearTurnstile, turnstileToken } from './turnstile';

interface Comment { id: number; traveler: string; name: string; message: string; createdAt: number }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
let comments: Comment[] = [];
let lastSeen = 0;
let needsTurnstile = false;

const DEMO_COMMENTS: Comment[] = [
  { id: 3, traveler: 'kugo', name: 'Giulia', message: 'Go Kugo go!! Say hi to Padova for me 🦆', createdAt: Date.now() - 40 * 60e3 },
  { id: 2, traveler: 'kugo', name: 'Marco', message: 'Swimming across the lagoon like a champ', createdAt: Date.now() - 3 * 3600e3 },
  { id: 1, traveler: 'kugo', name: 'Anonymous duck', message: 'quack quack (this means I love the site)', createdAt: Date.now() - 26 * 3600e3 },
];

function render(freshId?: number) {
  const list = $('gb-list');
  if (!comments.length) {
    list.innerHTML = '<li>No signatures yet. Be the first!</li>';
    return;
  }
  list.innerHTML = comments
    .map(
      (c) => `<li${c.id === freshId ? ' class="fresh"' : ''}><time datetime="${new Date(c.createdAt).toISOString()}">${timeAgo(c.createdAt)}</time>
      <span class="who">#${c.id} ✦ ${escapeHtml(c.name)}</span><p>${escapeHtml(c.message)}</p></li>`,
    )
    .join('');
}

async function load(initial = false) {
  try {
    if (DEMO) {
      const local = JSON.parse(localStorage.getItem('demo-comments') || '[]') as Comment[];
      comments = [...local, ...DEMO_COMMENTS];
    } else {
      comments = (await api<{ comments: Comment[] }>('/api/comments?limit=30')).comments;
    }
  } catch {
    if (initial) $('gb-list').innerHTML = '<li>The guestbook is napping. Try again later.</li>';
    return;
  }
  const newest = comments[0];
  // someone else signed since we last looked → sprint!
  if (!initial && newest && newest.createdAt > lastSeen) bus.dispatchEvent(new CustomEvent('boost', { detail: newest }));
  lastSeen = Math.max(lastSeen, newest?.createdAt ?? 0);
  render(initial ? undefined : newest?.id);
  bus.dispatchEvent(new CustomEvent('comments', { detail: comments }));
}

async function submit(e: SubmitEvent) {
  e.preventDefault();
  const name = $<HTMLInputElement>('gb-name').value.trim();
  const message = $<HTMLTextAreaElement>('gb-msg').value.trim();
  const status = $('gb-status');
  const btn = $<HTMLButtonElement>('gb-submit');
  status.className = 'msg';
  if (message.length < 2) {
    status.className = 'msg err';
    status.textContent = 'Write a little something first!';
    return;
  }
  btn.disabled = true;
  status.textContent = 'Delivering by carrier duck…';
  try {
    let c: Comment;
    let pending = false;
    if (DEMO) {
      c = { id: Date.now() % 100000, traveler: 'kugo', name: name || 'Anonymous duck', message, createdAt: Date.now() };
      const local = JSON.parse(localStorage.getItem('demo-comments') || '[]');
      localStorage.setItem('demo-comments', JSON.stringify([c, ...local].slice(0, 10)));
    } else {
      if (!needsTurnstile) needsTurnstile = (await api<{ turnstile: boolean }>('/api/state').catch(() => ({ turnstile: false }))).turnstile;
      const token = await turnstileToken($('turnstile-gb'), needsTurnstile);
      const r = await api<{ comment: Comment; pending: boolean }>('/api/comments', { method: 'POST', body: JSON.stringify({ name, message, turnstileToken: token }) });
      clearTurnstile($('turnstile-gb'));
      c = r.comment;
      pending = r.pending;
    }
    $<HTMLTextAreaElement>('gb-msg').value = '';
    $('gb-count').textContent = '0';
    if (pending) {
      status.textContent = 'Thanks! Your message will appear once it is approved.';
    } else {
      status.textContent = 'Signed! Look at Kugo go! 💨';
      lastSeen = c.createdAt;
      comments = [c, ...comments.filter((x) => x.id !== c.id)];
      render(c.id);
      bus.dispatchEvent(new CustomEvent('comments', { detail: comments }));
      bus.dispatchEvent(new CustomEvent('boost', { detail: c }));
      document.getElementById('journey')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  } catch (err: any) {
    status.className = 'msg err';
    status.textContent = err.message || 'Something went wrong.';
  } finally {
    btn.disabled = false;
  }
}

$('gb-form').addEventListener('submit', submit);
$('gb-msg').addEventListener('input', (e) => ($('gb-count').textContent = String((e.target as HTMLTextAreaElement).value.length)));
load(true);
setInterval(() => !document.hidden && load(), DEMO ? 600000 : 45000);
