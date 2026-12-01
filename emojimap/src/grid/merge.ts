// Merge blocks of near-identical cells into one bigger emoji (e.g. a 2×2 forest → one bigger 🌲).

export interface Block {
  c: number;
  r: number;
  size: number;
  emoji: string;
}

export interface Merged {
  blocks: Block[];
  /** cell index → 1 when the cell is drawn as part of a block */
  covered: Uint8Array;
}

/**
 * Greedy: largest size first, scanning row by row. Blocks are aligned to their size
 * (so they line up across chunks). A block is taken when every cell may merge and at
 * most `slack` cells per 4 (scaled to the block area) differ from its most common emoji.
 */
export function mergeBlocks(
  cols: number,
  rows: number,
  emojiAt: (i: number) => string,
  sizes: number[],
  canMerge: (i: number) => boolean,
  slack: number,
): Merged {
  const covered = new Uint8Array(cols * rows);
  const blocks: Block[] = [];
  for (const size of [...sizes].sort((a, b) => b - a)) {
    for (let r = 0; r + size <= rows; r += size) {
      for (let c = 0; c + size <= cols; c += size) {
        const counts = new Map<string, number>();
        let ok = true;
        for (let dr = 0; ok && dr < size; dr++) {
          for (let dc = 0; dc < size; dc++) {
            const i = (r + dr) * cols + c + dc;
            if (covered[i] || !canMerge(i)) { ok = false; break; }
            const e = emojiAt(i);
            counts.set(e, (counts.get(e) ?? 0) + 1);
          }
        }
        if (!ok) continue;
        let best = '', bestN = 0;
        for (const [e, k] of counts) if (k > bestN) { best = e; bestN = k; }
        if (size * size - bestN > Math.floor((slack * size * size) / 4)) continue;
        for (let dr = 0; dr < size; dr++) for (let dc = 0; dc < size; dc++) covered[(r + dr) * cols + c + dc] = 1;
        blocks.push({ c, r, size, emoji: best });
      }
    }
  }
  return { blocks, covered };
}
