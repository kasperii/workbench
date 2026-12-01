// Class → emoji table. This is the file to tweak while iterating on the look.
import type { GridFeature } from '../data/tiles';

export interface AreaClass {
  key: string;
  emoji: string;
  tint: string;
  match: (f: GridFeature) => boolean;
}

const lu = (...cls: string[]) => (f: GridFeature) => f.layer === 'landuse' && cls.includes(String(f.props.class));
const lc = (cls: string, ...sub: string[]) => (f: GridFeature) =>
  f.layer === 'landcover' && f.props.class === cls && (sub.length === 0 || sub.includes(String(f.props.subclass)));

/**
 * Area classes in priority order: when polygons overlap, the earlier class wins
 * the overlapping part. Each cell then takes the class covering most of it.
 */
export const AREA_CLASSES: AreaClass[] = [
  // Sea and inland water look the same, but animals care (no dolphins in lakes).
  { key: 'sea', emoji: '🟦', tint: '#7fb8e6', match: (f) => f.layer === 'water' && f.props.class === 'ocean' },
  { key: 'water', emoji: '🟦', tint: '#86bfe8', match: (f) => f.layer === 'water' && f.props.class !== 'swimming_pool' },
  { key: 'cemetery', emoji: '🪦', tint: '#b9c7a8', match: lu('cemetery') },
  { key: 'hospital', emoji: '🏥', tint: '#f0d0d0', match: lu('hospital') },
  { key: 'university', emoji: '🎓', tint: '#efe3c0', match: lu('university', 'college') },
  { key: 'school', emoji: '🏫', tint: '#efe3c0', match: lu('school', 'kindergarten') },
  { key: 'stadium', emoji: '🏟️', tint: '#c9e3b5', match: lu('stadium') },
  { key: 'pitch', emoji: '⚽', tint: '#c9e3b5', match: lu('pitch') },
  { key: 'theme_park', emoji: '🎢', tint: '#f2d7ef', match: lu('theme_park', 'zoo') },
  { key: 'railway', emoji: '🚃', tint: '#d6d0d8', match: lu('railway') },
  { key: 'golf', emoji: '⛳', tint: '#b8e0a0', match: lc('grass', 'golf_course') },
  { key: 'allotments', emoji: '🥬', tint: '#cfe6b0', match: lc('grass', 'allotments', 'garden') },
  { key: 'park', emoji: '🌳', tint: '#a8d896', match: lc('grass', 'park', 'recreation_ground', 'village_green') },
  { key: 'forest', emoji: '🌲', tint: '#8cc485', match: lc('wood') },
  { key: 'meadow', emoji: '🌼', tint: '#cfe8a8', match: lc('grass', 'meadow', 'grassland', 'heath', 'scrub', 'fell') },
  { key: 'grass', emoji: '🌱', tint: '#c4e4a4', match: lc('grass') },
  { key: 'vineyard', emoji: '🍇', tint: '#e2dcc0', match: lc('farmland', 'vineyard') },
  { key: 'orchard', emoji: '🌳', tint: '#cfe3a6', match: lc('farmland', 'orchard') },
  { key: 'farmland', emoji: '🌾', tint: '#eee3a8', match: lc('farmland') },
  { key: 'wetland', emoji: '🌿', tint: '#b6d8c4', match: lc('wetland') },
  { key: 'beach', emoji: '🏖️', tint: '#f3e4b5', match: lc('sand', 'beach') },
  { key: 'desert', emoji: '🏜️', tint: '#f0dcae', match: lc('sand') }, // dunes and sand away from beaches; also bare land in hot deserts
  { key: 'island', emoji: '🏝️', tint: '#f3e4b5', match: () => false }, // set by the islet rule in warm seas
  { key: 'rock', emoji: '🪨', tint: '#cfcac2', match: lc('rock') },
  { key: 'ice', emoji: '🧊', tint: '#e6f2f8', match: lc('ice') },
  { key: 'construction', emoji: '🏗️', tint: '#ddd2bf', match: lu('construction', 'brownfield') },
  { key: 'military', emoji: '🪖', tint: '#c8c4b0', match: lu('military') },
  { key: 'quarry', emoji: '⛏️', tint: '#d4c8b8', match: lu('quarry') },
  { key: 'retail', emoji: '🛍️', tint: '#f0cfc4', match: lu('retail') },
  { key: 'commercial', emoji: '🏢', tint: '#e8cbc8', match: lu('commercial') },
  { key: 'industrial', emoji: '🏭', tint: '#d8cfe0', match: lu('industrial', 'garages') },
  { key: 'residential', emoji: '🏘️', tint: '#ecdcc8', match: lu('residential') },
];

/** Number of leading AREA_CLASSES entries that are water. */
export const WATER_CLASSES = 2;

/** Land with no area class: picked from local road density instead. */
export const LAND_BY_DENSITY = [
  { key: 'city', emoji: '🏙️', tint: '#e4cfc0', minKmPerKm2: 22 },
  { key: 'town', emoji: '🏘️', tint: '#ecdcc8', minKmPerKm2: 9 },
  { key: 'green', emoji: '🌿', tint: '#cde4b8', minKmPerKm2: 0 },
];

export interface LineClass {
  key: string;
  emoji: string | null; // used in "emoji" line mode (null = not shown there)
  style: 'double' | 'heavy' | 'light' | 'dotted';
  color: string;
  width: number; // fraction of cell size, for "strokes" mode
  match: (f: GridFeature) => boolean;
  /** only drawn when cells are at most this many metres (smaller roads appear as you zoom in) */
  maxCellM?: number;
}

const tr = (...cls: string[]) => (f: GridFeature) =>
  f.layer === 'transportation' && f.type === 2 && cls.includes(String(f.props.class)) && f.props.brunnel !== 'tunnel';

/** Line classes in priority order: the first one present in a cell is the one shown. */
export const LINE_CLASSES: LineClass[] = [
  {
    key: 'rail',
    emoji: '🛤️',
    style: 'double',
    color: '#3b3346',
    width: 0.09,
    match: (f) => tr('rail')(f) && !f.props.service && f.props.subclass !== 'tram',
  },
  { key: 'motorway', emoji: '🛣️', style: 'heavy', color: '#d9622b', width: 0.24, match: tr('motorway') },
  { key: 'trunk', emoji: '🛣️', style: 'heavy', color: '#e8973f', width: 0.2, match: tr('trunk') },
  { key: 'primary', emoji: null, style: 'light', color: '#a89c8e', width: 0.13, match: tr('primary') },
  // Smaller roads, once the cells are small enough to show them (in Stockholm: 1, 2 and 3 levels in).
  { key: 'secondary', emoji: null, style: 'light', color: '#8c8072', width: 0.11, match: tr('secondary'), maxCellM: 90 },
  { key: 'tertiary', emoji: null, style: 'light', color: '#988d80', width: 0.09, match: tr('tertiary'), maxCellM: 45 },
  { key: 'minor', emoji: null, style: 'light', color: '#ada396', width: 0.07, match: tr('minor'), maxCellM: 22 },
];

/** Minor roads that only count towards urban density. */
export const isDensityRoad = (f: GridFeature) =>
  f.layer === 'transportation' &&
  f.type === 2 &&
  (['minor', 'tertiary', 'secondary', 'service'].includes(String(f.props.class)) ||
    (f.props.class === 'path' && f.props.subclass === 'pedestrian')); // old-town alleys

export const BRIDGE_EMOJI = '🌉';

/** Every area emoji a cell can have: AREA_CLASSES followed by LAND_BY_DENSITY. Cells store an index into this. */
export const CELL_CLASSES: { key: string; emoji: string; tint: string }[] = [...AREA_CLASSES, ...LAND_BY_DENSITY];
export const CITY_CLASS = AREA_CLASSES.length; // index of LAND_BY_DENSITY[0]
