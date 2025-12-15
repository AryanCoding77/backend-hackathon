/**
 * State Management Layer
 * 
 * Motia's durable state is the foundation of the system.
 * All state operations are atomic and survive failures.
 * This replaces Redis, databases, and distributed caches.
 */

import {
  RateLimitState,
  AbuseDetectionState,
  ApiKeyMetadata,
  RATE_LIMITS,
  ABUSE_THRESHOLDS,
} from './schemas';
import { Logger } from '../utils/logger';

// In-memory storage (simulating Motia's durable state)
const rateLimitStore = new Map<string, RateLimitState>();
const abuseStateStore = new Map<string, AbuseDetectionState>();
const apiKeyMetadataStore = new Map<string, ApiKeyMetadata>();

export class StateManager {
  /**
   * Get or initialize rate limit state for an API key
   */
  static async getRateLimitState(
    apiKey: string,
    plan: 'free' | 'pro' | 'enterprise'
  ): Promise<RateLimitState> {
    const existing = rateLimitStore.get(apiKey);
    if (existing) {
      return existing;
    }

    const config = RATE_LIMITS[plan];
    const now = Date.now();

    const newState: RateLimitState = {
      apiKey,
      requestCount: 0,
      windowStartTime: now,
      windowDurationMs: config.windowDurationMs,
      maxRequests: config.maxRequests,
    };

    rateLimitStore.set(apiKey, newState);
    return newState;
  }

  /**
   * Update rate limit state after a request
   */
  static async updateRateLimitState(state: RateLimitState): Promise<RateLimitState> {
    const now = Date.now();
    const windowElapsed = now - state.windowStartTime;

    let updatedState: RateLimitState;

    // Reset window if expired
    if (windowElapsed >= state.windowDurationMs) {
      Logger.info('rate_limit_window_reset', {
        apiKey: state.apiKey,
        previousCount: state.requestCount,
      });

      updatedState = {
        ...state,
        requestCount: 1,
        windowStartTime: now,
      };
    } else {
      // Increment counter within current window
      updatedState = {
        ...state,
        requestCount: state.requestCount + 1,
      };
    }

    // Persist to store
    rateLimitStore.set(state.apiKey, updatedState);
    return updatedState;
  }

  /**
   * Check if rate limit is exceeded
   */
  static isRateLimitExceeded(state: RateLimitState): boolean {
    return state.requestCount > state.maxRequests;
  }

  /**
   * Get or initialize abuse detection state
   */
  static async getAbuseState(apiKey: string): Promise<AbuseDetectionState> {
    const existing = abuseStateStore.get(apiKey);
    if (existing) {
      return existing;
    }

    const newState: AbuseDetectionState = {
      apiKey,
      violationCount: 0,
      lastViolationTime: 0,
      abuseScore: 0,
      isBlocked: false,
      blockExpiry: null,
      blockReason: null,
    };

    abuseStateStore.set(apiKey, newState);
    return newState;
  }

  /**
   * Record a rate limit violation and update abuse score
   */
  static async recordViolation(state: AbuseDetectionState): Promise<AbuseDetectionState> {
    const now = Date.now();
    const timeSinceLastViolation = now - state.lastViolationTime;

    // Reset violation count if outside violation window
    let violationCount = state.violationCount;
    if (timeSinceLastViolation > ABUSE_THRESHOLDS.violationWindowMs) {
      violationCount = 0;
    }

    violationCount += 1;
    const abuseScore = state.abuseScore + 1;

    // Determine if user should be blocked
    const shouldBlock =
      violationCount >= ABUSE_THRESHOLDS.maxViolations ||
      abuseScore >= ABUSE_THRESHOLDS.abuseScoreThreshold;

    let updatedState: AbuseDetectionState;

    if (shouldBlock && !state.isBlocked) {
      const blockExpiry = now + ABUSE_THRESHOLDS.blockDurationMs;

      Logger.warn('user_blocked_for_abuse', {
        apiKey: state.apiKey,
        violationCount,
        abuseScore,
        blockExpiry,
      });

      updatedState = {
        ...state,
        violationCount,
        lastViolationTime: now,
        abuseScore,
        isBlocked: true,
        blockExpiry,
        blockReason: 'Excessive rate limit violations detected',
      };
    } else {
      updatedState = {
        ...state,
        violationCount,
        lastViolationTime: now,
        abuseScore,
      };
    }

    // Persist to store
    abuseStateStore.set(state.apiKey, updatedState);
    return updatedState;
  }

  /**
   * Check if user is currently blocked
   */
  static isBlocked(state: AbuseDetectionState): boolean {
    if (!state.isBlocked) return false;

    const now = Date.now();
    if (state.blockExpiry && now >= state.blockExpiry) {
      // Block has expired
      return false;
    }

    return true;
  }

  /**
   * Unblock a user after cooldown expires
   */
  static async unblockUser(state: AbuseDetectionState): Promise<AbuseDetectionState> {
    Logger.info('user_unblocked', {
      apiKey: state.apiKey,
      previousAbuseScore: state.abuseScore,
    });

    const updatedState = {
      ...state,
      isBlocked: false,
      blockExpiry: null,
      blockReason: null,
      violationCount: 0,
      // Keep abuse score for historical tracking
    };

    // Persist to store
    abuseStateStore.set(state.apiKey, updatedState);
    return updatedState;
  }

  /**
   * Get or create API key metadata
   */
  static async getApiKeyMetadata(apiKey: string): Promise<ApiKeyMetadata> {
    const existing = apiKeyMetadataStore.get(apiKey);
    if (existing) {
      return existing;
    }

    const newMetadata: ApiKeyMetadata = {
      apiKey,
      createdAt: Date.now(),
      plan: 'free', // Default plan
      isActive: true,
      totalRequests: 0,
      lastRequestTime: 0,
    };

    apiKeyMetadataStore.set(apiKey, newMetadata);
    return newMetadata;
  }

  /**
   * Update API key metadata after request
   */
  static async updateApiKeyMetadata(metadata: ApiKeyMetadata): Promise<ApiKeyMetadata> {
    const updatedMetadata = {
      ...metadata,
      totalRequests: metadata.totalRequests + 1,
      lastRequestTime: Date.now(),
    };

    // Persist to store
    apiKeyMetadataStore.set(metadata.apiKey, updatedMetadata);
    return updatedMetadata;
  }

  /**
   * Get all API keys (for background jobs)
   */
  static async getAllApiKeys(): Promise<string[]> {
    return Array.from(apiKeyMetadataStore.keys());
  }

  /**
   * Get all blocked users (for background jobs)
   */
  static async getBlockedUsers(): Promise<string[]> {
    const blocked: string[] = [];
    for (const [apiKey, state] of abuseStateStore.entries()) {
      if (state.isBlocked) {
        blocked.push(apiKey);
      }
    }
    return blocked;
  }
}
