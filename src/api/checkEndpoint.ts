/**
 * POST /check - Main rate limiting endpoint
 * 
 * This is the core API that client applications call to check
 * if a request should be allowed or blocked.
 * 
 * Motia Step Flow:
 * 1. Validate API key
 * 2. Check if user is blocked (abuse detection)
 * 3. Check rate limit
 * 4. Update state
 * 5. Return allow/block decision
 * 6. Log event for observability
 */

import { validateCheckRequest } from '../utils/validators';
import { StateManager } from '../state/stateManager';
import { Logger } from '../utils/logger';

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
  retryAfter?: number; // Seconds until unblock
}

/**
 * Motia Step: Handle rate limit check request
 * 
 * This single step replaces:
 * - Express middleware for validation
 * - Redis for rate limiting
 * - Database queries for state
 * - Message queue for async processing
 */
export async function handleCheckRequest(request: any): Promise<CheckResponse> {
  const startTime = Date.now();

  try {
    // Step 1: Validate request
    const { apiKey, clientId } = validateCheckRequest(request.body);

    Logger.info('rate_limit_check_started', {
      apiKey,
      clientId,
      timestamp: startTime,
    });

    // Step 2: Get API key metadata
    const metadata = await StateManager.getApiKeyMetadata(apiKey);

    if (!metadata.isActive) {
      Logger.warn('inactive_api_key_rejected', { apiKey });
      return {
        allowed: false,
        reason: 'API key is inactive',
      };
    }

    // Step 3: Check abuse detection state
    const abuseState = await StateManager.getAbuseState(apiKey);

    if (StateManager.isBlocked(abuseState)) {
      const retryAfter = abuseState.blockExpiry
        ? Math.ceil((abuseState.blockExpiry - Date.now()) / 1000)
        : 60;

      Logger.warn('blocked_user_request_rejected', {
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

    // Step 4: Check rate limit
    const rateLimitState = await StateManager.getRateLimitState(apiKey, metadata.plan);
    const updatedRateLimitState = await StateManager.updateRateLimitState(rateLimitState);

    const isExceeded = StateManager.isRateLimitExceeded(updatedRateLimitState);

    if (isExceeded) {
      // Step 5: Record violation for abuse detection
      const updatedAbuseState = await StateManager.recordViolation(abuseState);

      const resetAt = updatedRateLimitState.windowStartTime + updatedRateLimitState.windowDurationMs;
      const retryAfter = Math.ceil((resetAt - Date.now()) / 1000);

      Logger.warn('rate_limit_exceeded', {
        apiKey,
        requestCount: updatedRateLimitState.requestCount,
        limit: updatedRateLimitState.maxRequests,
        violationCount: updatedAbuseState.violationCount,
        abuseScore: updatedAbuseState.abuseScore,
      });

      return {
        allowed: false,
        reason: 'Rate limit exceeded',
        rateLimitInfo: {
          limit: updatedRateLimitState.maxRequests,
          remaining: 0,
          resetAt,
        },
        retryAfter,
      };
    }

    // Step 6: Request allowed - update metadata
    await StateManager.updateApiKeyMetadata(metadata);

    const remaining = updatedRateLimitState.maxRequests - updatedRateLimitState.requestCount;
    const resetAt = updatedRateLimitState.windowStartTime + updatedRateLimitState.windowDurationMs;

    Logger.info('rate_limit_check_allowed', {
      apiKey,
      requestCount: updatedRateLimitState.requestCount,
      remaining,
      duration: Date.now() - startTime,
    });

    return {
      allowed: true,
      rateLimitInfo: {
        limit: updatedRateLimitState.maxRequests,
        remaining,
        resetAt,
      },
    };
  } catch (error: any) {
    Logger.error('rate_limit_check_failed', {
      error: error.message,
      stack: error.stack,
    });

    return {
      allowed: false,
      reason: error.message || 'Internal error',
    };
  }
}
