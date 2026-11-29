import { SITE } from '../config';
import { CHARACTERS, DEFAULT_CHARACTER, type Anim } from '../data/characters';

export const API = SITE.apiUrl.replace(/\/+$/, '');
export const DEMO = !API;

export function currentSkin() {
  const s = document.documentElement.dataset.skin;
  return CHARACTERS.find((c) => c.id === s) ?? CHARACTERS.find((c) => c.id === DEFAULT_CHARACTER)!;
}

/** Point one sprite element at an animation of the current skin. */
export function setAnim(el: HTMLElement, anim: Anim) {
  const ch = currentSkin();
  el.dataset.anim = anim;
  el.style.backgroundImage = `url(/sprites/${ch.id}/${anim}.webp)`;
  el.style.setProperty('--frames', String(ch.frames));
  el.style.setProperty('--dur', `${(ch.frames / ch.fps[anim]).toFixed(3)}s`);
}

export function applySkin() {
  document.querySelectorAll<HTMLElement>('.sprite[data-anim]').forEach((el) => setAnim(el, el.dataset.anim as Anim));
  document.querySelectorAll<HTMLImageElement>('img.skin-icon').forEach((img) => (img.src = `/sprites/${currentSkin().id}/icon.png`));
}

export function setSkin(id: string) {
  if (!CHARACTERS.some((c) => c.id === id)) return;
  document.documentElement.dataset.skin = id;
  try {
    localStorage.setItem('kugo-skin', id);
  } catch {}
  applySkin();
  document.dispatchEvent(new CustomEvent('skinchange', { detail: id }));
}

export async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(API + path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
  return data as T;
}

export async function startCounter() {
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
  const digits = String(count).padStart(6, '0').split('');
  box.innerHTML = digits.map((d) => `<span>${d}</span>`).join('');
}

export function fmtDuration(ms: number) {
  if (ms <= 0) return '0m';
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
  return `${m}m ${String(sec).padStart(2, '0')}s`;
}

/** Rough duration like "21h", "2d 8h" or "45m" for estimates. */
export function fmtShort(ms: number) {
  const h = Math.round(ms / 3600e3);
  if (h >= 48) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h`;
  return `${Math.max(1, Math.round(ms / 60e3))}m`;
}

export const flag = (cc: string) =>
  cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '';

const regionNames = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
export const countryName = (cc: string) => {
  try {
    return regionNames?.of(cc) ?? cc;
  } catch {
    return cc;
  }
};

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
