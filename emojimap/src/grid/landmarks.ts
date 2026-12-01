// Landmark pass: score notable places, then place them by priority.
// Placement in the global grid lives in world/landmarkStore.ts.
import type { RawLandmark } from '../data/overpass';

export interface LandmarkType {
  emoji: string;
  weight: number;
}

const RELIGION: Record<string, string> = { muslim: '🕌', jewish: '🕍', buddhist: '🛕', hindu: '🛕', shinto: '⛩️', sikh: '🪯' };
const relig = (t: Record<string, string>) => RELIGION[t.religion] ?? '⛪';
const isPalace = (t: Record<string, string>) =>
  t.castle_type === 'palace' || t.building === 'palace' || /slott|palace|castle|palast|palais|palacio/i.test(t.name ?? '');

interface Rule {
  label: string;
  /** every emoji this rule can produce (for the emoji atlas) */
  emojis: string[];
  test: (t: Record<string, string>) => boolean;
  type: (t: Record<string, string>) => LandmarkType;
}

/** What a landmark is. Order matters: the first matching rule wins. Tweak weights here. */
const ele = (t: Record<string, string>) => parseFloat(t.ele ?? '0') || 0;

export const LANDMARK_RULES: Rule[] = [
  {
    label: 'Mount Fuji',
    emojis: ['🗻'],
    test: (t) => t.wikidata === 'Q39231' || (/富士山|^Mount Fuji$/.test(t.name ?? '') && ele(t) > 3000),
    type: () => ({ emoji: '🗻', weight: 30 }),
  },
  { label: 'volcano', emojis: ['🌋'], test: (t) => t.natural === 'volcano', type: (t) => ({ emoji: '🌋', weight: 4 + ele(t) / 1000 }) },
  {
    label: 'mountain peak',
    emojis: ['🏔️', '⛰️'],
    test: (t) => t.natural === 'peak' && ele(t) >= 800,
    type: (t) => (ele(t) >= 2500 ? { emoji: '🏔️', weight: 2 + ele(t) / 1500 } : { emoji: '⛰️', weight: 1.5 }),
  },
  { label: 'town hall', emojis: ['🏛️'], test: (t) => t.amenity === 'townhall', type: () => ({ emoji: '🏛️', weight: 10 }) },
  { label: 'airport', emojis: ['✈️'], test: (t) => t.aeroway === 'aerodrome', type: () => ({ emoji: '✈️', weight: 8 }) },
  {
    label: 'palace / castle',
    emojis: ['🏰'],
    test: (t) => t.historic === 'castle' || t.building === 'palace',
    type: (t) => ({ emoji: '🏰', weight: isPalace(t) ? 9 : 4 }),
  },
  { label: 'parliament / historic government', emojis: ['🏛️'], test: (t) => t.building === 'government' && !!t.historic, type: () => ({ emoji: '🏛️', weight: 7 }) },
  { label: 'cathedral', emojis: Object.values(RELIGION).concat('⛪'), test: (t) => t.building === 'cathedral', type: (t) => ({ emoji: relig(t), weight: 8 }) },
  {
    label: 'place of worship',
    emojis: Object.values(RELIGION).concat('⛪'),
    test: (t) => t.amenity === 'place_of_worship' || t.building === 'church' || t.historic === 'church',
    type: (t) => ({ emoji: relig(t), weight: 5 }),
  },
  { label: 'historic ship', emojis: ['🚢'], test: (t) => t.historic === 'ship', type: () => ({ emoji: '🚢', weight: 7 }) },
  { label: 'tower', emojis: ['🗼'], test: (t) => t.man_made === 'tower', type: () => ({ emoji: '🗼', weight: 7 }) },
  { label: 'railway station', emojis: ['🚉'], test: (t) => t.railway === 'station', type: () => ({ emoji: '🚉', weight: 6 }) },
  { label: 'stadium', emojis: ['🏟️'], test: (t) => t.leisure === 'stadium', type: () => ({ emoji: '🏟️', weight: 6 }) },
  { label: 'theme park', emojis: ['🎢'], test: (t) => t.tourism === 'theme_park', type: () => ({ emoji: '🎢', weight: 5 }) },
  { label: 'zoo', emojis: ['🦁'], test: (t) => t.tourism === 'zoo', type: () => ({ emoji: '🦁', weight: 5 }) },
  { label: 'theatre / opera', emojis: ['🎭'], test: (t) => t.amenity === 'theatre', type: () => ({ emoji: '🎭', weight: 4 }) },
  { label: 'museum', emojis: ['🖼️'], test: (t) => t.tourism === 'museum', type: () => ({ emoji: '🖼️', weight: 4 }) },
  { label: 'university', emojis: ['🎓'], test: (t) => t.amenity === 'university', type: () => ({ emoji: '🎓', weight: 3 }) },
  { label: 'hospital', emojis: ['🏥'], test: (t) => t.amenity === 'hospital', type: () => ({ emoji: '🏥', weight: 3 }) },
  { label: 'monument', emojis: ['🗿'], test: (t) => t.historic === 'monument', type: () => ({ emoji: '🗿', weight: 3 }) },
  { label: 'memorial', emojis: ['🗿'], test: (t) => t.historic === 'memorial', type: () => ({ emoji: '🗿', weight: 1.5 }) },
  { label: 'government office', emojis: ['🏛️'], test: (t) => t.office === 'government' || t.building === 'government', type: () => ({ emoji: '🏛️', weight: 1 }) },
];

export function classify(t: Record<string, string>): LandmarkType | null {
  const rule = LANDMARK_RULES.find((r) => r.test(t));
  return rule ? rule.type(t) : null;
}

/** Fame: how many languages the name is translated into, plus wikipedia, plus footprint size. */
export function score(l: RawLandmark, type: LandmarkType): number {
  const langs = Object.keys(l.tags).filter((k) => /^name:[a-z]{2,3}$/.test(k)).length;
  const fame = 1 + Math.min(langs, 25) * 0.25 + (l.tags.wikipedia ? 0.5 : 0) + Math.log2(1 + l.areaKm2 * 50) * 0.5;
  return type.weight * fame;
}
