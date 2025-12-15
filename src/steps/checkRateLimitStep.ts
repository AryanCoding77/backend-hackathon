/**
 * Check Rate Limit Step
 * 
 * This is a Motia Step that handles the POST /check endpoint.
 * It demonstrates:
 * - Using durable state (ctx.state)
 * - Structured logging (ctx.log)
 * - Atomic state updates
 * - Automatic retry on failure
 */

import { Step, StepContext, ValidationError } from '../motia/runtime';
import { RateLimitState, AbuseDetectionState, ApiKeyMetadata, RATE_LIMITS, ABUSE_THRESHOLDS } from '../state/schemas';

export interface CheckRequest {
  apiKey: string;
  clientId?: string;
  metadata?: Record<string, any>;
}

export interface CheckResponse {
  allowed: boolean;
  reason?: string;
  rateLimitInfo?: {
    limit: number;
    remaining: number;
    resetAt: number;
  };
  retryAfter?: number;
}

/**
 * Main Rate Limit Check Step
 * 
 * This Step:
 * 1. Validates the API key
 * 2. Checks if user is blocked (abuse detection)
 * 3. Checks rate limit
 * 4. Updates state atomically
 * 5. Returns allow/block decision
 */
export const checkRateLimitStep: Step<CheckRequest, CheckResponse> = async (
  input,
  ctx: StepContext
): Promise<CheckResponse> => {
  const startTime = Date.now();
  
  // Step 1: Validate input
  if (!input.apiKey || typeof input.apiKey !== 'string' || input.apiKey.length < 8) {
    throw new ValidationError('Invalid API key format');
  }
  
  const { apiKey } = input;
  
  ctx.log.info('rate_limit_check_started', {
    apiKey,
    clientId: input.clientId,
    executionId: ctx.execution.id,
  });
  
  // Step 2: Get API key metadata from durable state
  let metadata = await ctx.state.get<ApiKeyMetadata>('apiKeys', apiKey);
  if (!metadata) {
    // Initialize new API key
    metadata = {
      apiKey,
      createdAt: Date.now(),
      plan: 'free',
      isActive: true,
      totalRequests: 0,
      lastRequestTime: 0,
    };
    await ctx.state.set('apiKeys', apiKey, metadata);
  }
  
  if (!metadata.isActive) {
    ctx.log.warn('inactive_api_key_rejected', { apiKey });
    return {
      allowed: false,
      reason: 'API key is inactive',
    };
  }
  
  // Step 3: Check abuse detection state
  let abuseState = await ctx.state.get<AbuseDetectionState>('abuseDetection', apiKey);
  if (!abuseState) {
    abuseState = {
      apiKey,
      violationCount: 0,
      lastViolationTime: 0,
      abuseScore: 0,
      isBlocked: false,
      blockExpiry: null,
      blockReason: null,
    };
    await ctx.state.set('abuseDetection', apiKey, abuseState);
  }
  
  // Check if user is currently blocked
  if (abuseState.isBlocked && abuseState.blockExpiry) {
    const now = Date.now();
    if (now < abuseState.blockExpiry) {
      const retryAfter = Math.ceil((abuseState.blockExpiry - now) / 1000);
      
      ctx.log.warn('blocked_user_request_rejected', {
        apiKey,
        blockReason: abuseState.blockReason,
        retryAfter,
      });
      
      return {
        allowed: false,
        reason: abuseState.blockReason || 'User is temporarily blocked',
        retryAfter,
      };
    }
  }
  
  // Step 4: Check rate limit
  const config = RATE_LIMITS[metadata.plan];
  let rateLimitState = await ctx.state.get<RateLimitState>('rateLimits', apiKey);
  
  if (!rateLimitState) {
    rateLimitState = {
      apiKey,
      requestCount: 0,
      windowStartTime: Date.now(),
      windowDurationMs: config.windowDurationMs,
      maxRequests: config.maxRequests,
    };
  }
  
  // Check if window has expired
  const now = Date.now();
  const windowElapsed = now - rateLimitState.windowStartTime;
  
  if (windowElapsed >= rateLimitState.windowDurationMs) {
    // Reset window
    ctx.log.info('rate_limit_window_reset', {
      apiKey,
      previousCount: rateLimitState.requestCount,
    });
    
    rateLimitState = {
      ...rateLimitState,
      requestCount: 1,
      windowStartTime: now,
    };
  } else {
    // Increment counter
    rateLimitState = {
      ...rateLimitState,
      requestCount: rateLimitState.requestCount + 1,
    };
  }
  
  // Check if limit exceeded
  if (rateLimitState.requestCount > rateLimitState.maxRequests) {
    // Record violation for abuse detection
    const timeSinceLastViolation = now - abuseState.lastViolationTime;
    let violationCount = abuseState.violationCount;
    
    if (timeSinceLastViolation > ABUSE_THRESHOLDS.violationWindowMs) {
      violationCount = 0;
    }
    
    violationCount += 1;
    const abuseScore = abuseState.abuseScore + 1;
    
    // Check if should block
    const shouldBlock =
      violationCount >= ABUSE_THRESHOLDS.maxViolations ||
      abuseScore >= ABUSE_THRESHOLDS.abuseScoreThreshold;
    
    if (shouldBlock && !abuseState.isBlocked) {
      const blockExpiry = now + ABUSE_THRESHOLDS.blockDurationMs;
      
      abuseState = {
        ...abuseState,
        violationCount,
        lastViolationTime: now,
        abuseScore,
        isBlocked: true,
        blockExpiry,
        blockReason: 'Excessive rate limit violations detected',
      };
      
      ctx.log.warn('user_blocked_for_abuse', {
        apiKey,
        violationCount,
        abuseScore,
        blockExpiry,
      });
    } else {
      abuseState = {
        ...abuseState,
        violationCount,
        lastViolationTime: now,
        abuseScore,
      };
    }
    
    // Persist updated states
    await ctx.state.set('rateLimits', apiKey, rateLimitState);
    await ctx.state.set('abuseDetection', apiKey, abuseState);
    
    const resetAt = rateLimitState.windowStartTime + rateLimitState.windowDurationMs;
    const retryAfter = Math.ceil((resetAt - now) / 1000);
    
    ctx.log.warn('rate_limit_exceeded', {
      apiKey,
      requestCount: rateLimitState.requestCount,
      limit: rateLimitState.maxRequests,
      violationCount: abuseState.violationCount,
      duration: Date.now() - startTime,
    });
    
    return {
      allowed: false,
      reason: 'Rate limit exceeded',
      rateLimitInfo: {
        limit: rateLimitState.maxRequests,
        remaining: 0,
        resetAt,
      },
      retryAfter,
    };
  }
  
  // Step 5: Request allowed - update metadata and persist all state
  metadata = {
    ...metadata,
    totalRequests: metadata.totalRequests + 1,
    lastRequestTime: now,
  };
  
  // Atomic state updates
  await ctx.state.set('rateLimits', apiKey, rateLimitState);
  await ctx.state.set('apiKeys', apiKey, metadata);
  
  const remaining = rateLimitState.maxRequests - rateLimitState.requestCount;
  const resetAt = rateLimitState.windowStartTime + rateLimitState.windowDurationMs;
  
  ctx.log.info('rate_limit_check_allowed', {
    apiKey,
    requestCount: rateLimitState.requestCount,
    remaining,
    duration: Date.now() - startTime,
  });
  
  return {
    allowed: true,
    rateLimitInfo: {
      limit: rateLimitState.maxRequests,
      remaining,
      resetAt,
    },
  };
};
