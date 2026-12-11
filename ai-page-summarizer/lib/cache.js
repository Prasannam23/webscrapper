// Small TTL + size-capped cache so repeat URLs don't burn scrape time or free-tier AI quota.
const TTL_MS = 10 * 60_000;
const MAX_ENTRIES = 100;
const store = new Map();

export function cacheGet(key) {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > TTL_MS) { store.delete(key); return null; }
  store.delete(key); store.set(key, hit); // refresh recency
  return hit.value;
}

export function cacheSet(key, value) {
  store.set(key, { value, at: Date.now() });
  if (store.size > MAX_ENTRIES) store.delete(store.keys().next().value); // evict oldest
}
