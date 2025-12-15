/**
 * Get Usage Step
 * 
 * Motia Step for GET /usage/:apiKey endpoint
 * Returns detailed usage statistics
 */

import { Step, StepContext, ValidationError } from '../motia/runtime';
import { RateLimitState, AbuseDetectionState, ApiKeyMetadata, RATE_LIMITS } from '../state/schemas';

export interface UsageResponse {
  apiKey: string;
  plan: string;
  totalRequests: number;
  lastRequestTime: number;
  currentPeriod: {
    requestCount: number;
    limit: number;
    remaining: number;
    windowStart: number;
    windowEnd: number;
  };
  abuseMetrics: {
    totalViolations: number;
    currentAbuseScore: number;
    isBlocked: boolean;
  };
}

export const getUsageStep: Step<{ apiKey: string }, UsageResponse> = async (
  input,
  ctx: StepContext
): Promise<UsageResponse> => {
  const { apiKey } = input;
  
  if (!apiKey || typeof apiKey !== 'string') {
    throw new ValidationError('API key is required');
  }
  
  ctx.log.info('usage_check_requested', { apiKey });
  
  const [metadata, rateLimitState, abuseState] = await Promise.all([
    ctx.state.get<ApiKeyMetadata>('apiKeys', apiKey),
    ctx.state.get<RateLimitState>('rateLimits', apiKey),
    ctx.state.get<AbuseDetectionState>('abuseDetection', apiKey),
  ]);
  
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
  const windowEnd = rateLimit.windowStartTime + rateLimit.windowDurationMs;
  
  return {
    apiKey,
    plan: meta.plan,
    totalRequests: meta.totalRequests,
    lastRequestTime: meta.lastRequestTime,
    currentPeriod: {
      requestCount: rateLimit.requestCount,
      limit: rateLimit.maxRequests,
      remaining,
      windowStart: rateLimit.windowStartTime,
      windowEnd,
    },
    abuseMetrics: {
      totalViolations: abuse.violationCount,
      currentAbuseScore: abuse.abuseScore,
      isBlocked: abuse.isBlocked,
    },
  };
};
