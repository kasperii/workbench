// Persistent cache of built chunks in IndexedDB, so places you've seen load instantly,
// even after a reload. Used from the workers. Failures just mean "not cached".
const DB_NAME = 'emojimap';
const STORE = 'chunks';
const MAX_ENTRIES = 6000; // ~15 KB each → ~90 MB at most; the oldest half goes when full

let dbp: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  dbp ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbp;
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  const d = await db();
  if (!d) return undefined;
  return new Promise((resolve) => {
    const req = d.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve((req.result as { v: T } | undefined)?.v);
    req.onerror = () => resolve(undefined);
  });
}

let puts = 0;
export async function cachePut(key: string, v: unknown) {
  const d = await db();
  if (!d) return;
  try {
    d.transaction(STORE, 'readwrite').objectStore(STORE).put({ t: Date.now(), v }, key);
  } catch {
    return;
  }
  if (++puts % 200 === 1) prune(d);
}

function prune(d: IDBDatabase) {
  const store = d.transaction(STORE, 'readwrite').objectStore(STORE);
  const count = store.count();
  count.onsuccess = () => {
    if (count.result <= MAX_ENTRIES) return;
    const ages: [IDBValidKey, number][] = [];
    const cur = store.openCursor();
    cur.onsuccess = () => {
      const c = cur.result;
      if (c) { ages.push([c.key, (c.value as { t: number }).t]); c.continue(); return; }
      ages.sort((a, b) => a[1] - b[1]);
      const tx = d.transaction(STORE, 'readwrite').objectStore(STORE);
      for (const [k] of ages.slice(0, ages.length >> 1)) tx.delete(k);
    };
  };
}

export async function cacheClear() {
  const d = await db();
  d?.transaction(STORE, 'readwrite').objectStore(STORE).clear();
}
