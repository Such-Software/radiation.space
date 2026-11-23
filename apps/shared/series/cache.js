/**
 * Two caches under the series client (architecture 6.5).
 *
 * In memory: an LRU of parsed chunks within a byte budget, so nothing is fetched twice in a visit.
 * Pinned entries (the open day, the latest windows) are never evicted.
 *
 * On disk: Cache Storage, for files that no longer change. /live/ is revalidated on every request,
 * so the HTTP cache alone always costs a round trip; a closed day file or a closed rollup kept
 * here costs none. Each copy is stored with a fingerprint the archive index can confirm (a day
 * file's byte count; for a rollup, the bytes of the days under it), and a copy whose fingerprint no
 * longer matches the index (a late append, a backfill, a restore) is ignored and replaced. Where
 * Cache Storage is missing (an insecure origin, a one-file copy opened from disk, private
 * browsing), the store is a no-op and the network answers as before.
 */

/** In-memory LRU of chunks: get, set, pin, delete; evicts least recently used unpinned entries. */
export function createLRU(budgetBytes = 8e6) {
  const map = new Map(); // key -> { value, bytes, pinned }
  let bytes = 0;
  const evict = () => {
    for (const [k, e] of map) {
      if (bytes <= budgetBytes) break;
      if (e.pinned) continue;
      map.delete(k);
      bytes -= e.bytes;
    }
  };
  return {
    get(key) {
      const e = map.get(key);
      if (!e) return undefined;
      map.delete(key);
      map.set(key, e);
      return e.value;
    },
    /** Look without touching the order. */
    peek(key) {
      return map.get(key)?.value;
    },
    has: (key) => map.has(key),
    set(key, value, { pinned = false } = {}) {
      const old = map.get(key);
      if (old) {
        bytes -= old.bytes;
        map.delete(key);
      }
      const b = Math.max(0, Number(value && value.bytes) || 0);
      map.set(key, { value, bytes: b, pinned: pinned || !!(old && old.pinned) });
      bytes += b;
      evict();
      return value;
    },
    pin(key, on = true) {
      const e = map.get(key);
      if (e) e.pinned = on;
      if (!on) evict();
    },
    delete(key) {
      const e = map.get(key);
      if (!e) return false;
      bytes -= e.bytes;
      return map.delete(key);
    },
    keys: () => [...map.keys()],
    get bytes() {
      return bytes;
    },
    get size() {
      return map.size;
    },
  };
}

const FP = 'x-rs-fingerprint';

/**
 * Cache Storage for closed files. get(path, fp) resolves to the stored text when its fingerprint
 * equals fp, else null; put(path, text, fp) stores it. Never throws; without Cache Storage both
 * resolve to null and nothing is kept.
 */
export function createDiskCache({ name = 'rs-archive-v1', caches = globalThis.caches, base = '' } = {}) {
  let open = null;
  const store = () => {
    if (!caches || typeof caches.open !== 'function') return Promise.resolve(null);
    open ||= caches.open(name).catch(() => null);
    return open;
  };
  // Keys are absolute when a base is known, so two deployments on one origin do not mix.
  const keyOf = (path) => {
    try {
      return new URL(path, base || globalThis.location?.href || 'https://cache.invalid/').href;
    } catch {
      return path;
    }
  };
  return {
    async get(path, fp) {
      if (fp == null) return null;
      try {
        const c = await store();
        const res = c && (await c.match(keyOf(path)));
        if (!res || res.headers.get(FP) !== String(fp)) return null;
        return await res.text();
      } catch {
        return null;
      }
    },
    async put(path, text, fp) {
      if (fp == null) return false;
      try {
        const c = await store();
        if (!c) return false;
        await c.put(
          keyOf(path),
          new Response(text, { headers: { 'content-type': 'application/x-ndjson', [FP]: String(fp) } }),
        );
        return true;
      } catch {
        return false;
      }
    },
  };
}
