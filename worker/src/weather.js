// Weather and daylight where the traveler is, for the live cam on the site. The Worker asks Open-Meteo
// (free, no account; weather data by Open-Meteo.com, CC BY 4.0) at most once per 30 minutes per area
// and shares the answer with every visitor, so browsers never contact a weather service themselves.
const cache = new Map(); // "lat,lon" (rounded to 0.25°) → { at, data, pending }
const FRESH = 30 * 60e3;

async function fetchWeather(lat, lon) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,weather_code,wind_speed_10m,is_day,cloud_cover,precipitation' +
    '&daily=sunrise,sunset&timezone=auto&forecast_days=1&timeformat=unixtime';
  const r = await fetch(url, { headers: { 'User-Agent': 'Vitrua.top Kugo cam (https://vitrua.top)' }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`open-meteo ${r.status}`);
  const d = await r.json();
  const c = d.current ?? {};
  return {
    temp: c.temperature_2m ?? null, // °C
    code: c.weather_code ?? 0, // WMO weather code
    wind: c.wind_speed_10m ?? 0, // km/h
    cloud: c.cloud_cover ?? 0, // %
    precip: c.precipitation ?? 0, // mm
    isDay: c.is_day === 1,
    sunrise: d.daily?.sunrise?.[0] ? d.daily.sunrise[0] * 1000 : null,
    sunset: d.daily?.sunset?.[0] ? d.daily.sunset[0] * 1000 : null,
    elevation: d.elevation ?? 0, // m
    utcOffset: d.utc_offset_seconds ?? 0, // s, local time = UTC + this
    at: (c.time ?? Date.now() / 1000) * 1000,
  };
}

/**
 * Cached weather for a position, or null. Refreshes in the background (ctx.waitUntil) when stale; only the
 * very first request for an area waits (up to 1.5 s) for an answer.
 */
export async function weatherFor(lat, lon, ctx) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const rl = Math.round(lat * 4) / 4, rn = Math.round(lon * 4) / 4;
  const key = `${rl},${rn}`;
  let c = cache.get(key);
  if (!c) cache.set(key, (c = { at: 0, data: null, pending: null }));
  if (Date.now() - c.at > FRESH && !c.pending) {
    c.pending = fetchWeather(rl, rn)
      .then((data) => Object.assign(c, { data, at: Date.now(), dataAt: Date.now() }))
      .catch((e) => {
        console.warn('weather', e.message);
        c.at = Date.now() - FRESH + 5 * 60e3; // try again in 5 minutes
      })
      .finally(() => (c.pending = null));
    if (ctx) ctx.waitUntil(c.pending);
  }
  if (!c.data && c.pending) await Promise.race([c.pending, new Promise((r) => setTimeout(r, 1500))]);
  if (cache.size > 200) for (const k of [...cache.keys()].slice(0, 100)) if (k !== key) cache.delete(k);
  // if Open-Meteo stops answering, old weather is dropped after 3 hours (the cam then just shows the time of day)
  return c.data && Date.now() - c.dataAt < 3 * 3600e3 ? c.data : null;
}
