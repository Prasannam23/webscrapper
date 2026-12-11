// Tiny in-memory limiter: 10 requests per minute per IP.
// On serverless hosts each instance has its own memory, so this is best-effort
// protection for the free API key, not a hard guarantee.
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 10;
const hits = new Map();

export function isRateLimited(key) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);

  // Keep the map from growing forever.
  if (hits.size > 1000) {
    for (const [k, times] of hits) {
      if (now - times[times.length - 1] > WINDOW_MS) hits.delete(k);
    }
  }

  return recent.length > MAX_REQUESTS;
}
