// Famous places with their own emojis, on top of the generic landmark rules (any tower is 🗼,
// any castle 🏰): the Statue of Liberty is 🗽, Akihabara is full of 🎮, Vegas of 🎰.
//
// Three kinds:
// - point: one emoji at the spot, always shown, at every zoom (the box is just "around here")
// - district: share `p` of the land cells inside the box show one of the emojis; when the box
//   is smaller than a cell, the cell at its centre shows one, so it never disappears
// - `months`: only in those months (1–12), e.g. Oktoberfest
// Boxes are [west, south, east, north] in degrees.
export interface Hotspot {
  name: string;
  box: [number, number, number, number];
  emojis: string[];
  /** share of land cells inside the box that show one (districts) */
  p?: number;
  /** a single landmark: only the centre cell, and it wins over a POI there */
  point?: boolean;
  /** may sit on water (gondolas, the mist at Niagara) */
  water?: boolean;
  months?: number[];
}

/** A landmark at a point: a box of ±~60 m around it. */
const at = (name: string, lat: number, lon: number, emoji: string, extra: Partial<Hotspot> = {}): Hotspot => ({
  name, box: [lon - 0.0008, lat - 0.0005, lon + 0.0008, lat + 0.0005], emojis: [emoji], point: true, ...extra,
});

const GEMS = ['💎', '💍', '💎', '💰', '🪙'];
const CASINO = ['🎰', '🎲', '🎰', '🃏', '♠️', '💰'];

export const HOTSPOTS: Hotspot[] = [
  // ---- Diamonds and gold
  { name: 'Diamond District, New York', box: [-73.9822, 40.7561, -73.9789, 40.7584], emojis: GEMS, p: 0.6 },
  { name: 'Antwerp diamond quarter', box: [4.4175, 51.2155, 4.4225, 51.2185], emojis: GEMS, p: 0.6 },
  { name: 'Hatton Garden, London', box: [-0.1105, 51.5182, -0.1072, 51.5228], emojis: GEMS, p: 0.5 },
  { name: 'Israel Diamond Exchange, Ramat Gan', box: [34.7995, 32.0815, 34.8045, 32.0855], emojis: GEMS, p: 0.6 },
  { name: 'Bharat Diamond Bourse, Mumbai', box: [72.8625, 19.0625, 72.8685, 19.0675], emojis: GEMS, p: 0.6 },
  { name: 'Gold Souk, Dubai', box: [55.2955, 25.268, 55.2995, 25.2715], emojis: ['🪙', '💍', '💰', '🪙'], p: 0.6 },
  { name: 'Jewelry District, Los Angeles', box: [-118.2565, 34.0455, -118.251, 34.0495], emojis: GEMS, p: 0.5 },

  // ---- Casinos
  { name: 'Las Vegas Strip', box: [-115.18, 36.085, -115.158, 36.147], emojis: CASINO, p: 0.3 },
  { name: 'Fremont Street, Las Vegas', box: [-115.1475, 36.168, -115.1385, 36.1725], emojis: CASINO, p: 0.4 },
  { name: 'Downtown Reno', box: [-119.8165, 39.5245, -119.809, 39.532], emojis: CASINO, p: 0.3 },
  { name: 'Atlantic City Boardwalk', box: [-74.45, 39.35, -74.41, 39.365], emojis: CASINO, p: 0.25 },
  { name: 'Cotai, Macau', box: [113.558, 22.135, 113.576, 22.153], emojis: CASINO, p: 0.3 },
  { name: 'Macau peninsula casinos', box: [113.54, 22.184, 113.553, 22.194], emojis: CASINO, p: 0.3 },
  { name: 'Casino de Monte-Carlo', box: [7.426, 43.7375, 7.431, 43.741], emojis: CASINO, p: 0.5 },
  { name: 'Marina Bay Sands, Singapore', box: [103.858, 1.281, 103.862, 1.285], emojis: CASINO, p: 0.4 },

  // ---- North America
  at('Statue of Liberty', 40.6892, -74.0445, '🗽'),
  { name: 'Wall Street, New York', box: [-74.0125, 40.7045, -74.0075, 40.7075], emojis: ['💹', '💵', '📈', '🏦', '💼'], p: 0.5 },
  { name: 'Broadway theatres, New York', box: [-73.989, 40.7565, -73.9835, 40.761], emojis: ['🎭', '🎟️', '🎭', '🎶'], p: 0.35 },
  { name: 'Hollywood Walk of Fame', box: [-118.345, 34.0995, -118.325, 34.103], emojis: ['⭐', '🌟', '🎬', '⭐'], p: 0.5 },
  at('Hollywood Sign', 34.1341, -118.3215, '🎬'),
  at('Santa Monica Pier', 34.0094, -118.4973, '🎡', { water: true }),
  { name: 'Venice Beach, Los Angeles', box: [-118.4755, 33.983, -118.47, 33.991], emojis: ['🛹', '🏄', '🛼', '🌴'], p: 0.3 },
  at('Alcatraz', 37.8267, -122.423, '⛓️'),
  { name: 'San Francisco cable cars', box: [-122.4085, 37.785, -122.4065, 37.806], emojis: ['🚋'], p: 0.25 },
  at('Cloud Gate ("the Bean"), Chicago', 41.8827, -87.6233, '🫘'),
  { name: 'French Quarter, New Orleans', box: [-90.07, 29.953, -90.058, 29.962], emojis: ['🎷', '🎺', '⚜️', '🎷', '🦪'], p: 0.25 },
  { name: 'Lower Broadway, Nashville', box: [-86.781, 36.159, -86.774, 36.163], emojis: ['🎸', '🤠', '🎸', '🎻'], p: 0.4 },
  at('Pike Place Market, Seattle', 47.6097, -122.3422, '🐟'),
  at('White House, Washington', 38.8977, -77.0365, '🦅'),
  at('Magic Kingdom, Florida', 28.4177, -81.5812, '🏰'),
  at('Disneyland, Anaheim', 33.8121, -117.919, '🏰'),
  at('Kennedy Space Center, Launch Complex 39A', 28.6082, -80.6041, '🚀'),
  at('Johnson Space Center, Houston', 29.559, -95.09, '🧑‍🚀'),
  at('Niagara Falls', 43.0799, -79.0747, '🌈', { water: true }),
  { name: 'Waikiki, Honolulu', box: [-157.835, 21.27, -157.82, 21.285], emojis: ['🏄', '🌺', '🏄', '🍍'], p: 0.25, water: true },

  // ---- Latin America
  at('Christ the Redeemer, Rio', -22.9519, -43.2105, '✝️'),
  { name: 'Copacabana, Rio', box: [-43.19, -22.985, -43.17, -22.965], emojis: ['🏐', '🏖️', '🥥', '🏐'], p: 0.25 },
  { name: 'Sambadrome, Rio', box: [-43.198, -22.913, -43.194, -22.909], emojis: ['💃', '🥁', '🎊', '🪇'], p: 0.6 },
  { name: 'La Boca, Buenos Aires', box: [-58.367, -34.64, -58.36, -34.634], emojis: ['💃', '🎨', '🕺'], p: 0.35 },
  at('Machu Picchu', -13.1631, -72.545, '🦙'),

  // ---- Europe
  at('London Eye', 51.5033, -0.1196, '🎡'),
  at('Big Ben', 51.5007, -0.1246, '🕰️'),
  at('Buckingham Palace guards', 51.501, -0.141, '💂'),
  at('The Cavern Club, Liverpool', 53.4064, -2.9877, '🎸'),
  { name: 'Temple Bar, Dublin', box: [-6.2675, 53.344, -6.261, 53.346], emojis: ['🍺', '☘️', '🎻', '🍺'], p: 0.4 },
  at('Eiffel Tower', 48.8584, 2.2945, '🗼'),
  { name: 'Montmartre, Paris', box: [2.336, 48.882, 2.346, 48.889], emojis: ['🎨', '🖌️', '🎨', '🥖'], p: 0.15 },
  at('Colosseum, Rome', 41.8902, 12.4922, '🏟️'),
  at('Trevi Fountain, Rome', 41.9009, 12.4833, '⛲'),
  { name: 'Venice canals', box: [12.315, 45.425, 12.345, 45.445], emojis: ['🛶', '🎭', '🛶'], p: 0.12, water: true },
  at('Acropolis, Athens', 37.9715, 23.7257, '🏛️'),
  at('Park Güell, Barcelona', 41.4145, 2.1527, '🦎'),
  at('Las Ventas bullring, Madrid', 40.432, -3.6634, '🐂'),
  { name: 'Running of the bulls, Pamplona', box: [-1.648, 42.815, -1.638, 42.82], emojis: ['🐂', '🐃', '🐂'], p: 0.3, months: [7] },
  { name: 'Alfama trams, Lisbon', box: [-9.14, 38.709, -9.128, 38.716], emojis: ['🚋'], p: 0.15 },
  { name: 'Amsterdam canal ring', box: [4.88, 52.36, 4.91, 52.38], emojis: ['🚲', '🚲', '🌷'], p: 0.08 },
  { name: 'East Side Gallery, Berlin', box: [13.437, 52.503, 13.446, 52.506], emojis: ['🧱', '🎨', '🧱'], p: 0.5 },
  { name: 'Oktoberfest, Munich', box: [11.545, 48.128, 11.552, 48.135], emojis: ['🍺', '🥨', '🎡', '🍺'], p: 0.6, months: [9, 10] },
  { name: 'Vienna concert halls', box: [16.366, 48.2, 16.375, 48.206], emojis: ['🎻', '🎼', '🎹'], p: 0.2 },
  at('ABBA The Museum, Stockholm', 59.325, 18.0961, '🪩'),
  at('Santa Claus Village, Rovaniemi', 66.5436, 25.8473, '🎅'),
  { name: 'Arbat Street, Moscow', box: [37.587, 55.749, 37.598, 55.753], emojis: ['🪆', '🪆', '🎨'], p: 0.35 },
  at('Mariinsky Theatre, St Petersburg', 59.9257, 30.296, '🩰'),
  { name: 'Grand Bazaar, Istanbul', box: [28.966, 41.009, 28.971, 41.012], emojis: ['🧿', '🪔', '🧶', '🫖'], p: 0.6 },

  // ---- Africa and the Middle East
  { name: 'Jemaa el-Fnaa, Marrakech', box: [-7.991, 31.624, -7.987, 31.627], emojis: ['🐍', '🪈', '🫖', '🐒'], p: 0.6 },
  at('Boulders Beach penguins, Cape Town', -34.197, 18.451, '🐧'),
  at('Kaaba, Mecca', 21.4225, 39.8262, '🕋'),
  at('Western Wall, Jerusalem', 31.7767, 35.2345, '🕍'),

  // ---- Asia
  at('Tokyo Tower', 35.6586, 139.7454, '🗼'),
  { name: 'Akihabara, Tokyo', box: [139.769, 35.696, 139.776, 35.703], emojis: ['🎮', '🕹️', '🤖', '📺', '👾'], p: 0.35 },
  at('Shibuya Crossing, Tokyo', 35.6595, 139.7005, '🚦'),
  { name: 'Harajuku, Tokyo', box: [139.701, 35.668, 139.707, 35.673], emojis: ['🎀', '🛍️', '🍭', '🎀'], p: 0.3 },
  at('Toyosu Fish Market, Tokyo', 35.6455, 139.785, '🐟'),
  { name: 'Fushimi Inari, Kyoto', box: [135.77, 34.963, 135.78, 34.97], emojis: ['⛩️'], p: 0.5 },
  { name: 'Gion, Kyoto', box: [135.772, 35.001, 135.779, 35.006], emojis: ['👘', '🏮', '🍵'], p: 0.3 },
  { name: 'Arashiyama bamboo grove, Kyoto', box: [135.6705, 35.0165, 135.6745, 35.0185], emojis: ['🎋'], p: 0.8 },
  { name: 'Nara deer park', box: [135.835, 34.681, 135.848, 34.689], emojis: ['🦌'], p: 0.15 },
  { name: 'Great Wall at Badaling', box: [116.005, 40.35, 116.025, 40.365], emojis: ['🧱'], p: 0.35 },
  { name: 'Forbidden City, Beijing', box: [116.391, 39.913, 116.402, 39.924], emojis: ['🏯', '🏮', '🐉'], p: 0.15 },
  at('Giant Panda Base, Chengdu', 30.733, 104.146, '🐼'),
  at('Oriental Pearl Tower, Shanghai', 31.2397, 121.4998, '🗼'),
  at('Victoria Peak Tram, Hong Kong', 22.2712, 114.1497, '🚞'),
  { name: 'Gangnam, Seoul', box: [127.025, 37.495, 127.035, 37.505], emojis: ['🎤', '💃', '🎤'], p: 0.05 },
  { name: 'Khao San Road, Bangkok', box: [100.495, 13.7575, 100.5, 13.76], emojis: ['🍻', '🎒', '🍜'], p: 0.4 },
  at('Merlion, Singapore', 1.2868, 103.8545, '🦁'),
  { name: 'Gardens by the Bay, Singapore', box: [103.862, 1.279, 103.868, 1.285], emojis: ['🌳', '🌺', '🌳'], p: 0.25 },
  at('Taj Mahal, Agra', 27.1751, 78.0421, '🕌'),
  { name: 'Ghats of Varanasi', box: [83.0, 25.295, 83.015, 25.318], emojis: ['🪔', '🕉️', '🪔'], p: 0.2 },
  { name: 'Film City (Bollywood), Mumbai', box: [72.86, 19.155, 72.88, 19.17], emojis: ['🎬', '💃', '🎥'], p: 0.15 },

  // ---- Oceania
  at('Sydney Opera House', -33.8568, 151.2153, '🎭'),
  { name: 'Bondi Beach, Sydney', box: [151.27, -33.895, 151.282, -33.888], emojis: ['🏄', '🏖️', '🏄'], p: 0.3, water: true },
];

/** Hotspots overlapping a lon/lat box (and active this month). */
export function hotspotsIn(w: number, s: number, e: number, n: number, month = new Date().getMonth() + 1): Hotspot[] {
  return HOTSPOTS.filter(({ box: [x0, y0, x1, y1], months }) => x0 < e && x1 > w && y0 < n && y1 > s && (!months || months.includes(month)));
}

/** Every hotspot emoji with where it appears (for sprite loading and the atlas). */
export const HOTSPOT_EMOJI: [string, string][] = (() => {
  const where = new Map<string, string[]>();
  for (const h of HOTSPOTS) for (const e of new Set(h.emojis)) where.set(e, [...(where.get(e) ?? []), h.name]);
  return [...where].map(([e, names]): [string, string] => [e, names.length > 4 ? `${names.slice(0, 4).join('; ')} and ${names.length - 4} more` : names.join('; ')]);
})();
