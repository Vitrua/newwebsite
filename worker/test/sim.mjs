// Quick simulation: node test/sim.mjs  (prints candidates and route modes for a few cities)
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, ctx, next) {
  if (url.endsWith('.json')) { const r = await next(url, { ...ctx, importAttributes: { type: 'json' } }); return r; }
  return next(url, ctx);
}`));
const { CITIES, pickCandidates, classifyRoute, compass, searchCities, isCoastal } = await import('../src/geo.js');
const cfg = { minHopKm: 20, maxHopKm: 120, backConeDeg: 60, candidates: 5, walkKmh: 4.8, swimKmh: 2.5, flyKmh: 35, flyMinWaterKm: 25, maxCrossingKm: 450 };
const find = (n, cc) => searchCities(n, 20).find((c) => !cc || c.cc === cc);
for (const [n, cc] of [['Venice', 'IT'], ['Trieste', 'IT'], ['Bari', 'IT'], ['Dover', 'GB'], ['Milan', 'IT'], ['Ancona', 'IT']]) {
  const here = find(n, cc);
  const t = performance.now();
  const c = pickCandidates(here, null, new Set([here.id]), cfg);
  const ms = (performance.now() - t).toFixed(1);
  console.log(`\n${here.name} coastal=${isCoastal(here)} (${ms} ms)`);
  for (const p of c) {
    const r = classifyRoute(here, p.city, cfg);
    console.log(`  ${p.city.name.padEnd(22)} ${String(Math.round(p.distanceKm)).padStart(4)}km ${compass(p.bearing).padEnd(2)} ${r.hours.toFixed(1)}h  ` + r.segments.map((s) => `${s.mode}:${Math.round((s.d1 - s.d0) * r.distanceKm)}`).join(' '));
  }
}
