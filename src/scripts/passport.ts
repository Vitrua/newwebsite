// Kugo's passport: one stamp for every country he has walked into, with the date and city of the first visit.
import { DEMO, api, countryName, escapeHtml } from './common';
import { FLAG } from './cam-doodles';

interface City { id: number; name: string; cc: string; lat: number; lon: number }
interface Stop { city: City; arrivedAt: number }

const C: Record<string, string> = {
  Europe: 'AD AL AT AX BA BE BG BY CH CY CZ DE DK EE ES FI FO FR GB GG GI GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA VA XK',
  Asia: 'AE AF AM AZ BD BH BN BT CN GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  Africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG EH ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SH SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  'North America': 'AG AI AW BB BL BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MF MQ MS MX NI PA PM PR SV SX TC TT US VC VG VI',
  'South America': 'AR BO BR CL CO EC FK GF GY PE PY SR UY VE',
  Oceania: 'AS AU CK FJ FM GU KI MH MP NC NF NR NU NZ PF PG PN PW SB TK TO TV UM VU WF WS',
  Antarctica: 'AQ BV GS HM TF',
};
const CONTINENT: Record<string, string> = {};
for (const [k, v] of Object.entries(C)) for (const cc of v.split(' ')) CONTINENT[cc] = k;

const INKS = ['#2f4fa3', '#b8432f', '#2d7a4f', '#6b3d8f', '#a0522d', '#1f6f8b'];
const hash = (s: string) => [...s].reduce((h, c) => ((h * 33) ^ c.charCodeAt(0)) >>> 0, 5381);
const fmt = (ts: number) => new Date(ts).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase();

/** One stamp, a little different every time: round, oval, rectangle or octagon, in its own ink. */
function stamp(cc: string, city: string, at: number) {
  const h = hash(cc);
  const ink = INKS[h % INKS.length];
  const shape = h % 4;
  const name = countryName(cc).toUpperCase();
  const cols = FLAG[cc] ?? [];
  const rot = ((h >> 3) % 17) - 8;
  const fs = name.length > 14 ? 9 : name.length > 10 ? 11 : 13;
  const stripes = cols.map((c, i) => `<rect x="${60 - cols.length * 7 + i * 14}" y="64" width="14" height="9" fill="${c}"/>`).join('');
  const frame =
    shape === 0
      ? `<circle cx="60" cy="60" r="54" fill="none" stroke="${ink}" stroke-width="4"/><circle cx="60" cy="60" r="44" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 3"/>`
      : shape === 1
        ? `<ellipse cx="60" cy="60" rx="57" ry="42" fill="none" stroke="${ink}" stroke-width="4"/><ellipse cx="60" cy="60" rx="49" ry="34" fill="none" stroke="${ink}" stroke-width="1.6"/>`
        : shape === 2
          ? `<rect x="6" y="18" width="108" height="84" rx="6" fill="none" stroke="${ink}" stroke-width="4"/><rect x="13" y="25" width="94" height="70" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="5 3"/>`
          : `<path d="M38 6H82L114 38V82L82 114H38L6 82V38Z" fill="none" stroke="${ink}" stroke-width="4"/><path d="M41 14H79L106 41V79L79 106H41L14 79V41Z" fill="none" stroke="${ink}" stroke-width="1.6"/>`;
  return `<figure class="stamp" style="--r:${rot}deg" title="${escapeHtml(countryName(cc))}: first visit ${escapeHtml(city)}">
    <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden="true" style="filter:url(#stamp-ink)">
      ${frame}
      <text x="60" y="${shape === 1 ? 47 : 44}" font-size="${fs}" font-family="Pixelify Sans, sans-serif" font-weight="700" fill="${ink}" text-anchor="middle">${escapeHtml(name)}</text>
      ${stripes}
      <text x="60" y="${shape === 1 ? 84 : 90}" font-size="12" font-family="VT323, monospace" fill="${ink}" text-anchor="middle">${fmt(at)}</text>
      <text x="60" y="${shape === 1 ? 60 : 58}" font-size="9" font-family="Patrick Hand, sans-serif" fill="${ink}" text-anchor="middle">${escapeHtml(city.slice(0, 22))}</text>
    </svg>
    <figcaption>${escapeHtml(countryName(cc))}</figcaption>
  </figure>`;
}

export async function startPassport() {
  const box = document.getElementById('stamps')!;
  const count = document.getElementById('pp-count')!;
  let stops: Stop[] = [];
  let name = 'Kugo';
  if (DEMO) stops = [{ city: { id: 1, name: 'Venice', cc: 'IT', lat: 45.4, lon: 12.3 }, arrivedAt: Date.now() - 86400e3 * 3 }];
  else
    try {
      const st = await api<{ travelers: { id: string; name: string; stops: Stop[] | null }[] }>('/api/state');
      const t = st.travelers.find((x) => x.id === 'kugo') ?? st.travelers[0];
      stops = t.stops ?? [];
      name = t.name;
    } catch {
      box.innerHTML = '<p class="ui">The passport office is closed right now. Try again later.</p>';
      return;
    }
  const first = new Map<string, Stop>();
  for (const s of stops) if (!first.has(s.city.cc)) first.set(s.city.cc, s);
  const continents = new Set([...first.keys()].map((cc) => CONTINENT[cc]).filter(Boolean));
  const n = first.size;
  count.innerHTML = `<b>${n}</b> ${n === 1 ? 'country' : 'countries'} · <b>${continents.size}</b> ${continents.size === 1 ? 'continent' : 'continents'} · <b>${stops.length}</b> cities`;
  document.getElementById('pp-name')!.textContent = name.toUpperCase();
  document.getElementById('pp-since')!.textContent = stops[0] ? fmt(stops[0].arrivedAt) : '-';
  document.getElementById('pp-conts')!.textContent = [...continents].join(', ') || '-';
  box.innerHTML = [...first.entries()].map(([cc, s]) => stamp(cc, s.city.name, s.arrivedAt)).join('') || '<p class="ui">No stamps yet.</p>';
}
