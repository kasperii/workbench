// Rough climate, season and day/night for a place. Cheap, deterministic, no data files.
import { inRegion } from './habitat';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Climate = 'desert' | 'tropical' | 'polar' | 'temperate';

/** Meteorological season; the tropics count as summer all year. */
export function seasonAt(lat: number, date = new Date()): Season {
  if (Math.abs(lat) < 23.5) return 'summer';
  let m = date.getUTCMonth();
  if (lat < 0) m = (m + 6) % 12;
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}

export function climateAt(lon: number, lat: number): Climate {
  if (inRegion('desert', lon, lat)) return 'desert';
  if (Math.abs(lat) < 23.5) return 'tropical';
  if (Math.abs(lat) > 66) return 'polar';
  return 'temperate';
}

/** Night by local solar time (no time zones needed): roughly 06:30–19:00 is day. */
export function isNightAt(lon: number, date = new Date()): boolean {
  const h = (date.getUTCHours() + date.getUTCMinutes() / 60 + lon / 15 + 48) % 24;
  return h < 6.5 || h > 19;
}
