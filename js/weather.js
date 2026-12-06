// 真实天气（Open-Meteo，免费、无需密钥）+ 演示用的模拟天气
export const CITY = { name: 'London', lat: 51.5074, lon: -0.1278 };

export const KIND_LABEL = { clear: 'clear', cloudy: 'partly cloudy', overcast: 'overcast', fog: 'fog', rain: 'rain', snow: 'snow', thunder: 'thunderstorm' };
export function codeToKind(c) {
  if (c <= 1) return 'clear'; if (c === 2) return 'cloudy'; if (c === 3) return 'overcast';
  if (c === 45 || c === 48) return 'fog'; if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'thunder'; return 'rain';
}

// 历史天气（Open-Meteo Archive，约 5 天延迟），用来回溯更早的日子
async function fetchArchive(city, start, end) {
  const url = `https://archive-api.open-meteo.com/v1/archive?latitude=${city.lat}&longitude=${city.lon}&start_date=${start}&end_date=${end}`
    + '&hourly=temperature_2m,relative_humidity_2m'
    + '&daily=sunrise,sunset,sunshine_duration,precipitation_sum,shortwave_radiation_sum,temperature_2m_min,temperature_2m_max&timezone=auto';
  const r = await fetch(url); if (!r.ok) throw new Error('archive ' + r.status);
  const j = await r.json(); const H = j.hourly, D = j.daily;
  return D.time.map((date, i) => {
    const idx = []; for (let k = 0; k < H.time.length; k++) if (H.time[k].startsWith(date)) idx.push(k);
    const hum = idx.reduce((s, k) => s + (H.relative_humidity_2m[k] ?? 0), 0) / Math.max(1, idx.length);
    const frostH = idx.filter((k) => H.temperature_2m[k] != null && H.temperature_2m[k] < 1).length;
    // 档案里没有紫外线指数，用当天短波辐射总量换算（夏天约 8，冬天约 1）
    const rad = D.shortwave_radiation_sum[i] ?? 0;
    return { date, rainMM: D.precipitation_sum[i] ?? 0, humid: hum, sunH: (D.sunshine_duration[i] ?? 0) / 3600, uvMax: Math.min(9, rad / 3), frostH, tmin: D.temperature_2m_min[i], tmax: D.temperature_2m_max[i], sunrise: D.sunrise[i], sunset: D.sunset[i] };
  }).filter((d) => d.tmax != null);
}

export async function fetchWeather(city = CITY, since = null) {
  const w = await fetchRecent(city);
  if (!since || w.source !== 'open-meteo') return w;
  const firstRecent = w.days[0].date;
  if (since >= firstRecent) return w;
  try {
    const end = new Date(Date.parse(firstRecent) - 864e5).toISOString().slice(0, 10);
    const old = await fetchArchive(city, since, end);
    w.days = [...old, ...w.days]; w.archiveFrom = since;
  } catch (e) { console.warn('archive failed', e); w.archiveError = true; }
  return w;
}

async function fetchRecent(city = CITY) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}`
    + '&current=temperature_2m,relative_humidity_2m,precipitation,rain,snowfall,cloud_cover,weather_code,wind_speed_10m,wind_direction_10m,is_day'
    + '&hourly=temperature_2m,relative_humidity_2m,precipitation,uv_index'
    + '&daily=sunrise,sunset,uv_index_max,sunshine_duration,precipitation_sum,temperature_2m_min,temperature_2m_max'
    + '&past_days=92&forecast_days=1&timezone=auto';
  try {
    const r = await fetch(url); if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const H = j.hourly, D = j.daily;
    const days = D.time.map((date, i) => {
      const idx = H.time.map((t, k) => (t.startsWith(date) ? k : -1)).filter((k) => k >= 0);
      const hum = idx.reduce((s, k) => s + (H.relative_humidity_2m[k] ?? 0), 0) / Math.max(1, idx.length);
      const frostH = idx.filter((k) => H.temperature_2m[k] != null && H.temperature_2m[k] < 1).length;
      return { date, rainMM: D.precipitation_sum[i] ?? 0, humid: hum, sunH: (D.sunshine_duration[i] ?? 0) / 3600, uvMax: D.uv_index_max[i] ?? 0, frostH, tmin: D.temperature_2m_min[i], tmax: D.temperature_2m_max[i], sunrise: D.sunrise[i], sunset: D.sunset[i] };
    });
    const c = j.current;
    const result = {
      source: 'open-meteo', city: city.name, tz: j.timezone,
      current: { time: c.time, temp: c.temperature_2m, humid: c.relative_humidity_2m, precip: c.precipitation, snow: c.snowfall, cloud: c.cloud_cover / 100, kind: codeToKind(c.weather_code), wind: c.wind_speed_10m, windDir: c.wind_direction_10m ?? 240, isDay: !!c.is_day },
      days, today: days[days.length - 1],
    };
    try { localStorage.setItem('garden-weather-' + city.name, JSON.stringify(result)); } catch {}
    return result;
  } catch (e) {
    console.warn('weather offline, using fallback', e);
    try {
      const last = JSON.parse(localStorage.getItem('garden-weather-' + city.name));
      if (last?.source === 'open-meteo' && last.today?.date && last.current?.time && last.days?.length) return { ...last, source: 'cached' };
    } catch {}
    return fallbackWeather();
  }
}

// 离线时：用伦敦式的“平均天气”编一段历史，保证展品仍会慢慢变老
function fallbackWeather() {
  const days = []; const now = new Date();
  for (let i = 14; i >= 0; i--) {
    const d = new Date(now - i * 864e5); const date = d.toISOString().slice(0, 10); const r = Math.sin(i * 1.7) * 0.5 + 0.5;
    days.push({ date, rainMM: r > 0.55 ? r * 8 : 0, humid: 70 + r * 20, sunH: (1 - r) * 5, uvMax: 2 + (1 - r) * 2, frostH: 0, tmin: 6, tmax: 12, sunrise: `${date}T07:30`, sunset: `${date}T16:30` });
  }
  const h = now.getHours();
  return { source: 'fallback', city: CITY.name, current: { time: now.toISOString(), temp: 9, humid: 82, precip: 0, snow: 0, cloud: 0.7, kind: 'overcast', wind: 12, windDir: 240, isDay: h > 7 && h < 17 }, days, today: days[days.length - 1] };
}

// 演示用的预设：只改变此刻的氛围，不写入永久老化
export const PRESETS = {
  cloudy: { kind: 'cloudy', cloud: 0.48, humid: 65, precip: 0, temp: 15, hour: 12, wind: 12 },
  clear: { kind: 'clear', cloud: 0.05, humid: 45, precip: 0, temp: 22, hour: 12.6, wind: 8 },
  overcast: { kind: 'overcast', cloud: 0.95, humid: 75, precip: 0, temp: 11, hour: 13, wind: 18 },
  rain: { kind: 'rain', cloud: 1, humid: 96, precip: 3, temp: 10, hour: 12, wind: 24 },
  fog: { kind: 'fog', cloud: 0.9, humid: 99, precip: 0, temp: 6, hour: 10.5, wind: 3 },
  snow: { kind: 'snow', cloud: 0.95, humid: 90, precip: 1, snow: 1, temp: -2, hour: 11, wind: 14 },
  thunder: { kind: 'thunder', cloud: 1, humid: 95, precip: 8, temp: 17, hour: 13.5, wind: 48 },
  night: { kind: 'clear', cloud: 0.2, humid: 70, precip: 0, temp: 7, hour: 22.5, wind: 6 },
};

// 0 = 夜, 1 = 正午；以及太阳高度带来的光色（早晚偏金粉）
export function daylight(hour, sunrise = 7.5, sunset = 16.5) {
  if (hour <= sunrise - 0.5 || hour >= sunset + 0.5) return { day: 0, golden: 0 };
  const t = (hour - sunrise) / (sunset - sunrise); const day = Math.max(0, Math.min(1, Math.sin(Math.max(0, Math.min(1, t)) * Math.PI) * 1.3 + 0.15));
  const golden = Math.max(0, 1 - Math.min(Math.abs(hour - sunrise), Math.abs(hour - sunset)) / 1.6);
  return { day: hour < sunrise || hour > sunset ? 0.15 : day, golden };
}
export const hourOf = (iso) => { const m = /T(\d\d):(\d\d)/.exec(iso || ''); return m ? +m[1] + +m[2] / 60 : 12; };
