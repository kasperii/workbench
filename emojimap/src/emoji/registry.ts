// Every emoji the app can show, and where it comes from. The emoji atlas reads this,
// so it stays in sync with the tables automatically.
import { VEHICLE_EMOJI } from '../alive/agents';
import { SPECIES } from '../alive/habitat';
import { NATURE_EMOJI } from '../alive/nature';
import { SKY_EMOJI } from '../data/weather';
import { LANDMARK_RULES } from '../grid/landmarks';
import { POI_TABLE } from './poi';
import { AREA_CLASSES, BRIDGE_EMOJI, LAND_BY_DENSITY, LINE_CLASSES } from './table';

export type Source = 'area' | 'line' | 'landmark' | 'poi' | 'animal' | 'vehicle' | 'effect' | 'nature' | 'weather';

export interface Use {
  source: Source;
  detail: string;
}

/** Compare emoji without the U+FE0F variation selector, which tables and datasets use inconsistently. */
export const normEmoji = (e: string) => e.replace(/️/g, '');

export function emojiRegistry(): Map<string, Use[]> {
  const m = new Map<string, Use[]>();
  const add = (emoji: string, source: Source, detail: string) => {
    const k = normEmoji(emoji);
    const list = m.get(k) ?? [];
    if (!list.some((u) => u.source === source && u.detail === detail)) list.push({ source, detail });
    m.set(k, list);
  };
  for (const a of AREA_CLASSES) add(a.emoji, 'area', a.key);
  for (const d of LAND_BY_DENSITY) add(d.emoji, 'area', `${d.key} (by road density)`);
  for (const l of LINE_CLASSES) if (l.emoji) add(l.emoji, 'line', l.key);
  add(BRIDGE_EMOJI, 'line', 'line crossing water');
  for (const r of LANDMARK_RULES) for (const e of r.emojis) add(e, 'landmark', r.label);
  for (const [k, p] of Object.entries(POI_TABLE)) add(p.emoji, 'poi', k);
  for (const s of SPECIES) {
    if (s.group === 'food') { add(s.emoji, 'nature', 'catchable food in towns, by region'); continue; }
    add(s.emoji, s.group === 'vehicle' ? 'vehicle' : 'animal', s.name);
    if (s.face) add(s.face, 'animal', `${s.name} (face, as it appears)`);
  }
  const TRAINS = ['🚆', '🚃', '🚄', '🚅', '🚂'];
  for (const v of VEHICLE_EMOJI) add(v, 'vehicle', TRAINS.includes(v) ? 'train (high-speed in Japan, China, Korea, parts of Europe)' : 'road traffic (mix varies by region)');
  for (const [e, d] of NATURE_EMOJI) add(e, 'nature', d);
  add('🗻', 'poi', 'Mount Fuji');
  add('🌋', 'poi', 'volcano (map peaks)');
  add('🏔️', 'poi', 'peak ≥ 2500 m');
  add('⛰️', 'poi', 'peak ≥ 500 m');
  add('🏞️', 'poi', 'national park');
  for (const [sky, [day, night]] of Object.entries(SKY_EMOJI)) { add(day, 'weather', `${sky} (header)`); add(night, 'weather', `${sky} at night (header)`); }
  add('❄️', 'weather', 'falling snow');
  add('💧', 'weather', 'rain');
  add('☁️', 'weather', 'drifting clouds');
  add('🌫️', 'weather', 'fog banks');
  add('💨', 'weather', 'wind dashes');
  add('🍃', 'weather', 'leaves blowing off trees in the wind');
  add('⚡', 'weather', 'lightning in storms');
  add('🌊', 'effect', 'waves and surf');
  add('💦', 'effect', 'fish splash');
  add('✨', 'effect', 'capture puff');
  return m;
}
