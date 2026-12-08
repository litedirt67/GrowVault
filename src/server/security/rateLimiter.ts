import type { Request, Response, NextFunction } from 'express';

export interface RateLimitOptions {
  name: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
}

interface BucketRecord {
  timestamps: number[];
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSeconds: number;
}

export interface RateLimiterStats {
  name: string;
  windowMs: number;
  maxRequests: number;
  activeClients: number;
  totalAllowed: number;
  totalRejected: number;
}

/**
 * Pure sliding-window rate limiter store (easy to unit-test deterministically).
 */
export class SlidingWindowLimiter {
  public readonly name: string;
  public readonly windowMs: number;
  public readonly maxRequests: number;
  public readonly message: string;
  private readonly buckets = new Map<string, BucketRecord>();
  private totalAllowed = 0;
  private totalRejected = 0;

  constructor(options: RateLimitOptions) {
    this.name = options.name;
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
    this.message =
      options.message ??
      'Terlalu banyak permintaan ke API. Mohon tunggu sebentar sebelum mencoba lagi.';
  }

  public consume(clientKey: string, now: number = Date.now()): RateLimitDecision {
    const key = (clientKey || 'unknown').slice(0, 64);
    const cutoff = now - this.windowMs;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      this.buckets.set(key, bucket);
    }

    // Evict expired timestamps outside the sliding window
    while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
      bucket.timestamps.shift();
    }

    if (bucket.timestamps.length >= this.maxRequests) {
      this.totalRejected += 1;
      const oldest = bucket.timestamps[0] ?? now;
      const resetAtMs = oldest + this.windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAtMs - now) / 1000));
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAtMs,
        retryAfterSeconds,
      };
    }

    bucket.timestamps.push(now);
    this.totalAllowed += 1;

    // Keep memory bounded against DDoS key churn
    if (this.buckets.size > 4000) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey) this.buckets.delete(oldestKey);
    }

    const oldest = bucket.timestamps[0] ?? now;
    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
      resetAtMs: oldest + this.windowMs,
      retryAfterSeconds: 0,
    };
  }

  public middleware() {
    return (req: Request, res: Response, next: NextFunction): void => {
      const ip = req.ip || req.socket.remoteAddress || 'unknown';
      const decision = this.consume(ip);

      res.setHeader('X-RateLimit-Policy', this.name);
      res.setHeader('X-RateLimit-Limit', String(decision.limit));
      res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)));

      if (!decision.allowed) {
        res.setHeader('Retry-After', String(decision.retryAfterSeconds));
        res.status(429).json({
          error: this.message,
          code: 'RATE_LIMIT_EXCEEDED',
          policy: this.name,
          retryAfterSeconds: decision.retryAfterSeconds,
        });
        return;
      }

      next();
    };
  }

  public getStats(now: number = Date.now()): RateLimiterStats {
    const cutoff = now - this.windowMs;
    let activeClients = 0;
    for (const [key, bucket] of this.buckets.entries()) {
      while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
        bucket.timestamps.shift();
      }
      if (bucket.timestamps.length > 0) {
        activeClients += 1;
      } else {
        this.buckets.delete(key);
      }
    }
    return {
      name: this.name,
      windowMs: this.windowMs,
      maxRequests: this.maxRequests,
      activeClients,
      totalAllowed: this.totalAllowed,
      totalRejected: this.totalRejected,
    };
  }
}
