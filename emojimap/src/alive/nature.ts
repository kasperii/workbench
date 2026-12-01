// Nature that depends on place, season and weather: cherry blossom in Japanese parks in
// spring, autumn leaves, bamboo, palms on tropical beaches, cacti only in American
// deserts, snow cover and frozen lakes. Decided per cell when a chunk is drawn, from a
// hash of the cell, so it costs nothing per frame and is stable while you pan.
import { hash } from './animate';
import { climateAt, seasonAt, type Climate, type Season } from './climate';
import { inRegion } from './habitat';

export interface NatureState {
  season: Season | null; // null = from the date
  snow: boolean; // snow on the ground
  /** lake ice: 0 none, 1 edges and small water (≤ −1 °C), 2 frozen over (≤ −4 °C) */
  frozen: number;
  /** Christmas decorations (1 Dec – 6 Jan, or forced in the panel) */
  christmas: boolean;
  /** snowing / snow on the ground, or below 0 °C: the only time trees show bare */
  cold: boolean;
}

/** Ice tint: lakes with this tint don't get waves. */
export const ICE_TINT = '#d6eaf5';

/** 1 Dec – 6 Jan. */
export const isChristmasTime = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);

export interface NatureCtx {
  climate: Climate;
  season: Season;
  snow: boolean;
  frozen: number;
  /** share of broadleaf trees shown bare right now: only when it's freezing or snowy, and 0 where trees stay green */
  bareShare: number;
  cold: boolean;
  /** 'full' where Christmas is widely celebrated, 'city' for lights in shopping streets, '' none */
  christmas: '' | 'full' | 'city';
  maple: boolean;
  blossom: boolean;
  bamboo: boolean;
  tulips: boolean;
  shamrock: boolean;
  lotus: boolean;
  cactus: number; // chance per desert/dry cell
  warmSea: boolean;
  lat: number;
  /** fruit hanging on broadleaf trees here and now (may be empty) */
  fruits: string[];
  /** what grows in the fields here (summer/autumn, or all year in the tropics) */
  crops: string[];
  nordic: boolean;
  /** local dishes that can show up among houses */
  foods: string[];
}

/** Local food by region, most specific first. */
const FOODS: [string[], string[]][] = [
  [['japan'], ['🍣', '🍙', '🍜', '🍱', '🍡', '🍘', '🍢', '🍥']],
  [['korea'], ['🍚', '🍜', '🥘', '🍢']],
  [['china'], ['🥟', '🥠', '🥡', '🍜', '🍚', '🫖', '🥮']],
  [['se_asia'], ['🍜', '🍛', '🍢', '🥭', '🍚', '🥥']],
  [['s_asia'], ['🍛', '🫓', '🫖', '🍚']],
  [['switzerland'], ['🧀', '🫕', '🍫']],
  [['italy'], ['🍕', '🍝', '🍦', '🍷', '☕']],
  [['spain'], ['🥘', '🫒', '🍷', '🥖']],
  [['belgium'], ['🧇', '🍟', '🍫', '🍺']],
  [['netherlands'], ['🧀', '🧇', '🍟']],
  [['ireland_uk'], ['🫖', '🍳', '🥧', '🍟', '🍺']],
  [['nordic'], ['☕', '🥐', '🍪', '🥞', '🦐']],
  [['germany_austria'], ['🥨', '🍺', '🌭', '🥐']],
  [['france'], ['🥐', '🥖', '🧀', '🍷', '🥞']],
  [['greece_turkey'], ['🥙', '🫒', '🍢', '☕']],
  [['middle_east', 'sahara_arabia'], ['🧆', '🥙', '🫓', '☕']],
  [['russia_west', 'n_asia'], ['🥟', '🫖', '🥞', '🥣']],
  [['mexico', 'c_america'], ['🌮', '🌯', '🫔', '🥑', '🌶️']],
  [['n_america'], ['🍔', '🌭', '🍟', '🥧', '🍩', '🥯', '🥞']],
  [['s_america'], ['🥩', '🧉', '🫓', '🍖']],
  [['africa'], ['🍲', '🫓', '🍌', '🥜']],
  [['australia', 'nz'], ['🥧', '🍤', '🍖', '☕']],
  [['europe'], ['🥖', '🧀', '🍺', '🥐']],
];
const foodsAt = (lon: number, lat: number) => FOODS.find(([r]) => at(lon, lat, ...r))?.[1] ?? ['🍞', '🍲', '🍚'];

const at = (lon: number, lat: number, ...regions: string[]) => regions.some((r) => inRegion(r, lon, lat));

/** Tree fruit by region and season: rough, but ripe at about the right time. */
function fruitsAt(lon: number, lat: number, climate: Climate, season: Season): string[] {
  if (climate === 'tropical') return at(lon, lat, 'mexico', 'c_america') ? ['🥭', '🥑', '🍋‍🟩', '🍌'] : ['🥭', '🍌', '🍋‍🟩', '🥥'];
  if (climate === 'desert') return season === 'autumn' || season === 'winter' ? ['🍊', '🍋'] : [];
  if (at(lon, lat, 'nz')) return season === 'summer' || season === 'autumn' ? ['🥝', '🍎', '🥝'] : [];
  if (at(lon, lat, 'mediterranean')) {
    return { winter: ['🍊', '🍋', '🫒'], spring: ['🍊', '🍋'], summer: ['🍑', '🍒', '🍋'], autumn: ['🫒', '🍎', '🍐'] }[season];
  }
  if (at(lon, lat, 'japan', 'china', 'korea')) {
    return { winter: ['🍊'], spring: [], summer: ['🍑', '🍒', '🍑'], autumn: ['🍐', '🍎', '🍊'] }[season];
  }
  return { winter: [], spring: [], summer: ['🍒', '🍐', '🍑'], autumn: ['🍎', '🍏', '🍐', '🍎'] }[season];
}

/** Field crops by region: a few typical ones per part of the world. */
function cropsAt(lon: number, lat: number, season: Season): string[] {
  const autumn = season === 'autumn';
  if (at(lon, lat, 'andes')) return ['🥔', '🥔', '🌽'];
  if (at(lon, lat, 'mexico', 'c_america')) return ['🌽', '🌽', '🌶️', '🫑', '🍅'];
  if (at(lon, lat, 'n_america')) return autumn ? ['🌽', '🎃', '🎃', '🥔'] : ['🌽', '🌽', '🥔', '🍓'];
  if (at(lon, lat, 's_america')) return ['🌽', '🫘', '🫘', '🍍'];
  if (at(lon, lat, 'sahara_arabia')) return ['🍉', '🧅', '🫘'];
  if (at(lon, lat, 'africa')) return ['🌽', '🥜', '🫘', '🍠', '🍉'];
  if (at(lon, lat, 's_asia')) return ['🍆', '🧅', '🌶️', '🫚', '🥒'];
  if (at(lon, lat, 'se_asia')) return ['🍍', '🫚', '🌶️', '🍠', '🥒'];
  if (at(lon, lat, 'japan', 'korea', 'china')) return ['🥬', '🥒', '🍠', '🫛', '🍉', '🫚'];
  if (at(lon, lat, 'australia')) return ['🍉', '🥔', '🌽'];
  if (at(lon, lat, 'mediterranean')) return ['🍅', '🍉', '🍆', '🫑', '🧄', '🥒'];
  if (at(lon, lat, 'nordic')) return autumn ? ['🥔', '🫜', '🥕'] : ['🥔', '🍓', '🫛', '🥔'];
  if (at(lon, lat, 'europe', 'n_asia', 'c_asia')) return autumn ? ['🥔', '🎃', '🥕', '🧅', '🥦'] : ['🥔', '🥬', '🍓', '🫛', '🥦'];
  return ['🥔', '🌽'];
}

export function natureCtx(lon: number, lat: number, st: NatureState): NatureCtx {
  const climate = climateAt(lon, lat);
  return {
    climate,
    season: st.season ?? seasonAt(lat),
    snow: st.snow && climate !== 'tropical' && climate !== 'desert',
    frozen: climate !== 'tropical' && climate !== 'desert' ? st.frozen : 0,
    // Deciduous trees drop leaves where winters are cold: not around the Mediterranean, in
    // Australia/New Zealand or the warm south; fewer bare ones in the mild belt (38–45°).
    cold: st.cold,
    bareShare: !st.cold || climate !== 'temperate' || at(lon, lat, 'mediterranean', 'australia', 'nz') ? 0 : Math.abs(lat) >= 45 ? 0.6 : Math.abs(lat) >= 38 ? 0.3 : 0,
    christmas: !st.christmas
      ? ''
      : at(lon, lat, 'europe', 'n_america', 's_america', 'c_america', 'australia', 'nz') || (lon > 116 && lon < 127 && lat > 4 && lat < 21) // + the Philippines
        ? 'full'
        : at(lon, lat, 'japan', 'korea', 'china') ? 'city' : '',
    maple: ['canada', 'japan', 'ne_us', 'korea'].some((r) => inRegion(r, lon, lat)),
    blossom: ['japan', 'korea'].some((r) => inRegion(r, lon, lat)) || (inRegion('china', lon, lat) && lat > 28),
    bamboo: (inRegion('japan', lon, lat) || inRegion('china', lon, lat)) && lat < 37,
    tulips: inRegion('netherlands', lon, lat),
    shamrock: inRegion('ireland_uk', lon, lat),
    lotus: ['s_asia', 'se_asia', 'china', 'japan'].some((r) => inRegion(r, lon, lat)),
    cactus: inRegion('cactus', lon, lat) ? 0.14 : inRegion('cactus_wild', lon, lat) ? 0.05 : 0,
    warmSea: Math.abs(lat) < 30,
    lat,
    fruits: fruitsAt(lon, lat, climate, st.season ?? seasonAt(lat)),
    crops: cropsAt(lon, lat, st.season ?? seasonAt(lat)),
    nordic: inRegion('nordic', lon, lat),
    foods: foodsAt(lon, lat),
  };
}

const SNOWY = new Set(['grass', 'meadow', 'farmland', 'green', 'golf', 'allotments', 'pitch']);

/**
 * The emoji and tint a cell shows. `emoji` '' = nothing (e.g. blank snow).
 * `wk` is the water kind (0 land, 2 shore …), `sea` whether the water is sea.
 */
export function natureCell(key: string, emoji: string, tint: string, gx: number, gy: number, wk: number, sea: boolean, n: NatureCtx): { emoji: string; tint: string } {
  const h = hash(gx * 7 + 3, gy * 13 + 1);
  const s = n.season;
  if (wk) {
    // Lakes freeze from the edges first (≤ −1 °C), then over (≤ −4 °C).
    if (n.frozen && !sea && (n.frozen >= 2 || wk !== 1)) return { emoji: h < 0.25 ? '🧊' : h > 0.985 ? '⛸️' : '', tint: ICE_TINT };
    // Sheltered northern sea coasts (the Baltic, Nordic fjords) freeze along the shore too.
    if (n.frozen >= 2 && sea && wk === 2 && Math.abs(n.lat) >= 55) return { emoji: h < 0.2 ? '🧊' : '', tint: ICE_TINT };
    if (sea && wk === 2 && n.warmSea && h < 0.06) return { emoji: '🪸', tint };
    if (!sea && n.lotus && wk === 2 && s === 'summer' && h < 0.08) return { emoji: '🪷', tint };
    if (!sea && h > 0.994) return { emoji: '🦠', tint }; // something living in the lake
    return { emoji, tint };
  }
  // Christmas: trees in parks and squares, gifts by houses, candles and stars in Nordic windows.
  if (n.christmas) {
    const busy = key === 'commercial' || key === 'retail' || key === 'city';
    if (busy && h > 0.975) return { emoji: h > 0.99 && n.christmas === 'full' && !n.nordic && inEuropeCentre(n) ? '🎪' : '🎄', tint };
    if (n.christmas === 'full') {
      if (key === 'park' && h > 0.6 && h < 0.67) return { emoji: '🎄', tint: n.snow ? '#e9f0ee' : tint };
      if (key === 'park' && n.snow && h > 0.08 && h < 0.11) return { emoji: '🛷', tint: '#e9f0ee' };
      if ((key === 'residential' || key === 'town') && h > 0.965) {
        if (n.nordic) return { emoji: h > 0.985 ? '⭐' : '🕯️', tint };
        return { emoji: h > 0.985 ? '🎄' : '🎁', tint };
      }
    }
  }
  if (n.snow) {
    if (SNOWY.has(key)) return { emoji: h < 0.03 ? '❄️' : '', tint: '#f2f5f8' };
    if (key === 'park') return { emoji: h < 0.05 ? '⛄' : h < 0.08 ? '☃️' : h < 0.08 + n.bareShare * 0.8 ? '🪾' : '🌲', tint: '#e9f0ee' };
    if (key === 'orchard' || key === 'vineyard') return { emoji: key === 'orchard' ? '🪾' : '', tint: '#eef2f1' };
    if (key === 'forest') return { emoji, tint: '#dce8e2' };
    if (key === 'wetland') return { emoji: '', tint: '#eef3f5' };
  }
  const bareShare = n.bareShare; // deciduous trees without leaves (only when it's cold)
  const bare = bareShare > 0;
  // Mushrooms in forests and out in nature: mostly brown, more in autumn; not in the cold.
  if (!n.cold && s !== 'winter' && n.climate !== 'desert') {
    const p = key === 'forest' ? (s === 'autumn' ? 0.07 : 0.03) : key === 'park' || key === 'meadow' || key === 'grass' || key === 'wetland' ? (s === 'autumn' ? 0.02 : 0.006) : 0;
    if (p && h > 1 - p) return { emoji: hash(gx * 5 + 9, gy * 3 + 4) < 0.65 ? '🍄‍🟫' : '🍄', tint };
  }
  // A rose by the house; it wilts in autumn.
  if ((key === 'residential' || key === 'town') && h > 0.985 && (s === 'summer' || s === 'spring' || s === 'autumn')) return { emoji: s === 'autumn' ? '🥀' : '🌹', tint };
  // A local dish among the houses, now and then.
  if (key === 'residential' || key === 'town' || key === 'city') {
    const hf = hash(gx * 17 + 11, gy * 19 + 2);
    if (hf < (key === 'city' ? 0.006 : 0.012)) return { emoji: n.foods[Math.floor(hash(gx * 7 + 5, gy * 11 + 9) * n.foods.length)], tint };
  }
  // Spider webs where spiders live, late in the year.
  if ((key === 'forest' || key === 'allotments' || key === 'cemetery') && (s === 'summer' || s === 'autumn') && h > 0.5 && h < 0.507) return { emoji: '🕸️', tint };
  switch (key) {
    case 'orchard':
      if (bare) return { emoji: '🪾', tint };
      if (s === 'spring') return { emoji: h < 0.5 ? '🌸' : '🌳', tint };
      break;
    case 'vineyard':
      if (bare) return { emoji: h < 0.4 ? '🪾' : '', tint: '#e9e2cf' };
      if (s === 'spring') return { emoji: '🌿', tint };
      break;
    case 'park':
      if (h < bareShare) return { emoji: '🪾', tint };
      if (s === 'spring' && h < (n.blossom ? 0.45 : 0.1)) return { emoji: '🌸', tint };
      if (s === 'autumn' && h < 0.4) return { emoji: n.maple ? '🍁' : '🍂', tint: '#e8d7a8' };
      if (n.climate === 'tropical' && h < 0.2) return { emoji: h < 0.08 ? '🌺' : '🌴', tint };
      break;
    case 'forest':
      if (h < bareShare * 0.25) return { emoji: '🪾', tint };
      if (n.bamboo && h < 0.08) return { emoji: '🎋', tint };
      if (n.climate === 'tropical' && h < 0.3) return { emoji: h < 0.04 ? '🌺' : '🌴', tint };
      if (s === 'autumn' && h < 0.14) return { emoji: n.maple && h < 0.07 ? '🍁' : '🍂', tint };
      if (h < 0.012) return { emoji: '🪵', tint };
      break;
    case 'meadow':
      if (n.cactus && (n.climate === 'desert' || n.climate === 'tropical' || Math.abs(n.lat) < 40) && h > 1 - n.cactus * 0.4) return { emoji: '🌵', tint };
      if (s === 'spring' && h < (n.tulips ? 0.5 : 0.1)) return { emoji: '🌷', tint };
      if (s === 'spring' && h < (n.tulips ? 0.6 : 0.16)) return { emoji: '🪻', tint };
      if (s === 'summer' && n.climate === 'tropical' && h < 0.15) return { emoji: '🌺', tint };
      if (s === 'summer' && h < 0.06) return { emoji: '🌻', tint };
      if (s === 'autumn' && h < 0.2) return { emoji: '🍂', tint };
      if (s === 'winter') return { emoji: '🌱', tint };
      break;
    case 'farmland':
      if (s === 'summer' && n.climate === 'temperate' && h < 0.07) return { emoji: '🌻', tint };
      // Crops ripen in summer and autumn (all year in the tropics).
      if ((s === 'summer' || s === 'autumn') && h > 0.88 && n.crops.length) return { emoji: n.crops[Math.floor(hash(gx * 3 + 11, gy * 5 + 2) * n.crops.length)], tint };
      if (s === 'winter' || s === 'autumn') return { emoji: h < 0.5 ? '🌱' : '', tint: '#ece6cf' };
      break;
    case 'allotments':
      if (s === 'spring' && h < 0.25) return { emoji: '🌷', tint };
      if (s === 'summer' && h < 0.25) return { emoji: h < 0.12 ? '🥕' : '🍅', tint };
      if (s === 'autumn' && h < 0.2) return { emoji: '🎃', tint };
      break;
    case 'grass':
      if (h < 0.0015) return { emoji: '🍀', tint }; // lucky!
      if (n.shamrock && h < 0.1) return { emoji: '☘️', tint };
      break;
    case 'wetland':
      if (n.lotus && h < 0.15) return { emoji: '🪷', tint };
      break;
    case 'beach':
    case 'island':
      if (n.warmSea && h < 0.35) return { emoji: '🌴', tint };
      if (n.climate !== 'polar' && h > 0.94) return { emoji: '🐚', tint };
      break;
    case 'desert':
      if (h < n.cactus) return { emoji: '🌵', tint };
      if (h > 0.96) return { emoji: '🪨', tint };
      if (h > 0.948) return { emoji: '🪾', tint }; // a dead tree
      break;
    case 'green':
      if (n.climate === 'tropical' && h < 0.12) return { emoji: '🌴', tint };
      break;
  }
  return { emoji, tint };
}

const BROADLEAF = new Set(['🌳']);

/**
 * Fruit hanging on a tree cell (drawn small on top of the tree, swaying with it), or null.
 * Orchards are full of fruit; park trees and tropical palms sometimes have some.
 */
export function fruitFor(key: string, emoji: string, gx: number, gy: number, n: NatureCtx): string | null {
  const h = hash(gx * 31 + 7, gy * 17 + 5);
  const pick = (list: string[]) => list[Math.floor(hash(gx * 13 + 1, gy * 29 + 3) * list.length)];
  if (n.snow) return null;
  if (emoji === '🌴') {
    if (key === 'beach' || key === 'island') return h < 0.5 ? '🥥' : null;
    return h < 0.3 ? pick(['🥥', '🍌', '🍌']) : null;
  }
  if (emoji === '🌲') {
    // Berries on the forest floor in the north, chestnuts in autumn further south.
    if (n.nordic && (n.season === 'summer' || n.season === 'autumn') && h < 0.06) return '🫐';
    if (n.season === 'autumn' && n.climate === 'temperate' && !n.nordic && h < 0.03) return '🌰';
    return null;
  }
  if (!BROADLEAF.has(emoji) || !n.fruits.length) return null;
  const p = key === 'orchard' ? 0.75 : n.climate === 'tropical' ? 0.25 : 0.12;
  return h < p ? pick(n.fruits) : null;
}

/** Fruit and berries that can hang on trees (drawn at half a cell). */
export const FRUIT_EMOJI = ['🥭', '🥑', '🍋‍🟩', '🍌', '🥥', '🍊', '🍋', '🥝', '🍎', '🍑', '🍒', '🫒', '🍐', '🍏', '🫐', '🌰'];

/** Germany, Austria, Switzerland, Czechia, Alsace… where Christmas markets are a big thing. */
function inEuropeCentre(n: NatureCtx) {
  return n.lat > 45.5 && n.lat < 55;
}

/** Every emoji this module can produce, with where (for the atlas and sprite loading). */
export const NATURE_EMOJI: [string, string][] = [
  ['🧊', 'frozen lake (live weather)'], ['⛸️', 'skater on a frozen lake'], ['🪸', 'coral on warm sea shores'], ['🪷', 'lotus (south & east Asia)'],
  ['❄️', 'snow on the ground'], ['⛄', 'snowman in a snowy park'], ['☃️', 'snowman in a snowy park'],
  ['🌸', 'cherry blossom in spring (Japan, Korea, China)'], ['🍁', 'maple leaves in autumn (Canada, Japan, Korea, NE US)'],
  ['🍂', 'autumn leaves'], ['🌺', 'hibiscus in the tropics'], ['🌴', 'palms on tropical beaches and forests'],
  ['🎋', 'bamboo (south Japan, China)'], ['🍄', 'red mushrooms in forests and meadows'], ['🍄‍🟫', 'brown mushrooms in forests and meadows (more in autumn)'], ['🪵', 'logs in forests'],
  ['🌷', 'tulips in spring (lots in the Netherlands)'], ['🪻', 'hyacinths in spring'], ['🌻', 'sunflowers in summer fields'],
  ['🥕', 'allotments in summer'], ['🍅', 'allotments in summer'], ['🎃', 'allotments in autumn'],
  ['🍀', 'very rare four-leaf clover'], ['☘️', 'shamrock (Ireland & UK)'], ['🐚', 'shells on beaches'],
  ['🌵', 'cacti: dry Americas, plus wild prickly pear around the Mediterranean, Arabia, India, southern Africa, Australia'], ['🪨', 'rocks in deserts'],
  ['🦠', 'something living in a lake (rare)'], ['🌹', 'a rose by a house'], ['🥀', 'a wilted rose by a house in autumn'],
  ['🕸️', 'spider webs in forests, allotments and cemeteries (summer, autumn) and under spiders'],
  ['🪾', 'bare trees when it is snowy or below 0 °C (not where trees stay green); dead trees in deserts'],
  ...[...new Set(FOODS.flatMap(([, f]) => f).concat(['🍞', '🍲', '🍚']))].map((e): [string, string] => [e, 'local food among houses, by region']), ['🍇', 'vineyards'],
  ['🎄', 'Christmas trees in parks, squares and shopping streets (1 Dec – 6 Jan)'], ['🎁', 'gifts by houses at Christmas'],
  ['🕯️', 'advent candles in Nordic windows'], ['⭐', 'advent stars in Nordic windows'], ['🎪', 'Christmas markets in central Europe'],
  ['🛷', 'sleds in snowy parks at Christmas'],
  ...[...new Set(['🥔', '🌽', '🍓', '🎃', '🌶️', '🫑', '🍅', '🫘', '🍍', '🍉', '🧅', '🥜', '🍠', '🍆', '🫚', '🥒', '🥬', '🫛', '🧄', '🫜', '🥕', '🥦'])].map(
    (e): [string, string] => [e, 'crops in fields, by region (summer and autumn)'],
  ),
  ...FRUIT_EMOJI.map((e): [string, string] => [e, 'fruit on trees, by region and season (lots in orchards)']),
];
