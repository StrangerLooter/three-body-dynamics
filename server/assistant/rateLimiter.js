/**
 * Best-effort per-instance sliding-window IP rate limiter for serverless functions.
 * Note: Serverless instances do not share memory; for strict distributed quotas,
 * back this with Upstash Redis or Vercel KV.
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const buckets = new Map();

export function getClientIp(req) {
  // Prefer Vercel's edge-verified header before falling back to generic x-forwarded-for
  const vercelIp = req.headers?.['x-vercel-forwarded-for'];
  if (typeof vercelIp === 'string' && vercelIp.trim()) {
    return vercelIp.split(',')[0].trim();
  }
  const fwd = req.headers?.['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function checkRateLimit(ip, now = Date.now()) {
  const key = ip || 'unknown';
  const cutoff = now - WINDOW_MS;
  const timestamps = (buckets.get(key) || []).filter((t) => t > cutoff);

  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = timestamps[0];
    const retryAfterMs = Math.max(1000, oldest + WINDOW_MS - now);
    buckets.set(key, timestamps);
    return { allowed: false, retryAfterMs, remaining: 0 };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);

  // Bound map size in long-lived containers
  if (buckets.size > 2000) {
    const firstKey = buckets.keys().next().value;
    buckets.delete(firstKey);
  }

  return {
    allowed: true,
    retryAfterMs: 0,
    remaining: MAX_REQUESTS_PER_WINDOW - timestamps.length,
  };
}
