interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

/**
 * Sliding-window in-memory rate limiter for auth, export, and agent payment endpoints.
 * NOTE: Process-local; for multi-instance production deployments replace with Redis/KV.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs = 60_000,
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { timestamps: [] };
    buckets.set(key, bucket);
  }

  bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  bucket.timestamps.push(now);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets.entries()) {
      if (v.timestamps.length === 0 || v.timestamps[v.timestamps.length - 1] <= cutoff) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/**
 * Extracts a client IP without trusting spoofable X-Forwarded-For headers by default.
 * Set AUTOMA_TRUST_PROXY=true ONLY when running behind a reverse proxy that strips
 * and appends the real client IP (uses the rightmost hop by default, or configure
 * AUTOMA_TRUST_PROXY_HOPS for multi-proxy chains).
 */
export function clientIpFromRequest(request: Request): string {
  const trustProxy = process.env.AUTOMA_TRUST_PROXY === "true";
  if (!trustProxy) {
    return "direct";
  }

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const realIp = request.headers.get("x-real-ip")?.trim();
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) {
    const hops = fwd
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      const configuredHops = Number.parseInt(
        process.env.AUTOMA_TRUST_PROXY_HOPS || "1",
        10,
      );
      const count = Number.isFinite(configuredHops) && configuredHops > 0 ? configuredHops : 1;
      const idx = Math.max(0, hops.length - count);
      return hops[idx] || realIp || "proxy-unknown";
    }
  }

  return realIp || "proxy-unknown";
}
