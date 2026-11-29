// Builds worker/src/cities.json from GeoNames data (via the `all-the-cities` package, CC-BY 4.0 GeoNames).
// Run from the worker folder:  npm run build:cities
// Change MIN_POPULATION to make the pool of possible destinations bigger or smaller.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const all = require('all-the-cities');

const MIN_POPULATION = 30000;
const ALWAYS_INCLUDE = new Set([3164603]); // Venice (start)
const SKIP_CODES = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH']); // city sections, historical, abandoned, destroyed

const rows = all
  .filter((c) => ALWAYS_INCLUDE.has(c.cityId) || (c.population >= MIN_POPULATION && !SKIP_CODES.has(c.featureCode)))
  .map((c) => [
    c.cityId,
    c.name,
    c.country,
    Math.round(c.loc.coordinates[1] * 1e4) / 1e4,
    Math.round(c.loc.coordinates[0] * 1e4) / 1e4,
    c.population,
  ])
  .sort((a, b) => a[0] - b[0]);

const out = new URL('../src/cities.json', import.meta.url);
writeFileSync(out, JSON.stringify({ source: 'GeoNames (CC-BY 4.0) via all-the-cities', fields: ['id', 'name', 'cc', 'lat', 'lon', 'pop'], rows }));
console.log(`Wrote ${rows.length} cities to ${out.pathname}`);
