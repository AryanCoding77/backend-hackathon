/**
 * Get Status Step
 * 
 * Motia Step for GET /status/:apiKey endpoint
 * Demonstrates querying multiple durable state collections
 */

import { Step, StepContext, ValidationError } from '../motia/runtime';
import { RateLimitState, AbuseDetectionState, ApiKeyMetadata, RATE_LIMITS } from '../state/schemas';

export interface StatusResponse {
  apiKey: string;
  isActive: boolean;
  isBlocked: boolean;
  blockReason?: string;
  blockExpiry?: number;
  rateLimit: {
    limit: number;
    current: number;
    remaining: number;
    resetAt: number;
  };
  abuse: {
    violationCount: number;
    abuseScore: number;
    lastViolationTime: number;
  };
  metadata: {
    plan: string;
    totalRequests: number;
    lastRequestTime: number;
  };
}

export const getStatusStep: Step<{ apiKey: string }, StatusResponse> = async (
  input,
  ctx: StepContext
): Promise<StatusResponse> => {
  const { apiKey } = input;
  
  if (!apiKey || typeof apiKey !== 'string') {
    throw new ValidationError('API key is required');
  }
  
  ctx.log.info('status_check_requested', { apiKey });
  
  // Fetch all state in parallel (Motia optimizes this)
  const [metadata, rateLimitState, abuseState] = await Promise.all([
    ctx.state.get<ApiKeyMetadata>('apiKeys', apiKey),
    ctx.state.get<RateLimitState>('rateLimits', apiKey),
    ctx.state.get<AbuseDetectionState>('abuseDetection', apiKey),
  ]);
  
  // Initialize defaults if not found
  const meta = metadata || {
    apiKey,
    createdAt: Date.now(),
    plan: 'free',
    isActive: true,
    totalRequests: 0,
    lastRequestTime: 0,
  };
  
  const config = RATE_LIMITS[meta.plan];
  const rateLimit = rateLimitState || {
    apiKey,
    requestCount: 0,
    windowStartTime: Date.now(),
    windowDurationMs: config.windowDurationMs,
    maxRequests: config.maxRequests,
  };
  
  const abuse = abuseState || {
    apiKey,
    violationCount: 0,
    lastViolationTime: 0,
    abuseScore: 0,
    isBlocked: false,
    blockExpiry: null,
    blockReason: null,
  };
  
  const remaining = Math.max(0, rateLimit.maxRequests - rateLimit.requestCount);
  const resetAt = rateLimit.windowStartTime + rateLimit.windowDurationMs;
  
  return {
    apiKey,
    isActive: meta.isActive,
    isBlocked: abuse.isBlocked,
    blockReason: abuse.blockReason || undefined,
    blockExpiry: abuse.blockExpiry || undefined,
    rateLimit: {
      limit: rateLimit.maxRequests,
      current: rateLimit.requestCount,
      remaining,
      resetAt,
    },
    abuse: {
      violationCount: abuse.violationCount,
      abuseScore: abuse.abuseScore,
      lastViolationTime: abuse.lastViolationTime,
    },
    metadata: {
      plan: meta.plan,
      totalRequests: meta.totalRequests,
      lastRequestTime: meta.lastRequestTime,
    },
  };
};
