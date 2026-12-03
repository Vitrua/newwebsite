// Sky and calendar for the live cam: sun and moon positions, the moon's phase, seasons and festivities.
// Everything is computed in the browser from the date and Kugo's position: no services, no costs.

const DAY = 86400e3;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Day of the year (1..366) of a UTC timestamp. */
export const dayOfYear = (t: number) => Math.floor((t - Date.UTC(new Date(t).getUTCFullYear(), 0, 1)) / DAY) + 1;

/** Sun declination (degrees), simple approximation. */
export const sunDeclination = (t: number) => 23.44 * Math.sin(rad((360 / 365) * (dayOfYear(t) - 81)));

/**
 * Sunrise / sunset (UTC ms) around time `t` at a place, when the weather service didn't give them.
 * Polar day: rise = set = null and `polar` = 'day'; polar night: 'night'.
 */
export function sunTimes(t: number, lat: number, lon: number) {
  const noon = Math.floor((t + (lon / 15) * 3600e3) / DAY) * DAY + 12 * 3600e3 - (lon / 15) * 3600e3; // local solar noon, UTC
  const cosW = (Math.sin(rad(-0.83)) - Math.sin(rad(lat)) * Math.sin(rad(sunDeclination(t)))) / (Math.cos(rad(lat)) * Math.cos(rad(sunDeclination(t))));
  if (cosW < -1) return { rise: null, set: null, noon, polar: 'day' as const };
  if (cosW > 1) return { rise: null, set: null, noon, polar: 'night' as const };
  const half = (deg(Math.acos(cosW)) / 15) * 3600e3;
  return { rise: noon - half, set: noon + half, noon, polar: null };
}

/**
 * Compass direction (degrees from north) of something crossing the sky, at fraction f (0 = rising, 1 = setting)
 * of its arc, for a body with declination `dec` seen from latitude `lat`. North of the tropics it passes south.
 */
export function arcAzimuth(f: number, dec: number, lat: number) {
  const c = Math.sin(rad(dec)) / Math.max(0.05, Math.cos(rad(lat)));
  const rise = deg(Math.acos(Math.max(-1, Math.min(1, c)))); // azimuth of rising, east side
  const viaSouth = lat > dec;
  return viaSouth ? rise + f * (360 - 2 * rise) : (rise - f * 2 * rise + 360) % 360;
}

/** Highest angle of the sun above the horizon today (degrees). */
export const sunNoonElevation = (t: number, lat: number) => Math.max(2, 90 - Math.abs(lat - sunDeclination(t)));

/** Moon phase: 0 = new moon, 0.25 = first quarter, 0.5 = full moon, 0.75 = last quarter. */
export function moonPhase(t: number) {
  const ref = Date.UTC(2000, 0, 6, 18, 14); // a known new moon
  const p = ((t - ref) / DAY / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
}

/**
 * Where the moon is: fraction 0..1 of its arc above the horizon (null when it's down) and its highest angle.
 * The moon crosses the sky ~50 minutes later every day: about with the sun at new moon, at midnight when full.
 */
export function moonArc(t: number, lat: number, lon: number) {
  const p = moonPhase(t);
  const solarNoon = Math.floor((t + (lon / 15) * 3600e3) / DAY) * DAY + 12 * 3600e3 - (lon / 15) * 3600e3;
  const halfUp = 6.2 * 3600e3;
  for (const dd of [-1, 0, 1]) {
    const transit = solarNoon + dd * DAY + p * 24.84 * 3600e3;
    const f = (t - (transit - halfUp)) / (2 * halfUp);
    if (f > 0 && f < 1) {
      const dec = sunDeclination(t) * Math.cos(2 * Math.PI * p); // full moon sits opposite the sun
      return { f, elev: Math.max(4, 90 - Math.abs(lat - dec)), phase: p, dec };
    }
  }
  return { f: null, elev: 0, phase: p, dec: 0 };
}

// ───────── festivities ─────────
/** Western Easter Sunday (UTC ms). */
function easterWest(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day);
}
/** Orthodox Easter Sunday (UTC ms, Gregorian date). */
function easterOrthodox(y: number) {
  const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31), day = ((d + e + 114) % 31) + 1;
  return Date.UTC(y, month - 1, day) + (y >= 2100 ? 14 : 13) * DAY; // Julian → Gregorian gap grows to 14 days in March 2100
}
const ORTHODOX = new Set(['GR', 'CY', 'RU', 'UA', 'BY', 'RS', 'BG', 'RO', 'MK', 'ME', 'GE', 'MD']);
// Moving festivals, 2026–2100, worked out astronomically (new / full moons, sun entering the sidereal signs):
// four digits MMDD per year starting with 2026. Lunar New Year: first new moon on or after 21 January (China time).
// Diwali: the new moon after the sun enters sidereal Libra, on the evening it's in effect (India time).
// Holi: the full moon before the sun-in-Pisces new moon (colours on that day and the next).
const FIRST_YEAR = 2026;
const LUNAR_NY_DATES = '021702060126021302030123021101310219020801280215020401240212020101220210013002170206012602140202012302110201021902080128021502040124021202020121020901290217020501260214020301230211013102190207012702150205012402120202012202090129021702060126021402030124021001300218020701270215020501250212020101210209';
const DIWALI_DATES = '110810291017110510261114110210221110103010191107102711151104102411121101102011081029101811051026111411021022110910301020110710271115110410231111103110211108102910181106102511131102102211091030102011081027111511041024111110311021110910281116110510251112110210221110103010191107102711141103102411121101';
const HOLI_DATES = '030303220311022803190309032703160305032403120302032103100328031803070325031403030322031203300319030803270315030403230313030203210310032903170306032503140303032203120331031903080326031603040323031303030320030903280317030603250314030403220311033003190307032603160305032303130302032103090328031703070326';
const fromTable = (table: string, y: number) => {
  const i = (y - FIRST_YEAR) * 4;
  return i >= 0 && i + 4 <= table.length ? `${table.slice(i, i + 2)}-${table.slice(i + 2, i + 4)}` : undefined;
};
const NATIONAL: Record<string, string> = {
  IT: '06-02', FR: '07-14', US: '07-04', CA: '07-01', CH: '08-01', DE: '10-03', ES: '10-12', PT: '06-10', AT: '10-26', BE: '07-21',
  PL: '11-11', CZ: '10-28', SK: '09-01', HU: '08-20', SI: '06-25', HR: '05-30', GR: '03-25', TR: '10-29', MX: '09-16', BR: '09-07',
  AR: '07-09', CN: '10-01', IN: '08-15', NO: '05-17', SE: '06-06', DK: '06-05', FI: '12-06', RO: '12-01', BG: '03-03', UA: '08-24',
  RS: '02-15', ZA: '04-27', KE: '12-12', IE: '03-17', NL: '04-27', LT: '02-16', LV: '11-18', EE: '02-24', IS: '06-17', LU: '06-23',
  KR: '08-15', JP: '02-11', PE: '07-28', CL: '09-18', CO: '07-20', EG: '07-23', MA: '07-30', IL: '05-14', AU: '01-26', NZ: '02-06',
};
const CARNIVAL = new Set(['IT', 'BR', 'DE', 'ES', 'BE', 'HR', 'SI', 'PT', 'MX', 'CO', 'AT', 'CH', 'BO', 'UY', 'TT', 'AR', 'FR', 'LU', 'NL']);
/** The animals of the Chinese zodiac, starting from the year of the rat (2020). */
const ZODIAC = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig'];

export type Particles = 'show' | 'fireworks' | 'confetti' | 'hearts' | 'petals' | 'leaves' | 'bats' | 'colors';
export interface Fest { props: string[]; captions: string[]; particles: Particles[]; hat?: string; name?: string }

/**
 * What's being celebrated (or what season it is) where Kugo is. `local` = his local time (UTC fields),
 * `biome` decides whether seasonal plants fit.
 */
export function festivities(local: Date, cc: string, lat: number, country: string): Fest {
  const y = local.getUTCFullYear(), m = local.getUTCMonth() + 1, d = local.getUTCDate();
  const md = `${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const today = Date.UTC(y, m - 1, d);
  const within = (date: number, before: number, after: number) => today >= date - before * DAY && today <= date + after * DAY;
  const at = (mmdd: string | undefined, yy = y) => (mmdd ? Date.UTC(yy, Number(mmdd.slice(0, 2)) - 1, Number(mmdd.slice(3))) : NaN);
  const south = lat < 0;
  const out: Fest = { props: [], captions: [], particles: [] };
  const add = (f: Partial<Fest>) => {
    out.props.push(...(f.props ?? []));
    out.captions.push(...(f.captions ?? []));
    out.particles.push(...(f.particles ?? []));
    if (f.hat && !out.hat) out.hat = f.hat;
    if (f.name && !out.name) out.name = f.name;
  };

  // ── days ──
  if (md === '12-31' || md === '01-01') add({ name: 'New Year', hat: 'partyhat', particles: ['show', 'confetti'], captions: md === '12-31' ? ['last waddle of the year!', `new year's eve in ${country}!`] : [`happy new year from ${country}!`, 'new year, new cities'] });
  if (m === 12 && d >= 20 && d <= 26) add({ name: 'Christmas', hat: 'santahat', props: ['gift', 'gift', 'candycane'], captions: d >= 24 ? [`merry Christmas from ${country}!`, 'did Santa bring bread?'] : ['jingle waddle, jingle waddle', 'Christmas is coming!'] });
  if ((m === 12 && d >= 1) || (m === 1 && d <= 6)) add({ props: ['xmastree', 'xmastree', 'gift', 'candycane'], captions: ['festive season!', 'twinkly lights everywhere'] });
  if (md === '02-13' || md === '02-14') add({ name: "Valentine's Day", props: ['rose', 'rose'], particles: ['hearts'], captions: ["happy Valentine's day!", 'love is in the air (and so am I, sometimes)'] });
  if (md === '03-17' && ['IE', 'GB', 'US', 'CA', 'AU', 'NZ'].includes(cc)) add({ name: "St Patrick's Day", hat: 'greenhat', props: ['shamrock', 'shamrock'], captions: ["happy St Patrick's day!", 'feeling lucky today'] });
  if (md === '11-30') add({ name: "Kugo's travel-versary", hat: 'partyhat', particles: ['confetti'], captions: ['happy travel-versary to me!', 'another year on the road!'] });
  if (m === 10 && d >= 25 || md === '11-01') add({ name: 'Halloween', hat: md === '10-31' ? 'witchhat' : undefined, props: ['jackolantern', 'jackolantern', 'pumpkin'], particles: ['bats'], captions: ['spooky season!', 'boo! did I scare you?'] });
  if ((md === '11-01' || md === '11-02') && cc === 'MX') add({ name: 'Día de Muertos', props: ['marigold', 'marigold', 'marigold'], captions: ['Día de Muertos: marigolds everywhere'] });
  if (cc === 'NL' && md === '04-27') add({ name: "King's Day", particles: ['confetti'], captions: ['everything is orange today!'] });
  const nat = NATIONAL[cc];
  if (nat && md === nat) add({ name: 'national day', particles: ['fireworks', 'confetti'], captions: [`happy national day, ${country}!`] });
  // Easter (Good Friday → Easter Monday): calculated for any year, Western or Orthodox
  const easter = ORTHODOX.has(cc) ? easterOrthodox(y) : easterWest(y);
  if (within(easter, 2, 1)) add({ name: 'Easter', hat: 'bunnyears', props: ['egg', 'egg', 'egg', 'rabbit'], captions: ['happy Easter!', 'egg hunt time!'] });
  // Carnival: the 11 days up to Fat Tuesday
  const fatTuesday = easterWest(y) - 47 * DAY;
  if (CARNIVAL.has(cc) && within(fatTuesday, 11, 0)) add({ name: 'Carnival', hat: 'mask', props: ['mask', 'mask'], particles: ['confetti'], captions: cc === 'IT' ? ["carnevale! Venice would be proud", 'a duck in disguise'] : ['carnival time!', 'a duck in disguise'] });
  // Lunar New Year (the eve → a week)
  if (within(at(fromTable(LUNAR_NY_DATES, y)), 1, 6)) { // celebrated everywhere Kugo goes
    const animal = ZODIAC[(((y - 2020) % 12) + 12) % 12];
    add({
      name: 'Lunar New Year',
      props: ['lantern', 'lantern', 'firecracker', `z${animal}`, `z${animal}`, `z${animal}`],
      particles: ['show'],
      captions: ['happy lunar new year!', 'red lanterns everywhere', `year of the ${animal}!`, `the ${animal} says hi`, `${animal} decorations everywhere`, `a lucky year of the ${animal} to you`],
    });
  }
  // Diwali, Holi
  if (['IN', 'NP', 'LK', 'SG', 'MY'].includes(cc) && within(at(fromTable(DIWALI_DATES, y)), 2, 2)) add({ name: 'Diwali', props: ['diya', 'diya', 'diya'], particles: ['fireworks'], captions: ['happy Diwali!', 'festival of lights'] });
  if (['IN', 'NP'].includes(cc) && within(at(fromTable(HOLI_DATES, y)), 0, 1)) add({ name: 'Holi', particles: ['colors'], captions: ['happy Holi! so many colours'] });
  // Oktoberfest (3rd Saturday of September → first Sunday of October, roughly)
  if (cc === 'DE' && ((m === 9 && d >= 19) || (m === 10 && d <= 4))) add({ name: 'Oktoberfest', props: ['beer', 'pretzel', 'beer'], captions: ["O'zapft is!", 'pretzel o\'clock'] });

  // ── seasons ──
  const season = south ? ['summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter', 'winter', 'winter', 'spring', 'spring', 'spring', 'summer'][m - 1] : ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][m - 1];
  if (['JP', 'KR', 'CN', 'TW'].includes(cc) && ((m === 3 && d >= 20) || (m === 4 && d <= 15))) add({ props: ['sakura', 'sakura', 'sakura'], particles: ['petals'], captions: ['cherry blossom season!', 'pink petals everywhere'] });
  if (cc === 'NL' && m === 4) add({ props: ['tulip', 'tulip', 'tulip'], captions: ['tulip time!'] });
  if (season === 'autumn') add({ props: ['mushroom', 'appletree', 'pumpkin'], particles: ['leaves'], captions: ['crunchy leaves!', 'autumn colours'] });
  if (season === 'spring') add({ props: ['butterfly', 'flower', 'flower'], captions: ['spring is here!'] });
  if (season === 'summer') add({ props: ['icecream', 'sunflower'], captions: ['summer holidays!'] });
  if (season === 'winter') add({ props: ['snowman'], captions: ['winter waddle'] });
  return out;
}
