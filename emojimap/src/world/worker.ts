// Chunk-building worker: fetches and decodes tiles, rasterises, classifies.
// Handles several jobs at once (they mostly wait on the network) and keeps built
// chunks in IndexedDB.
import { cacheClear, cacheGet, cachePut } from '../data/chunkCache';
import { BUILD_VERSION, buildChunk, buildChunkPois, transferables, type ChunkData, type ChunkOptions, type ChunkPoi } from '../grid/chunk';

type Req =
  | { id: number; kind: 'base'; Z: number; cx: number; cy: number; opt: ChunkOptions; useCache: boolean }
  | { id: number; kind: 'pois'; Z: number; cx: number; cy: number; opt: ChunkOptions; useCache: boolean; waterKind: Uint8Array }
  | { id: number; kind: 'clear' };

const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

self.onmessage = async (e: MessageEvent<Req>) => {
  const req = e.data;
  if (req.kind === 'clear') return void (await cacheClear());
  const { id, Z, cx, cy, opt } = req;
  const key = `v${BUILD_VERSION}|${req.kind}|${JSON.stringify(opt)}|${Z}/${cx}/${cy}`;
  try {
    if (req.kind === 'base') {
      let data = req.useCache ? await cacheGet<ChunkData>(key) : undefined;
      if (data) data.timing = { cached: 1 };
      else {
        data = await buildChunk(Z, cx, cy, opt);
        if (req.useCache) await cachePut(key, data);
      }
      post({ id, data }, transferables(data));
    } else {
      let pois = req.useCache ? await cacheGet<ChunkPoi[]>(key) : undefined;
      if (!pois) {
        pois = await buildChunkPois(Z, cx, cy, opt, req.waterKind);
        if (req.useCache) await cachePut(key, pois);
      }
      post({ id, pois });
    }
  } catch (err) {
    post({ id, error: String(err) });
  }
};
