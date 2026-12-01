// Streams chunks: a pool of workers builds them, nearest-to-camera first, and an LRU
// cache keeps recent ones so moving back is instant.
// - Two passes: the base (land, water, lines) shows first; POIs from the heavy z14
//   tiles follow when the base doesn't already carry them.
// - Neighbouring chunks go to the same worker, so the tiles they share are fetched and
//   decoded once. Each worker runs a few jobs at once, since they mostly wait on the network.
import type { ChunkData, ChunkOptions, ChunkPoi } from '../grid/chunk';
import { CHUNK, chunkKey } from '../grid/global';

type Kind = 'base' | 'pois';
interface Job {
  key: string;
  kind: Kind;
  Z: number;
  cx: number;
  cy: number;
  prio: number;
}

const MAX_CACHED = 400;
const PER_WORKER = 3;
const RETRY_MS = 4000;

export class ChunkStore {
  private workers: { w: Worker; busy: number }[] = [];
  private queue: Job[] = [];
  private inflight = new Map<number, Job & { version: number; started: number; wi: number }>();
  private pending = new Set<string>(); // `${kind}:${key}`
  private cache = new Map<string, ChunkData>();
  private failedUntil = new Map<string, number>();
  private nextId = 1;
  private version = 0;
  /** recent build timings, for tuning (window.emojimap.store.timings) */
  timings: Record<string, number>[] = [];
  useCache = true;
  onChunk: (d: ChunkData) => void = () => {};

  constructor(private opt: ChunkOptions) {
    const n = Math.max(2, Math.min(4, (navigator.hardwareConcurrency || 4) - 2));
    for (let k = 0; k < n; k++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.done(k, e.data);
      this.workers.push({ w, busy: 0 });
    }
  }

  private count(kind: Kind) {
    let n = 0;
    for (const j of this.queue) if (j.kind === kind) n++;
    for (const j of this.inflight.values()) if (j.kind === kind && j.version === this.version) n++;
    return n;
  }
  /** base chunks still to come */
  get loading() { return this.count('base'); }
  /** POI passes still to come */
  get loadingPlaces() { return this.count('pois'); }

  setOptions(opt: ChunkOptions) {
    this.opt = opt;
    this.version++;
    this.cache.clear();
    this.pending.clear();
    this.failedUntil.clear();
    this.queue = [];
  }

  clearPersistent() {
    this.workers[0].w.postMessage({ id: 0, kind: 'clear' });
  }

  get(Z: number, cx: number, cy: number): ChunkData | undefined {
    const key = chunkKey(Z, cx, cy);
    const d = this.cache.get(key);
    if (d) { this.cache.delete(key); this.cache.set(key, d); } // LRU touch
    return d;
  }

  /** Look up a cell by global coordinates. */
  cell(Z: number, gx: number, gy: number): { d: ChunkData; i: number } | null {
    const cx = Math.floor(gx / CHUNK), cy = Math.floor(gy / CHUNK);
    const d = this.cache.get(chunkKey(Z, cx, cy));
    if (!d) return null;
    return { d, i: (gy - cy * CHUNK) * CHUNK + (gx - cx * CHUNK) };
  }

  /** Replace the wish list: these chunks are wanted, lower prio = sooner. */
  want(jobs: { Z: number; cx: number; cy: number; prio: number; places?: boolean }[]) {
    const now = performance.now();
    const blocked = (id: string) => this.pending.has(id) || (this.failedUntil.get(id) ?? 0) > now;
    this.queue = [];
    for (const j of jobs) {
      const key = chunkKey(j.Z, j.cx, j.cy);
      const d = this.cache.get(key);
      if (!d) { if (!blocked('base:' + key)) this.queue.push({ ...j, key, kind: 'base' }); }
      // Places for a chunk come after the base of chunks one ring further out.
      else if (j.places && !d.poisDone && !blocked('pois:' + key)) this.queue.push({ ...j, key, kind: 'pois', prio: j.prio + 1.5 });
    }
    this.queue.sort((a, b) => a.prio - b.prio);
    this.pump();
  }

  /** Worker that owns this 2×2 block of chunks. */
  private home(cx: number, cy: number) {
    const h = Math.imul(cx >> 1, 73856093) ^ Math.imul(cy >> 1, 19349663);
    return ((h % this.workers.length) + this.workers.length) % this.workers.length;
  }

  private pump() {
    const rest: Job[] = [];
    for (const job of this.queue) {
      let wi = this.home(job.cx, job.cy);
      if (this.workers[wi].busy >= PER_WORKER) {
        wi = this.workers.findIndex((w) => w.busy === 0); // only steal for an idle worker
        if (wi < 0) { rest.push(job); continue; }
      }
      const id = this.nextId++;
      this.workers[wi].busy++;
      this.inflight.set(id, { ...job, version: this.version, started: performance.now(), wi });
      this.pending.add(`${job.kind}:${job.key}`);
      const msg: Record<string, unknown> = { id, kind: job.kind, Z: job.Z, cx: job.cx, cy: job.cy, opt: this.opt, useCache: this.useCache };
      if (job.kind === 'pois') msg.waterKind = this.cache.get(job.key)!.waterKind.slice();
      this.workers[wi].w.postMessage(msg);
    }
    this.queue = rest;
  }

  private done(wi: number, msg: { id: number; data?: ChunkData; pois?: ChunkPoi[]; error?: string }) {
    const job = this.inflight.get(msg.id);
    this.inflight.delete(msg.id);
    this.workers[wi].busy--;
    if (job && job.version === this.version) {
      const id = `${job.kind}:${job.key}`;
      this.pending.delete(id);
      if (msg.error) {
        console.warn('chunk failed', id, msg.error);
        this.failedUntil.set(id, performance.now() + RETRY_MS);
      } else if (msg.data) {
        this.timings.push({ ...msg.data.timing, wall: performance.now() - job.started });
        if (this.timings.length > 500) this.timings.splice(0, 250);
        this.cache.set(job.key, msg.data);
        while (this.cache.size > MAX_CACHED) this.cache.delete(this.cache.keys().next().value!);
        this.onChunk(msg.data);
      } else if (msg.pois) {
        const d = this.cache.get(job.key);
        if (d) {
          // A new object, so views that cache per chunk see that it changed.
          const next = { ...d, pois: msg.pois, poisDone: true };
          this.cache.set(job.key, next);
          this.onChunk(next);
        }
      }
    }
    this.pump();
  }
}
