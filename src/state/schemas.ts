/**
 * State Schemas for Durable Execution
 * 
 * Motia's durable state ensures all data survives restarts and failures.
 * This replaces Redis, databases, and in-memory caches with a single
 * durable execution model.
 */

export interface RateLimitState {
  apiKey: string;
  requestCount: number;
  windowStartTime: number; // Unix timestamp in ms
  windowDurationMs: number; // Rate limit window (e.g., 10000 for 10 seconds)
  maxRequests: number; // Max requests per window
}

export interface AbuseDetectionState {
  apiKey: string;
  violationCount: number; // Number of rate limit violations
  lastViolationTime: number;
  abuseScore: number; // Cumulative abuse score (increases with violations)
  isBlocked: boolean;
  blockExpiry: number | null; // Unix timestamp when block expires
  blockReason: string | null;
}

export interface ApiKeyMetadata {
  apiKey: string;
  createdAt: number;
  plan: 'free' | 'pro' | 'enterprise';
  isActive: boolean;
  totalRequests: number;
  lastRequestTime: number;
}

/**
 * Rate limit configuration per plan
 */
export const RATE_LIMITS = {
  free: {
    maxRequests: 10,
    windowDurationMs: 10000, // 10 seconds
  },
  pro: {
    maxRequests: 100,
    windowDurationMs: 10000,
  },
  enterprise: {
    maxRequests: 1000,
    windowDurationMs: 10000,
  },
} as const;

/**
 * Abuse detection thresholds
 */
export const ABUSE_THRESHOLDS = {
  maxViolations: 3, // Block after 3 violations in short time
  violationWindowMs: 60000, // 60 seconds
  blockDurationMs: 60000, // Block for 60 seconds
  abuseScoreThreshold: 10, // Block if abuse score exceeds this
} as const;
