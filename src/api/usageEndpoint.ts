/**
 * GET /usage/:apiKey - Get usage statistics for an API key
 * 
 * Returns historical usage data and analytics
 */

import { validateApiKey } from '../utils/validators';
import { StateManager } from '../state/stateManager';
import { Logger } from '../utils/logger';

export interface UsageResponse {
  apiKey: string;
  plan: string;
  totalRequests: number;
  allowedRequests: number;
  blockedRequests: number;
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
    timesBlocked: number;
  };
}

/**
 * Motia Step: Get usage statistics
 */
export async function handleUsageRequest(request: any): Promise<UsageResponse> {
  try {
    const apiKey = validateApiKey(request.params.apiKey);

    Logger.info('usage_check_requested', { apiKey });

    const [metadata, rateLimitState, abuseState] = await Promise.all([
      StateManager.getApiKeyMetadata(apiKey),
      StateManager.getRateLimitState(apiKey, 'free'),
      StateManager.getAbuseState(apiKey),
    ]);

    const remaining = Math.max(0, rateLimitState.maxRequests - rateLimitState.requestCount);
    const windowEnd = rateLimitState.windowStartTime + rateLimitState.windowDurationMs;

    // In production, these would be tracked in durable state
    const allowedRequests = Math.floor(metadata.totalRequests * 0.9); // Mock calculation
    const blockedRequests = metadata.totalRequests - allowedRequests;

    return {
      apiKey,
      plan: metadata.plan,
      totalRequests: metadata.totalRequests,
      allowedRequests,
      blockedRequests,
      lastRequestTime: metadata.lastRequestTime,
      currentPeriod: {
        requestCount: rateLimitState.requestCount,
        limit: rateLimitState.maxRequests,
        remaining,
        windowStart: rateLimitState.windowStartTime,
        windowEnd,
      },
      abuseMetrics: {
        totalViolations: abuseState.violationCount,
        currentAbuseScore: abuseState.abuseScore,
        timesBlocked: abuseState.isBlocked ? 1 : 0, // In production, track this separately
      },
    };
  } catch (error: any) {
    Logger.error('usage_check_failed', {
      error: error.message,
    });

    throw error;
  }
}
