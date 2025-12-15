/**
 * Motia Application Entry Point
 * 
 * This is a pure Motia application that uses:
 * - Steps as the single primitive
 * - Durable state managed by Motia runtime
 * - Background Steps for scheduled tasks
 * - Built-in observability and streaming
 * 
 * NO Express, NO Redis, NO cron, NO queues
 */

import { MotiaApp, Step, BackgroundStep } from './motia/runtime';
import { checkRateLimitStep } from './steps/checkRateLimitStep';
import { getStatusStep } from './steps/getStatusStep';
import { getUsageStep } from './steps/getUsageStep';
import { resetCountersStep } from './steps/resetCountersStep';
import { autoUnblockStep } from './steps/autoUnblockStep';

/**
 * Motia Application Definition
 * 
 * This configuration tells Motia runtime:
 * - Which Steps handle which routes
 * - Which Background Steps to schedule
 * - Application metadata
 */
export const app: MotiaApp = {
  name: 'rate-limiter-saas',
  version: '1.0.0',
  
  /**
   * API Steps
   * Each route maps to a Step that Motia executes
   */
  steps: {
    // Rate limit check endpoint
    'POST /check': checkRateLimitStep,
    
    // Status endpoint
    'GET /status/:apiKey': getStatusStep,
    
    // Usage statistics endpoint
    'GET /usage/:apiKey': getUsageStep,
  },
  
  /**
   * Background Steps
   * Motia schedules these automatically
   * No cron jobs or message queues needed
   */
  backgroundSteps: [
    {
      name: 'reset-expired-counters',
      step: resetCountersStep,
      schedule: {
        cron: '*/1 * * * *', // Every 1 minute
      },
      config: {
        batchSize: 100,
      },
    },
    {
      name: 'auto-unblock-users',
      step: autoUnblockStep,
      schedule: {
        cron: '*/30 * * * * *', // Every 30 seconds
      },
    },
  ],
  
  /**
   * State Configuration
   * Tells Motia what durable state to manage
   */
  state: {
    // Rate limit counters per API key
    rateLimits: {
      type: 'map',
      keyType: 'string', // API key
      valueType: 'RateLimitState',
    },
    
    // Abuse detection state per API key
    abuseDetection: {
      type: 'map',
      keyType: 'string', // API key
      valueType: 'AbuseDetectionState',
    },
    
    // API key metadata
    apiKeys: {
      type: 'map',
      keyType: 'string', // API key
      valueType: 'ApiKeyMetadata',
    },
  },
  
  /**
   * Observability Configuration
   * Motia provides built-in logging and streaming
   */
  observability: {
    structuredLogs: true,
    streaming: true,
    metrics: true,
    tracing: true,
  },
};

/**
 * Export for Motia runtime
 * Motia CLI will load this and start the application
 */
export default app;
