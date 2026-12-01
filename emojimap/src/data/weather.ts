// Current weather at the map centre from Open-Meteo (free, no key). Only the map
// centre's rounded coordinates are sent.
export type Sky = 'clear' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

export interface WeatherNow {
  sky: Sky;
  /** 0..1, how heavy the rain/snow/cloud is */
  intensity: number;
  temp: number; // °C
  windSpeed: number; // m/s
  windFrom: number; // degrees
  isDay: boolean;
  cloudCover: number; // %
  snowDepth: number; // m
  code: number; // WMO weather code
}

/** WMO weather code → our sky kinds. */
export function skyOf(code: number): { sky: Sky; intensity: number } {
  if (code >= 95) return { sky: 'storm', intensity: code >= 96 ? 1 : 0.8 };
  if (code >= 85) return { sky: 'snow', intensity: code === 86 ? 0.9 : 0.5 };
  if (code >= 80) return { sky: 'rain', intensity: [0.4, 0.7, 1][code - 80] ?? 0.6 };
  if (code >= 71) return { sky: 'snow', intensity: code === 77 ? 0.3 : [0.35, 0.6, 1][Math.floor((code - 71) / 2)] ?? 0.6 };
  if (code >= 61) return { sky: 'rain', intensity: [0.35, 0.6, 1][Math.floor((code - 61) / 2)] ?? 0.6 };
  if (code >= 51) return { sky: 'drizzle', intensity: 0.3 };
  if (code >= 45) return { sky: 'fog', intensity: 0.8 };
  if (code >= 2) return { sky: 'cloudy', intensity: code === 3 ? 1 : 0.5 };
  return { sky: 'clear', intensity: 0 };
}

export async function fetchWeather(lat: number, lon: number): Promise<WeatherNow> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}` +
    '&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m,is_day,cloud_cover,snow_depth&wind_speed_unit=ms';
  const res = await fetch(url);
  if (!res.ok) throw new Error(`weather ${res.status}`);
  const c = (await res.json()).current;
  const { sky, intensity } = skyOf(c.weather_code);
  return {
    sky,
    intensity,
    temp: c.temperature_2m,
    windSpeed: c.wind_speed_10m,
    windFrom: c.wind_direction_10m,
    isDay: c.is_day === 1,
    cloudCover: c.cloud_cover ?? 0,
    snowDepth: c.snow_depth ?? 0,
    code: c.weather_code,
  };
}

export const SKY_EMOJI: Record<Sky, [string, string]> = {
  // [day, night]
  clear: ['☀️', '🌙'],
  cloudy: ['⛅', '☁️'],
  fog: ['🌫️', '🌫️'],
  drizzle: ['🌦️', '🌧️'],
  rain: ['🌧️', '🌧️'],
  snow: ['🌨️', '🌨️'],
  storm: ['⛈️', '⛈️'],
};
