/**
 * GET /status/:apiKey - Get current status for an API key
 * 
 * Returns rate limit status, abuse detection info, and block status
 */

import { validateApiKey } from '../utils/validators';
import { StateManager } from '../state/stateManager';
import { Logger } from '../utils/logger';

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

/**
 * Motia Step: Get status for an API key
 */
export async function handleStatusRequest(request: any): Promise<StatusResponse> {
  try {
    const apiKey = validateApiKey(request.params.apiKey);

    Logger.info('status_check_requested', { apiKey });

    // Fetch all state in parallel (Motia optimizes this)
    const [metadata, rateLimitState, abuseState] = await Promise.all([
      StateManager.getApiKeyMetadata(apiKey),
      StateManager.getRateLimitState(apiKey, 'free'),
      StateManager.getAbuseState(apiKey),
    ]);

    const remaining = Math.max(0, rateLimitState.maxRequests - rateLimitState.requestCount);
    const resetAt = rateLimitState.windowStartTime + rateLimitState.windowDurationMs;

    return {
      apiKey,
      isActive: metadata.isActive,
      isBlocked: StateManager.isBlocked(abuseState),
      blockReason: abuseState.blockReason || undefined,
      blockExpiry: abuseState.blockExpiry || undefined,
      rateLimit: {
        limit: rateLimitState.maxRequests,
        current: rateLimitState.requestCount,
        remaining,
        resetAt,
      },
      abuse: {
        violationCount: abuseState.violationCount,
        abuseScore: abuseState.abuseScore,
        lastViolationTime: abuseState.lastViolationTime,
      },
      metadata: {
        plan: metadata.plan,
        totalRequests: metadata.totalRequests,
        lastRequestTime: metadata.lastRequestTime,
      },
    };
  } catch (error: any) {
    Logger.error('status_check_failed', {
      error: error.message,
    });

    throw error;
  }
}
