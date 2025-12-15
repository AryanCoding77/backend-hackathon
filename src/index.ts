/**
 * Main Entry Point - Motia Runtime
 * 
 * This file demonstrates how Motia replaces traditional backend stacks:
 * - No Express/Fastify (Motia handles HTTP)
 * - No Redis (Motia provides durable state)
 * - No cron jobs (Motia schedules background steps)
 * - No message queues (Motia handles async execution)
 * 
 * Everything is built using a single primitive: Steps
 */

import { handleCheckRequest } from './api/checkEndpoint';
import { handleStatusRequest } from './api/statusEndpoint';
import { handleUsageRequest } from './api/usageEndpoint';
import { resetExpiredCounters } from './background/counterReset';
import { autoUnblockExpiredUsers } from './background/autoUnblock';
import { Logger } from './utils/logger';

/**
 * Motia Application Configuration
 */
export const app = {
  name: 'rate-limiter-saas',
  version: '1.0.0',

  /**
   * API Routes - Each route is a Motia Step
   */
  routes: {
    'POST /check': handleCheckRequest,
    'GET /status/:apiKey': handleStatusRequest,
    'GET /usage/:apiKey': handleUsageRequest,
  },

  /**
   * Background Jobs - Scheduled Motia Steps
   * These replace cron jobs and message queues
   */
  backgroundJobs: [
    {
      name: 'reset-expired-counters',
      handler: resetExpiredCounters,
      schedule: '*/1 * * * *', // Every minute
      config: {
        intervalMs: 60000,
        batchSize: 100,
      },
    },
    {
      name: 'auto-unblock-users',
      handler: autoUnblockExpiredUsers,
      schedule: '*/30 * * * * *', // Every 30 seconds
      config: {
        checkIntervalMs: 30000,
      },
    },
  ],
};

/**
 * Application startup
 */
export async function main() {
  Logger.info('application_starting', {
    name: app.name,
    version: app.version,
  });

  // Motia runtime handles all the infrastructure
  // No need to set up Express, Redis, databases, etc.

  Logger.info('application_ready', {
    routes: Object.keys(app.routes),
    backgroundJobs: app.backgroundJobs.map((j) => j.name),
  });
}

// Start the application
if (require.main === module) {
  main().catch((error) => {
    Logger.error('application_failed_to_start', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  });
}
