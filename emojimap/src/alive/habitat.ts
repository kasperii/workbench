// Which animals live where. Rough on purpose: a species appears when the cell's habitat
// matches, the place is inside one of its regions (and not in a `notIn` region), and the
// latitude is inside its band. Habitat keys are area class keys (emoji/table.ts) plus the
// water kinds shore / open / water.
import { FOOD_NAMES, FOODS } from './foods';

import type { Season } from './climate';

export type Move = 'walk' | 'swim' | 'fly' | 'jump' | 'still';

/** Rough lon/lat boxes: [west, south, east, north]. A place can be in several. */
export const REGIONS: Record<string, [number, number, number, number][]> = {
  nordic: [[4, 54, 32, 71.5]],
  south_scandinavia: [[4, 54, 20, 60.3]], // no resident bears or wolf packs around Stockholm
  europe: [[-11, 35, 40, 71.5]],
  central_europe: [[2, 45, 25, 56]],
  baltic: [[9.5, 53.5, 30.5, 66]],
  n_america: [[-170, 15, -52, 72]],
  s_america: [[-82, -56, -34, 13]],
  africa: [[-18, -35, 52, 37]],
  sahara_arabia: [[-17, 15, 60, 33]],
  s_asia: [[60, 5, 92, 35]],
  se_asia: [[92, -11, 141, 23]],
  e_asia: [[100, 22, 146, 54]],
  n_asia: [[40, 50, 180, 77]],
  australia: [[112, -44, 154, -10]],
  nz: [[166, -47.5, 179, -34]],
  arctic: [[-180, 66, 180, 90]],
  southern_coasts: [[-180, -90, 180, -30]],
  tropics: [[-180, -23.5, 180, 23.5]],
  japan: [[129, 30, 146, 46]],
  china: [[100, 21, 123, 42]],
  korea: [[124.5, 33, 130, 39]],
  c_asia: [[50, 35, 120, 50]],
  mediterranean: [[-10, 35, 37, 45]],
  andes: [[-76, -40, -63, -8]],
  central_africa: [[8, -5, 32, 5]],
  borneo_sumatra: [[95, -6, 119, 7]],
  c_america: [[-92, 7, -77, 18]],
  canada: [[-141, 42, -52, 72]],
  ne_us: [[-80, 37, -66, 48]],
  netherlands: [[3.3, 50.7, 7.2, 53.6]],
  ireland_uk: [[-10.5, 50, 1.8, 59]],
  /** rough hot deserts: Sahara, Arabia, Thar, Australian interior, US southwest + Mexico, Atacama, Gobi, Namib/Kalahari */
  desert: [[-17, 15, 35, 31], [35, 13, 58, 31], [55, 25, 70, 32], [69, 24, 74, 29], [115, -31, 146, -20], [-117, 31, -108, 37], [-115, 22, -100, 31], [-71.5, -28, -69, -18], [90, 39, 112, 46], [12, -28, 20, -17]],
  /** where cacti grow: native through the dry Americas (US southwest, Mexico, Caribbean, Brazil's
   *  caatinga, Andes, Argentina, Chile)… */
  cactus: [[-124, 22, -97, 42], [-118, 14, -86, 23], [-86, 10, -59, 24], [-46, -17, -35, -2], [-82, -34, -63, -2], [-72, -42, -57, -22]],
  /** …and prickly pear gone wild: Mediterranean, Canaries, Arabia/Yemen, India, southern Africa, Australia */
  cactus_wild: [[-10, 35, 37, 41], [-18.5, 27.5, -13, 29.5], [42, 12, 56, 20], [68, 15, 80, 28], [16, -35, 32, -22], [138, -33, 153, -20]],
  scotland: [[-7.7, 54.6, -0.7, 60.9]],
  mexico: [[-118, 14, -86, 32.7]],
  // Rough country boxes for food (checked most specific first).
  switzerland: [[5.9, 45.8, 10.5, 47.8]],
  italy: [[6.6, 36.6, 18.6, 47.1]],
  spain: [[-9.5, 36, 3.3, 43.8]],
  belgium: [[2.5, 49.5, 6.4, 51.5]],
  germany_austria: [[5.9, 46.4, 17.2, 55.1]],
  france: [[-5, 42.3, 8.2, 51.1]],
  greece_turkey: [[19.3, 34.8, 45, 42.2]],
  middle_east: [[34, 12, 63, 38]],
  russia_west: [[27, 50, 60, 70]],
  wales: [[-5.4, 51.3, -2.6, 53.5]],
  loch_ness: [[-4.75, 57.1, -4.35, 57.42]],
  norway_iceland: [[4.5, 58, 31, 71.5], [-24.5, 63.2, -13.4, 66.6]],
  ireland: [[-10.5, 51.4, -5.9, 55.4]],
  transylvania: [[22, 45.4, 26.5, 47.8]],
  roswell_area51: [[-105, 33, -104, 33.8], [-116.2, 36.9, -115.4, 37.6]],
  copenhagen: [[12.4, 55.6, 12.7, 55.75]],
  lapland: [[20, 65.8, 30, 69]],
  mauritius: [[57.3, -20.55, 57.8, -19.95]],
  fossil_beds: [[-114, 48, -104, 52.5], [-110, 44, -104, 48], [-71, -48, -65, -38], [100, 41, 112, 45.5]],
  siberia: [[60, 60, 180, 77]],
  bhutan: [[88.7, 26.7, 92.1, 28.3]],
  /** countries with high-speed rail on their main lines */
  hsr_europe: [[-9.5, 36, 3.3, 43.8], [-5, 42.3, 8.2, 51.1], [5.9, 47.3, 15, 55], [6.6, 36.6, 18.5, 47.1], [11, 55.3, 19, 63], [-6, 50, 1.8, 55.8]],
  world: [[-180, -90, 180, 90]],
};

export function inRegion(name: string, lon: number, lat: number): boolean {
  return (REGIONS[name] ?? []).some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n);
}

export interface Species {
  emoji: string;
  name: string;
  move: Move;
  habitat: string[];
  /** one individual per this many habitat cells */
  perCells: number;
  /** most individuals in view at once (roughly: per chunk this is divided down) */
  max: number;
  where: string[];
  notIn?: string[];
  lat?: [number, number];
  /** only in cells with at most this much road (km/km²): keeps shy animals out of cities */
  maxDensity?: number;
  /** true = sea only, false = fresh water only, undefined = either */
  sea?: boolean;
  /** only in these seasons (by hemisphere; the tropics count as summer) */
  seasons?: Season[];
  /** only seen by day or by night */
  time?: 'day' | 'night';
  /** not when it's colder than this (°C, needs live weather; otherwise the season decides) */
  minTemp?: number;
  /** boats and tractors move like animals but can't be caught */
  group?: 'animal' | 'vehicle' | 'food';
  /** drawn size in cells (default 1.2 walking/swimming, 1.0 flying) */
  scale?: number;
  /** emoji shown for a moment when it appears, before it starts moving (🐯 → 🐅) */
  face?: string;
  /** only near volcanoes (map marks) — the phoenix */
  nearVolcano?: boolean;
}

/** Things that decide which species are around right now. */
export interface Env {
  season: Season;
  temp: number | null; // °C from live weather, if any
  frozen: boolean; // lakes frozen over
}

const LAND_WILD = ['forest', 'meadow', 'green', 'grass', 'farmland', 'wetland'];

export const SPECIES: Species[] = [
  // --- Nordic / European land mammals: wander, then hide for a while.
  { emoji: '🦌', name: 'roe deer', move: 'walk', habitat: ['forest', 'meadow', 'farmland', 'green'], perCells: 120, max: 8, where: ['europe', 'n_asia'], lat: [36, 69], maxDensity: 8 },
  { emoji: '🫎', name: 'moose', move: 'walk', habitat: ['forest', 'wetland'], perCells: 500, max: 3, where: ['nordic', 'n_asia', 'n_america'], lat: [42, 70], maxDensity: 3 },
  { emoji: '🦊', name: 'fox', move: 'walk', habitat: ['forest', 'park', 'green', 'meadow'], perCells: 300, max: 4, where: ['europe', 'n_america', 'n_asia', 'e_asia', 'australia'] },
  { emoji: '🐿️', name: 'squirrel', move: 'walk', habitat: ['park', 'forest', 'cemetery'], perCells: 100, max: 8, where: ['europe', 'n_america', 'n_asia', 'e_asia'] },
  { emoji: '🦔', name: 'hedgehog', move: 'walk', habitat: ['park', 'allotments', 'town', 'residential', 'green'], perCells: 250, max: 4, where: ['europe', 'nz'], lat: [-47, 64] },
  { emoji: '🐇', name: 'rabbit', face: '🐰', move: 'walk', habitat: ['park', 'grass', 'meadow', 'golf'], perCells: 150, max: 5, where: ['europe', 'n_america', 'australia', 'nz'], lat: [-47, 61] },
  { emoji: '🦡', name: 'badger', move: 'walk', habitat: ['forest', 'meadow'], perCells: 500, max: 2, where: ['europe', 'n_asia'], lat: [36, 64], maxDensity: 10 },
  { emoji: '🐗', name: 'wild boar', move: 'walk', habitat: ['forest', 'farmland'], perCells: 500, max: 2, where: ['europe', 'n_asia', 'e_asia', 's_asia'], lat: [10, 61], maxDensity: 5 },
  { emoji: '🐻', name: 'brown bear', move: 'walk', habitat: ['forest'], perCells: 800, max: 1, where: ['nordic', 'n_asia', 'n_america'], lat: [45, 70], notIn: ['central_europe', 'south_scandinavia'], maxDensity: 2 },
  { emoji: '🐺', name: 'wolf', move: 'walk', habitat: ['forest'], perCells: 1200, max: 1, where: ['nordic', 'n_asia', 'n_america'], lat: [45, 72], notIn: ['south_scandinavia'], maxDensity: 1 },
  { emoji: '🐸', name: 'frog', move: 'walk', habitat: ['wetland'], perCells: 80, max: 4, where: ['world'], lat: [-45, 69], seasons: ['spring', 'summer', 'autumn'] },
  { emoji: '🦝', name: 'raccoon', move: 'walk', habitat: ['park', 'forest', 'residential', 'town'], perCells: 300, max: 3, where: ['n_america', 'central_europe'] },
  { emoji: '🦨', name: 'skunk', move: 'walk', habitat: ['forest', 'meadow', 'residential', 'town'], perCells: 500, max: 2, where: ['n_america'], lat: [15, 58] },
  { emoji: '🦬', name: 'bison', move: 'walk', habitat: ['meadow', 'grass'], perCells: 600, max: 2, where: ['n_america'], lat: [35, 62], maxDensity: 1 },
  // --- Farm animals
  { emoji: '🐄', name: 'cow', face: '🐮', move: 'walk', habitat: ['farmland', 'meadow'], perCells: 60, max: 6, where: ['world'], lat: [-50, 68] },
  { emoji: '🐑', name: 'sheep', move: 'walk', habitat: ['meadow', 'farmland'], perCells: 120, max: 5, where: ['world'], lat: [-50, 68] },
  { emoji: '🐎', name: 'horse', face: '🐴', move: 'walk', habitat: ['farmland', 'meadow'], perCells: 200, max: 3, where: ['world'], lat: [-50, 68] },
  // --- Warm-climate land animals
  { emoji: '🐪', name: 'camel', move: 'walk', habitat: ['desert', 'beach', 'rock', 'green', 'meadow'], perCells: 200, max: 3, where: ['sahara_arabia'], maxDensity: 4 },
  { emoji: '🦘', name: 'kangaroo', move: 'walk', habitat: ['desert', 'meadow', 'grass', 'green', 'forest', 'park', 'golf'], perCells: 150, max: 4, where: ['australia'], maxDensity: 6 },
  { emoji: '🐨', name: 'koala', move: 'walk', habitat: ['forest'], perCells: 300, max: 2, where: ['australia'], lat: [-39, -16] },
  { emoji: '🐒', name: 'monkey', face: '🐵', move: 'walk', habitat: ['forest', 'park'], perCells: 120, max: 4, where: ['tropics'], notIn: ['australia'] },
  { emoji: '🐘', name: 'elephant', move: 'walk', habitat: ['forest', 'meadow', 'grass', 'green'], perCells: 500, max: 2, where: ['africa', 's_asia', 'se_asia'], lat: [-30, 28], notIn: ['sahara_arabia'], maxDensity: 1 },
  { emoji: '🦒', name: 'giraffe', move: 'walk', habitat: ['meadow', 'grass', 'green'], perCells: 400, max: 2, where: ['africa'], lat: [-28, 14], maxDensity: 1 },
  { emoji: '🦓', name: 'zebra', move: 'walk', habitat: ['meadow', 'grass', 'green'], perCells: 300, max: 3, where: ['africa'], lat: [-34, 10], maxDensity: 2 },
  { emoji: '🦁', name: 'lion', move: 'walk', habitat: ['meadow', 'grass', 'green'], perCells: 900, max: 1, where: ['africa'], lat: [-28, 14], maxDensity: 1 },
  { emoji: '🐅', name: 'tiger', face: '🐯', move: 'walk', habitat: ['forest', 'wetland'], perCells: 900, max: 1, where: ['s_asia', 'se_asia'], maxDensity: 1 },
  { emoji: '🐼', name: 'giant panda', move: 'walk', habitat: ['forest'], perCells: 800, max: 1, where: ['e_asia'], lat: [26, 34], maxDensity: 1 },
  { emoji: '🦎', name: 'lizard', move: 'walk', habitat: ['desert', 'rock', 'beach', 'green', 'meadow'], perCells: 150, max: 3, where: ['world'], lat: [-40, 45] },
  // --- Water: shore swimmers never vanish; marine species stay in the sea.
  { emoji: '🦆', name: 'duck', move: 'swim', habitat: ['shore'], perCells: 40, max: 12, where: ['world'], lat: [-55, 72] },
  { emoji: '🦢', name: 'swan', move: 'swim', habitat: ['shore'], perCells: 70, max: 8, where: ['europe', 'n_asia', 'e_asia', 'australia', 'nz', 'n_america'], lat: [-45, 66] },
  { emoji: '🦫', name: 'beaver', move: 'swim', habitat: ['shore'], perCells: 300, max: 2, where: ['n_america', 'europe', 'n_asia'], lat: [40, 69], sea: false, maxDensity: 4 },
  { emoji: '🦦', name: 'otter', move: 'swim', habitat: ['shore'], perCells: 300, max: 2, where: ['world'], lat: [-40, 70], maxDensity: 6 },
  { emoji: '🦩', name: 'flamingo', move: 'swim', habitat: ['shore'], perCells: 150, max: 4, where: ['africa', 's_america', 's_asia'], lat: [-40, 40], notIn: ['europe'] },
  { emoji: '🐊', name: 'crocodile', move: 'swim', habitat: ['shore'], perCells: 300, max: 2, where: ['tropics'], maxDensity: 3 },
  { emoji: '🐧', name: 'penguin', move: 'swim', habitat: ['shore'], perCells: 80, max: 6, where: ['southern_coasts'], sea: true },
  { emoji: '🦭', name: 'seal', move: 'swim', habitat: ['open', 'shore'], perCells: 1500, max: 1, where: ['nordic', 'arctic', 'n_america', 'southern_coasts', 'nz'], lat: [-80, 80], sea: true, notIn: ['tropics'] },
  { emoji: '🐬', name: 'dolphin', move: 'swim', habitat: ['open'], perCells: 600, max: 2, where: ['world'], lat: [-50, 58], sea: true, notIn: ['baltic'] },
  { emoji: '🐳', name: 'whale', move: 'swim', habitat: ['open'], perCells: 3000, max: 1, where: ['world'], sea: true, notIn: ['baltic'] },
  { emoji: '🦈', name: 'shark', move: 'swim', habitat: ['open'], perCells: 2000, max: 1, where: ['world'], lat: [-40, 42], sea: true },
  { emoji: '🐢', name: 'sea turtle', move: 'swim', habitat: ['open', 'shore'], perCells: 1200, max: 1, where: ['tropics'], sea: true },
  { emoji: '🐻‍❄️', name: 'polar bear', move: 'walk', habitat: ['ice', 'rock', 'green'], perCells: 400, max: 1, where: ['arctic'], lat: [68, 90] },
  { emoji: '🐟', name: 'fish', move: 'jump', habitat: ['water', 'open'], perCells: 250, max: 6, where: ['world'] },
  { emoji: '🐠', name: 'tropical fish', move: 'jump', habitat: ['water', 'open', 'shore'], perCells: 250, max: 4, where: ['tropics'], sea: true },
  // --- Air: fly between spots in their habitat and never vanish.
  { emoji: '🐦', name: 'small bird', move: 'fly', habitat: ['park', 'forest', 'green', 'cemetery', 'allotments'], perCells: 150, max: 10, where: ['world'] },
  { emoji: '🕊️', name: 'pigeon', move: 'fly', habitat: ['city', 'commercial', 'town', 'residential'], perCells: 200, max: 8, where: ['world'] },
  { emoji: '🦅', name: 'eagle', move: 'fly', habitat: ['forest', 'open', ...LAND_WILD], perCells: 1500, max: 2, where: ['world'], maxDensity: 3 },
  { emoji: '🦜', name: 'parrot', move: 'fly', habitat: ['forest', 'park', 'green'], perCells: 200, max: 5, where: ['tropics', 'australia'] },
  { emoji: '🦉', name: 'owl', move: 'fly', habitat: ['forest', 'cemetery'], perCells: 800, max: 1, where: ['world'], lat: [-50, 70], maxDensity: 6, time: 'night' },
  // --- More mammals
  { emoji: '🦌', name: 'sika deer', move: 'walk', habitat: ['forest', 'park', 'meadow'], perCells: 150, max: 6, where: ['japan'], maxDensity: 14 },
  { emoji: '🐒', name: 'macaque', face: '🙈', move: 'walk', habitat: ['forest', 'park'], perCells: 250, max: 3, where: ['japan', 'china'], lat: [22, 41], maxDensity: 6 },
  { emoji: '🐈', name: 'cat', face: '🐱', move: 'walk', habitat: ['residential', 'town', 'allotments'], perCells: 150, max: 5, where: ['world'] },
  { emoji: '🐕', name: 'dog', face: '🐶', move: 'walk', habitat: ['park', 'beach', 'grass'], perCells: 150, max: 5, where: ['world'], time: 'day' },
  { emoji: '🐀', name: 'rat', move: 'walk', habitat: ['city', 'commercial', 'industrial'], perCells: 300, max: 3, where: ['world'], time: 'night' },
  { emoji: '🐁', name: 'mouse', face: '🐭', move: 'walk', habitat: ['farmland', 'allotments', 'meadow'], perCells: 200, max: 3, where: ['world'], lat: [-50, 68], scale: 0.9 },
  { emoji: '🐍', name: 'snake', move: 'walk', habitat: ['forest', 'meadow', 'wetland', 'rock', 'desert'], perCells: 500, max: 2, where: ['world'], lat: [-40, 62], notIn: ['ireland_uk', 'nz'], maxDensity: 5, seasons: ['spring', 'summer', 'autumn'], minTemp: 10 },
  { emoji: '🦂', name: 'scorpion', move: 'walk', habitat: ['desert', 'rock'], perCells: 300, max: 2, where: ['desert'], time: 'night', scale: 0.9 },
  { emoji: '🐫', name: 'bactrian camel', move: 'walk', habitat: ['desert', 'meadow', 'green'], perCells: 300, max: 2, where: ['c_asia'], maxDensity: 3 },
  { emoji: '🦙', name: 'llama', move: 'walk', habitat: ['meadow', 'grass', 'rock', 'green', 'farmland'], perCells: 200, max: 3, where: ['andes'], maxDensity: 4 },
  { emoji: '🦏', name: 'rhino', move: 'walk', habitat: ['meadow', 'grass', 'green'], perCells: 900, max: 1, where: ['africa'], lat: [-30, 5], notIn: ['sahara_arabia'], maxDensity: 1 },
  { emoji: '🦛', name: 'hippo', move: 'swim', habitat: ['shore'], perCells: 300, max: 2, where: ['africa'], lat: [-28, 15], notIn: ['sahara_arabia'], sea: false, maxDensity: 3 },
  { emoji: '🐆', name: 'leopard', move: 'walk', habitat: ['forest', 'meadow', 'green'], perCells: 900, max: 1, where: ['africa', 's_asia'], notIn: ['sahara_arabia'], maxDensity: 2 },
  { emoji: '🦍', name: 'gorilla', move: 'walk', habitat: ['forest'], perCells: 500, max: 1, where: ['central_africa'], maxDensity: 1 },
  { emoji: '🦧', name: 'orangutan', move: 'walk', habitat: ['forest'], perCells: 500, max: 1, where: ['borneo_sumatra'], maxDensity: 1 },
  { emoji: '🦥', name: 'sloth', move: 'walk', habitat: ['forest'], perCells: 400, max: 1, where: ['c_america', 's_america'], lat: [-20, 15], maxDensity: 2 },
  { emoji: '🐃', name: 'water buffalo', move: 'walk', habitat: ['farmland', 'wetland'], perCells: 150, max: 3, where: ['s_asia', 'se_asia'] },
  { emoji: '🐂', name: 'ox', move: 'walk', habitat: ['farmland', 'meadow'], perCells: 200, max: 2, where: ['s_asia', 'africa'], lat: [-35, 35] },
  { emoji: '🫏', name: 'donkey', move: 'walk', habitat: ['farmland', 'meadow', 'green', 'desert'], perCells: 250, max: 2, where: ['africa', 'sahara_arabia', 's_asia', 'mediterranean'] },
  { emoji: '🐐', name: 'goat', move: 'walk', habitat: ['rock', 'meadow', 'farmland', 'desert'], perCells: 200, max: 3, where: ['world'], lat: [-45, 62], maxDensity: 6 },
  { emoji: '🐏', name: 'ram', move: 'walk', habitat: ['rock'], perCells: 200, max: 2, where: ['europe', 'n_america', 'n_asia', 'c_asia', 'nz'], maxDensity: 3 },
  { emoji: '🐖', name: 'pig', face: '🐷', move: 'walk', habitat: ['farmland'], perCells: 250, max: 2, where: ['world'], notIn: ['sahara_arabia'], lat: [-45, 64] },
  { emoji: '🐓', name: 'chicken', face: '🐔', move: 'walk', habitat: ['farmland', 'allotments'], perCells: 150, max: 3, where: ['world'], lat: [-50, 66], time: 'day', scale: 1 },
  { emoji: '🦃', name: 'turkey', move: 'walk', habitat: ['forest', 'farmland', 'meadow'], perCells: 400, max: 2, where: ['n_america'], lat: [25, 50], maxDensity: 5 },
  // --- Insects and small things: warm months only
  { emoji: '🐝', name: 'bee', move: 'fly', habitat: ['meadow', 'allotments', 'farmland', 'park'], perCells: 120, max: 4, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer'], time: 'day', minTemp: 10, scale: 0.75 },
  { emoji: '🦋', name: 'butterfly', move: 'fly', habitat: ['meadow', 'park', 'allotments', 'grass'], perCells: 120, max: 4, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer'], time: 'day', minTemp: 12, scale: 0.8 },
  { emoji: '🐞', name: 'ladybird', move: 'walk', habitat: ['park', 'allotments', 'meadow', 'grass'], perCells: 200, max: 3, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer'], minTemp: 10, scale: 0.7 },
  { emoji: '🐌', name: 'snail', move: 'walk', habitat: ['allotments', 'forest', 'park', 'wetland'], perCells: 250, max: 2, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer', 'autumn'], minTemp: 5, scale: 0.75 },
  { emoji: '🐛', name: 'caterpillar', move: 'walk', habitat: ['forest', 'allotments', 'meadow'], perCells: 300, max: 2, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer'], scale: 0.75 },
  { emoji: '🦗', name: 'cricket', move: 'walk', habitat: ['meadow', 'grass', 'farmland'], perCells: 250, max: 2, where: ['world'], lat: [-50, 62], seasons: ['summer'], scale: 0.75 },
  { emoji: '🐜', name: 'ant', move: 'walk', habitat: ['forest', 'meadow', 'desert'], perCells: 250, max: 2, where: ['world'], lat: [-50, 66], seasons: ['spring', 'summer', 'autumn'], minTemp: 8, scale: 0.65 },
  { emoji: '🕷️', name: 'spider', move: 'walk', habitat: ['forest', 'allotments', 'meadow'], perCells: 400, max: 1, where: ['world'], lat: [-50, 66], seasons: ['summer', 'autumn'], scale: 0.75 },
  { emoji: '🪲', name: 'beetle', move: 'walk', habitat: ['forest', 'desert'], perCells: 400, max: 1, where: ['world'], lat: [-50, 64], seasons: ['spring', 'summer'], scale: 0.75 },
  // --- More birds
  { emoji: '🐦‍⬛', name: 'crow', move: 'fly', habitat: ['city', 'town', 'park', 'farmland', 'residential'], perCells: 300, max: 4, where: ['world'], notIn: ['southern_coasts'] },
  { emoji: '🦇', name: 'bat', move: 'fly', habitat: ['forest', 'park', 'town', 'cemetery'], perCells: 300, max: 3, where: ['world'], lat: [-45, 64], time: 'night', seasons: ['spring', 'summer', 'autumn'], scale: 0.9 },
  { emoji: '🦚', name: 'peacock', move: 'walk', habitat: ['park', 'forest', 'farmland'], perCells: 400, max: 2, where: ['s_asia'] },
  { emoji: '🪿', name: 'goose', move: 'swim', habitat: ['shore'], perCells: 150, max: 5, where: ['europe', 'n_america', 'n_asia', 'e_asia'], lat: [30, 72] },
  // --- More sea life
  { emoji: '🦀', name: 'crab', move: 'walk', habitat: ['beach'], perCells: 40, max: 3, where: ['world'], lat: [-45, 60], scale: 0.85 },
  { emoji: '🦞', name: 'lobster', move: 'swim', habitat: ['shore'], perCells: 500, max: 1, where: ['nordic', 'n_america', 'europe'], sea: true, notIn: ['baltic'], scale: 0.9 },
  { emoji: '🐙', name: 'octopus', move: 'jump', habitat: ['open', 'shore'], perCells: 800, max: 1, where: ['world'], lat: [-45, 50], sea: true },
  { emoji: '🦑', name: 'squid', move: 'jump', habitat: ['open'], perCells: 1000, max: 1, where: ['world'], lat: [-50, 60], sea: true, notIn: ['baltic'] },
  { emoji: '🦐', name: 'shrimp', move: 'jump', habitat: ['shore'], perCells: 500, max: 1, where: ['world'], lat: [-45, 62], sea: true, scale: 0.8 },
  { emoji: '🪼', name: 'jellyfish', move: 'swim', habitat: ['open', 'shore'], perCells: 600, max: 2, where: ['world'], lat: [-60, 66], sea: true, seasons: ['summer', 'autumn'] },
  { emoji: '🐡', name: 'pufferfish', move: 'jump', habitat: ['open', 'shore'], perCells: 800, max: 1, where: ['tropics', 'japan'], sea: true },
  { emoji: '🐋', name: 'humpback whale', move: 'swim', habitat: ['open'], perCells: 4000, max: 1, where: ['world'], sea: true, notIn: ['baltic', 'mediterranean'] },
  // --- The rest of the animals
  { emoji: '🐈‍⬛', name: 'black cat', move: 'walk', habitat: ['residential', 'town', 'cemetery'], perCells: 600, max: 1, where: ['world'], time: 'night', face: '🐱' },
  { emoji: '🐩', name: 'poodle', move: 'walk', habitat: ['park'], perCells: 600, max: 1, where: ['europe', 'n_america'], time: 'day' },
  { emoji: '🦮', name: 'guide dog', move: 'walk', habitat: ['city', 'commercial'], perCells: 800, max: 1, where: ['world'], time: 'day' },
  { emoji: '🐕‍🦺', name: 'service dog', move: 'walk', habitat: ['city', 'commercial', 'town'], perCells: 800, max: 1, where: ['world'], time: 'day' },
  { emoji: '🐹', name: 'hamster', move: 'walk', habitat: ['residential', 'town'], perCells: 900, max: 1, where: ['world'], scale: 0.85 },
  { emoji: '🐥', name: 'chick', move: 'walk', habitat: ['farmland', 'allotments'], perCells: 300, max: 2, where: ['world'], seasons: ['spring'], time: 'day', scale: 0.8, face: '🐣' },
  { emoji: '🪳', name: 'cockroach', move: 'walk', habitat: ['city', 'commercial', 'industrial'], perCells: 600, max: 1, where: ['world'], lat: [-40, 45], time: 'night', scale: 0.65 },
  { emoji: '🦟', name: 'mosquito', move: 'fly', habitat: ['wetland', 'forest'], perCells: 200, max: 3, where: ['world'], seasons: ['summer'], minTemp: 12, scale: 0.6 },
  { emoji: '🪰', name: 'fly', move: 'fly', habitat: ['farmland', 'meadow'], perCells: 250, max: 2, where: ['world'], seasons: ['summer'], minTemp: 12, scale: 0.6 },
  { emoji: '🪱', name: 'worm', move: 'walk', habitat: ['allotments', 'farmland', 'park'], perCells: 400, max: 1, where: ['world'], seasons: ['spring', 'autumn'], scale: 0.6 },
  { emoji: '🦪', name: 'oyster', move: 'jump', habitat: ['shore'], perCells: 900, max: 1, where: ['world'], lat: [-45, 60], sea: true, scale: 0.8 },
  // --- Myths and lost creatures, in fitting places
  { emoji: '🐦‍🔥', name: 'phoenix', move: 'fly', habitat: ['rock', 'forest', 'meadow', 'green', 'desert', 'grass', 'open', 'shore'], perCells: 300, max: 1, where: ['world'], nearVolcano: true, scale: 1.3 },
  { emoji: '🐉', name: 'dragon', move: 'fly', habitat: ['rock', 'forest', 'meadow', 'green'], perCells: 1500, max: 1, where: ['wales', 'bhutan', 'china'], maxDensity: 3, scale: 1.5, face: '🐲' },
  { emoji: '🦄', name: 'unicorn', move: 'walk', habitat: ['forest', 'meadow', 'green', 'grass'], perCells: 900, max: 1, where: ['scotland'], maxDensity: 2 },
  { emoji: '🦕', name: 'Nessie', move: 'swim', habitat: ['open', 'water', 'shore'], perCells: 200, max: 1, where: ['loch_ness'], sea: false, scale: 1.4 },
  { emoji: '🦖', name: 'T-Rex', move: 'walk', habitat: ['rock', 'meadow', 'grass', 'desert', 'green'], perCells: 1200, max: 1, where: ['fossil_beds'], maxDensity: 1, scale: 1.4 },
  { emoji: '🦣', name: 'mammoth', move: 'walk', habitat: ['meadow', 'green', 'grass', 'wetland', 'ice'], perCells: 1500, max: 1, where: ['siberia'], maxDensity: 1, scale: 1.4 },
  { emoji: '🦤', name: 'dodo', move: 'walk', habitat: ['forest', 'meadow', 'green', 'beach'], perCells: 300, max: 2, where: ['mauritius'] },
  { emoji: '🧌', name: 'troll', move: 'walk', habitat: ['rock', 'forest'], perCells: 1500, max: 1, where: ['norway_iceland'], maxDensity: 1, time: 'night' },
  { emoji: '🧚', name: 'fairy', move: 'fly', habitat: ['forest', 'meadow', 'park'], perCells: 900, max: 1, where: ['ireland', 'norway_iceland'], time: 'night', scale: 0.9 },
  { emoji: '🧜‍♀️', name: 'mermaid', move: 'swim', habitat: ['shore'], perCells: 300, max: 1, where: ['copenhagen'], sea: true },
  { emoji: '🧞', name: 'genie', move: 'fly', habitat: ['desert'], perCells: 3000, max: 1, where: ['sahara_arabia'], time: 'night' },
  { emoji: '🧛', name: 'vampire', move: 'walk', habitat: ['forest', 'cemetery', 'town'], perCells: 1500, max: 1, where: ['transylvania'], time: 'night' },
  { emoji: '👻', name: 'ghost', move: 'fly', habitat: ['cemetery'], perCells: 100, max: 2, where: ['world'], time: 'night', scale: 0.9 },
  { emoji: '👽', name: 'alien', move: 'walk', habitat: ['desert', 'green', 'meadow', 'rock'], perCells: 400, max: 1, where: ['roswell_area51'], time: 'night' },
  { emoji: '🦌', name: 'reindeer', move: 'walk', habitat: ['forest', 'meadow', 'green', 'wetland', 'rock', 'ice'], perCells: 200, max: 4, where: ['nordic', 'n_asia', 'canada', 'arctic'], lat: [62, 80], maxDensity: 2 },
  { emoji: '🎅', name: 'Santa', move: 'walk', habitat: ['forest', 'town', 'residential', 'green', 'meadow'], perCells: 800, max: 1, where: ['lapland'], seasons: ['winter'] },

  // --- Boats and tractors: alive, but not catchable
  { emoji: '⛵', name: 'sailboat', move: 'swim', habitat: ['open', 'shore', 'water'], perCells: 250, max: 6, where: ['world'], seasons: ['spring', 'summer', 'autumn'], minTemp: 6, group: 'vehicle', scale: 1.1 },
  { emoji: '🛥️', name: 'motor boat', move: 'swim', habitat: ['shore', 'water'], perCells: 400, max: 3, where: ['world'], seasons: ['summer'], minTemp: 10, group: 'vehicle', scale: 1.1 },
  { emoji: '🚤', name: 'speedboat', move: 'swim', habitat: ['open', 'shore'], perCells: 800, max: 2, where: ['world'], seasons: ['summer'], minTemp: 14, group: 'vehicle', scale: 1.1 },
  { emoji: '🛶', name: 'canoe', move: 'swim', habitat: ['shore', 'water'], perCells: 400, max: 2, where: ['world'], sea: false, seasons: ['spring', 'summer'], minTemp: 10, group: 'vehicle', scale: 1.0 },
  { emoji: '🚢', name: 'ship', move: 'swim', habitat: ['open'], perCells: 2500, max: 2, where: ['world'], sea: true, group: 'vehicle', scale: 1.5 },
  { emoji: '⛴️', name: 'ferry', move: 'swim', habitat: ['open'], perCells: 1800, max: 2, where: ['world'], sea: true, group: 'vehicle', scale: 1.4 },
  { emoji: '🛸', name: 'UFO', move: 'fly', habitat: ['desert', 'green', 'meadow', 'rock'], perCells: 600, max: 1, where: ['roswell_area51'], time: 'night', group: 'vehicle', scale: 1.3 },
  { emoji: '🚜', name: 'tractor', move: 'walk', habitat: ['farmland'], perCells: 300, max: 3, where: ['world'], seasons: ['spring', 'summer', 'autumn'], time: 'day', group: 'vehicle', scale: 1.1 },
];

/** Species around at this place right now (region, latitude, season, temperature). */
export function speciesAt(lon: number, lat: number, env?: Env): Species[] {
  return SPECIES.filter(
    (s) =>
      s.where.some((r) => inRegion(r, lon, lat)) &&
      !(s.notIn ?? []).some((r) => inRegion(r, lon, lat)) &&
      (!s.lat || (lat >= s.lat[0] && lat <= s.lat[1])) &&
      (!env || !s.seasons || s.seasons.includes(env.season)) &&
      (!env || env.temp === null || s.minTemp === undefined || env.temp >= s.minTemp),
  );
}

/**
 * Local food, catchable in towns: sits still, comes and goes. Each region only gets its own
 * dishes (regions earlier in FOODS win, as for the food drawn among houses).
 */
const FOOD_SPECIES: Species[] = (() => {
  const out: Species[] = [];
  FOODS.forEach(([regions, foods], k) => {
    const earlier = FOODS.slice(0, k).flatMap(([r]) => r);
    for (const e of foods) {
      const name = FOOD_NAMES[e] ?? 'food';
      out.push({
        emoji: e, name, move: 'still',
        habitat: ['city', 'town', 'commercial', 'retail', 'residential'], perCells: 500, max: 2,
        where: regions, notIn: earlier, group: 'food', scale: 0.9,
      });
    }
  });
  return out;
})();
SPECIES.push(...FOOD_SPECIES);

/** Species you can catch (for the bag): animals first, then food (each food once). */
export const CATCHABLE = SPECIES.filter((s, k) => s.group !== 'vehicle' && SPECIES.findIndex((o) => o.name === s.name) === k);
