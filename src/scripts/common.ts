import { SITE } from '../config';
import { characterById, type Anim } from '../data/characters';

export const API = SITE.apiUrl.replace(/\/+$/, '');
export const DEMO = !API;

/** Point a sprite element at one animation of a character. */
export function setAnim(el: HTMLElement, anim: Anim, characterId = el.dataset.character || 'kugo') {
  const ch = characterById(characterId);
  el.dataset.anim = anim;
  el.dataset.character = ch.id;
  el.style.backgroundImage = `url(/sprites/${ch.id}/${anim}.webp)`;
  el.style.setProperty('--frames', String(ch.frames));
  el.style.setProperty('--dur', `${(ch.frames / ch.fps[anim]).toFixed(3)}s`);
}

export function initSprites(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('.sprite[data-anim]').forEach((el) => setAnim(el, el.dataset.anim as Anim));
}

export async function api<T>(path: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(API + path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status, data });
  return data as T;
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
export function fmtShort(hours: number) {
  const h = Math.round(hours);
  if (h >= 48) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h >= 1) return `${h}h`;
  return `${Math.max(1, Math.round(hours * 60))}m`;
}

export function timeAgo(ts: number) {
  const s = Math.max(1, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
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

export const MODE_LABEL: Record<string, string> = { walk: '🦶 waddling', swim: '🌊 swimming', fly: '✈️ flying', run: '💨 sprinting', idle: '🧳 packing' };
export const MODE_ICON: Record<string, string> = { walk: '🦶', swim: '🌊', fly: '✈️' };

/** Tiny event bus between the cheers box and the map. */
export const bus = new EventTarget();
