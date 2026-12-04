// Postcards: at every city Kugo reaches he "sends" one. Everything is drawn in the visitor's browser
// (the live-cam scene of that city + a paper card around it), so it costs nothing on the server.
import { countryName, escapeHtml } from './common';
import type { CamTraveler, City } from './cam';

export interface Stop { city: City; arrivedAt: number }
type Traveler = CamTraveler & { stops: Stop[] | null };

const DAY = 86400e3;
const CW = 1200, CH = 800;
const INK = ['#2f4fa3', '#b8432f', '#2d7a4f', '#6b3d8f'];

const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const slug = (s: string) => s.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase();
const hash = (s: string) => [...s].reduce((h, c) => ((h * 33) ^ c.charCodeAt(0)) >>> 0, 5381);

const GREETINGS = ['Wish you were here!', 'Having a quacking good time!', 'The bread here is amazing.', 'My feet are tired but my heart is full.', 'Saving you a seat by the pond.', 'Thanks for walking with me!', 'Greetings and tiny wing waves!', 'Next stop: wherever you vote!'];

/** Lines of text that fit `max` pixels wide. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number) {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) out.push(line), (line = w);
    else line = t;
  }
  if (line) out.push(line);
  return out;
}

/** A wobbly crayon line. */
function crayonLine(g: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, seed: number) {
  g.beginPath();
  g.moveTo(x1, y1);
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    g.lineTo(x1 + (x2 - x1) * f + Math.sin(seed + i * 1.7) * 1.2, y1 + (y2 - y1) * f + Math.cos(seed + i * 2.3) * 1.2);
  }
  g.stroke();
}

async function card(t: Traveler, stops: Stop[], i: number): Promise<HTMLCanvasElement> {
  const { postcardScene } = await import('./cam');
  const { FLAG } = await import('./cam-doodles');
  const s = stops[i];
  const next = stops[i + 1]?.city ?? (t.leg.from.id === s.city.id ? t.leg.to : null);
  const scene = await postcardScene(t, s.city, next, s.arrivedAt);
  await Promise.all(['700 60px "Pixelify Sans"', '40px "Patrick Hand"', '30px VT323'].map((f) => document.fonts.load(f).catch(() => null)));

  const c = document.createElement('canvas');
  c.width = CW;
  c.height = CH;
  const g = c.getContext('2d')!;
  const seed = hash(`${s.city.id}`);
  const ink = INK[seed % INK.length];
  // paper
  g.fillStyle = '#f7efdc';
  g.fillRect(0, 0, CW, CH);
  for (let k = 0; k < 2600; k++) {
    g.fillStyle = `rgba(120,90,40,${(Math.random() * 0.06).toFixed(3)})`;
    g.fillRect(Math.random() * CW, Math.random() * CH, 2, 2);
  }
  g.strokeStyle = '#d9c9a3';
  g.lineWidth = 3;
  g.strokeRect(14, 14, CW - 28, CH - 28);

  // the photo, slightly tilted, with a white border and tape
  g.save();
  g.translate(410, 400);
  g.rotate(-0.025);
  g.fillStyle = 'rgba(0,0,0,.18)';
  g.fillRect(-372 + 8, -260 + 10, 744, 520);
  g.fillStyle = '#fff';
  g.fillRect(-372, -260, 744, 520);
  g.drawImage(scene, -360, -248, 720, 480);
  // two bits of tape on the top corners
  g.fillStyle = 'rgba(246,211,91,.7)';
  for (const [x, a] of [[-372, -0.6], [372, 0.6]] as const) {
    g.save();
    g.translate(x, -260);
    g.rotate(a);
    g.fillRect(-55, -15, 110, 30);
    g.restore();
  }
  g.restore();

  // divider like the back of a postcard
  g.strokeStyle = '#c9b48a';
  g.lineWidth = 2;
  crayonLine(g, 822, 60, 822, CH - 60, seed);

  // stamp: perforated edge, flag stripes, Kugo
  const sx = 1000, sy = 50, sw = 150, sh = 180;
  g.fillStyle = '#fff';
  g.fillRect(sx, sy, sw, sh);
  g.fillStyle = '#f7efdc';
  for (let x = sx; x <= sx + sw; x += 12) for (const y of [sy, sy + sh]) g.beginPath(), g.arc(x, y, 4.5, 0, Math.PI * 2), g.fill();
  for (let y = sy; y <= sy + sh; y += 12) for (const x of [sx, sx + sw]) g.beginPath(), g.arc(x, y, 4.5, 0, Math.PI * 2), g.fill();
  const cols = FLAG[s.city.cc] ?? ['#6cc3ea', '#f6c344', '#f4a7a0'];
  const bw = (sw - 24) / cols.length;
  cols.forEach((col, k) => {
    g.fillStyle = col;
    g.fillRect(sx + 12 + k * bw, sy + 12, bw + 0.5, sh - 24);
  });
  try {
    const icon = new Image();
    icon.src = '/sprites/kugo/icon.png';
    await icon.decode();
    g.drawImage(icon, sx + sw / 2 - 45, sy + sh / 2 - 45, 90, 90);
  } catch {
    /* stamp without Kugo */
  }
  g.fillStyle = '#2b1d14';
  g.font = '22px VT323';
  g.textAlign = 'center';
  g.fillText('VITRUA POST', sx + sw / 2, sy + sh - 18);

  // postmark over the stamp
  g.save();
  g.translate(960, 210);
  g.rotate(-0.2);
  g.strokeStyle = ink;
  g.globalAlpha = 0.75;
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 62, 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.arc(0, 0, 48, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = ink;
  g.font = '700 15px "Pixelify Sans"';
  g.fillText(s.city.name.slice(0, 14).toUpperCase(), 0, -8);
  g.font = '20px VT323';
  g.fillText(fmtDate(s.arrivedAt).toUpperCase(), 0, 16);
  for (let k = 0; k < 4; k++) crayonLine(g, 66, -24 + k * 16, 190, -24 + k * 16 + Math.sin(k) * 4, k);
  g.restore();

  // text
  g.textAlign = 'left';
  g.fillStyle = '#2b1d14';
  g.font = '40px "Patrick Hand"';
  g.fillText('Greetings from', 850, 330);
  g.fillStyle = ink;
  let size = 60;
  g.font = `700 ${size}px "Pixelify Sans"`;
  while (g.measureText(s.city.name).width > 320 && size > 30) g.font = `700 ${(size -= 4)}px "Pixelify Sans"`;
  const nameLines = wrap(g, s.city.name, 320).slice(0, 2);
  nameLines.forEach((l, k) => g.fillText(l, 850, 390 + k * size));
  let y = 390 + nameLines.length * size;
  g.fillStyle = '#2b1d14';
  g.font = '34px "Patrick Hand"';
  g.fillText(countryName(s.city.cc), 850, y);
  // address lines with the note written on them
  g.strokeStyle = '#c9b48a';
  g.lineWidth = 2;
  const day = Math.floor((s.arrivedAt - stops[0].arrivedAt) / DAY) + 1;
  const note = [`${GREETINGS[seed % GREETINGS.length]}`, `Stop ${i + 1} · day ${day} of the trip`, `- ${t.name}`];
  g.font = '30px "Patrick Hand"';
  note.forEach((l, k) => {
    const ly = y + 70 + k * 52;
    crayonLine(g, 850, ly + 10, 1150, ly + 10, k + seed);
    g.fillText(l, 856, ly);
  });
  g.fillStyle = '#8a7350';
  g.font = '26px VT323';
  g.fillText('vitrua.top · vote where he goes next', 60, CH - 40);
  return c;
}

const cache = new Map<string, Promise<Blob | null>>();
function blobFor(t: Traveler, stops: Stop[], i: number) {
  const key = `${t.id}:${stops[i].city.id}:${stops[i].arrivedAt}`;
  let b = cache.get(key);
  if (!b) {
    b = card(t, stops, i).then((c) => new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png')));
    cache.set(key, b);
  }
  return b;
}

/** The link that opens one postcard in the Pond. */
export const postcardLink = (t: Traveler, i: number) => `${location.origin}/supporters#postcard-${t.id}-${i}`;

let dlg: HTMLElement | null = null;
/** Opens the postcard window for stop `i`: picture, download, share. */
export async function openPostcard(t: Traveler, i: number) {
  const stops = t.stops ?? [];
  const s = stops[i];
  if (!s) return;
  if (!dlg) {
    dlg = document.createElement('div');
    dlg.className = 'dialog postcard-dlg';
    dlg.setAttribute('role', 'dialog');
    dlg.innerHTML = `<div class="titlebar"><span class="t"></span><button class="x" type="button" aria-label="Close">×</button></div>
      <div class="pc-body"><div class="pc-img"><p class="ui">Kugo is writing your postcard…</p></div></div>
      <div class="dlg-btns"><button class="btn" type="button" data-a="prev">◂</button><button class="btn duck" type="button" data-a="save">Download</button><button class="btn sky" type="button" data-a="share">Share</button><button class="btn" type="button" data-a="link">Copy link</button><button class="btn" type="button" data-a="next">▸</button></div>`;
    document.body.append(dlg);
    dlg.querySelector('.x')!.addEventListener('click', () => (dlg!.hidden = true));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && dlg && (dlg.hidden = true));
  }
  const d = dlg;
  d.hidden = false;
  d.querySelector('.t')!.textContent = `postcard.png - ${s.city.name}, ${countryName(s.city.cc)}`;
  const box = d.querySelector('.pc-img')!;
  box.innerHTML = '<p class="ui">Kugo is writing your postcard…</p>';
  const name = `kugo-postcard-${slug(s.city.name)}.png`;
  const btn = (a: string) => d.querySelector<HTMLButtonElement>(`[data-a="${a}"]`)!;
  btn('prev').disabled = i <= 0;
  btn('next').disabled = i >= stops.length - 1;
  btn('prev').onclick = () => openPostcard(t, i - 1);
  btn('next').onclick = () => openPostcard(t, i + 1);
  const blob = await blobFor(t, stops, i);
  if (d.querySelector('.t')!.textContent?.indexOf(s.city.name) === -1) return; // another one was opened meanwhile
  if (!blob) return void (box.innerHTML = '<p class="ui">The post office is closed. Try again later.</p>');
  const url = URL.createObjectURL(blob);
  box.innerHTML = `<img src="${url}" alt="Postcard from ${escapeHtml(s.city.name)}" width="1200" height="800" />`;
  btn('save').onclick = () => {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  };
  const file = new File([blob], name, { type: 'image/png' });
  const text = `A postcard from ${t.name} in ${s.city.name}, ${countryName(s.city.cc)}!`;
  btn('share').hidden = !(navigator.canShare?.({ files: [file] }) || navigator.share);
  btn('share').onclick = async () => {
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: text, text: `${text} ${postcardLink(t, i)}` });
      else await navigator.share({ title: text, text, url: postcardLink(t, i) });
    } catch {
      /* closed the share sheet */
    }
  };
  btn('link').onclick = async () => {
    try {
      await navigator.clipboard.writeText(postcardLink(t, i));
      btn('link').textContent = 'Copied!';
      setTimeout(() => (btn('link').textContent = 'Copy link'), 1500);
    } catch {
      prompt('Copy this link:', postcardLink(t, i));
    }
  };
}

/** The gallery in the Pond: one card per city reached (newest first), plus opening one from the link. */
export function postcardGallery(box: HTMLElement, t: Traveler) {
  const stops = t.stops ?? [];
  if (!stops.length) return void (box.innerHTML = '<p class="ui">No postcards yet: Kugo is still on his first walk.</p>');
  const items = stops.map((s, i) => ({ s, i })).reverse();
  box.innerHTML = items
    .map(({ s, i }) => {
      const tilt = ((hash(s.city.name) % 7) - 3) * 0.6;
      return `<button type="button" class="pc-tile" data-i="${i}" style="--r:${tilt}deg"><span class="pc-city">${escapeHtml(s.city.name)}</span><span class="pc-cc">${escapeHtml(countryName(s.city.cc))}</span><span class="pc-date">${fmtDate(s.arrivedAt)}</span></button>`;
    })
    .join('');
  box.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.pc-tile');
    if (b) openPostcard(t, Number(b.dataset.i));
  });
  const m = location.hash.match(/^#postcard-([\w-]+)-(\d+)$/);
  if (m && m[1] === t.id) openPostcard(t, Number(m[2]));
}
