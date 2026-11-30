// Characters that travel the world. Each one has its own journey, polls and route.
// To add a new traveler: add an entry here (and its sprites + entry in src/data/characters.ts on the site),
// then deploy. Its journey starts automatically on the first request.
export const TRAVELERS = [
  {
    id: 'kugo',
    name: 'Kugo',
    startCityId: 3164603, // Venice (GeoNames id; search ids in /admin)
    firstDestinationId: 3165201, // Treviso: Kugo sets off immediately. Remove to wait START_WAIT_HOURS for a first vote.
    // Optional per-traveler overrides of the [vars] in wrangler.toml, e.g.
    // walkKmh: 4.8, swimKmh: 2.5, flyKmh: 35, startWaitHours: 24
  },
];

export const travelerById = (id) => TRAVELERS.find((t) => t.id === id);
