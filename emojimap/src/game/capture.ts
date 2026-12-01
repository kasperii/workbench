// The capture game: a persistent collection of caught animals.
import { CATCHABLE } from '../alive/habitat';

const KEY = 'emojimap:caught:v1';

export class Collection {
  counts: Record<string, number> = {};

  constructor() {
    try {
      this.counts = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    } catch {
      this.counts = {};
    }
  }

  get total(): number {
    return Object.values(this.counts).reduce((a, b) => a + b, 0);
  }

  get species(): number {
    return Object.keys(this.counts).length;
  }

  add(name: string) {
    this.counts[name] = (this.counts[name] ?? 0) + 1;
    localStorage.setItem(KEY, JSON.stringify(this.counts));
  }

  /** Every species: caught ones with their count, the rest as unknown. */
  entries(): { emoji: string; name: string; n: number; food: boolean }[] {
    return CATCHABLE.map((s) => ({
      emoji: s.emoji,
      name: s.name,
      n: this.counts[s.name] ?? 0,
      food: s.group === 'food',
    }));
  }
}
