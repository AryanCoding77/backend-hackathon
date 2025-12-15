/**
 * Background Job: Reset Rate Limit Counters
 * 
 * This Motia background step replaces cron jobs.
 * It runs periodically to clean up expired rate limit windows.
 * 
 * Key advantages over cron:
 * - Durable execution (survives restarts)
 * - Automatic retries on failure
 * - Built-in observability
 * - No external scheduler needed
 */

import { Logger } from '../utils/logger';

export interface CounterResetConfig {
  intervalMs: number; // How often to run (e.g., 60000 for 1 minute)
  batchSize: number; // How many keys to process per run
}

/**
 * Motia Background Step: Reset expired rate limit windows
 * 
 * In Motia, this would be scheduled using:
 * - step.schedule() for periodic execution
 * - step.retry() for automatic failure recovery
 */
export async function resetExpiredCounters(config: CounterResetConfig): Promise<void> {
  const startTime = Date.now();

  Logger.info('counter_reset_job_started', {
    intervalMs: config.intervalMs,
    batchSize: config.batchSize,
  });

  try {
    // In production, this would:
    // 1. Query all API keys from durable state
    // 2. Check each rate limit window
    // 3. Reset counters for expired windows
    // 4. Update state atomically

    const now = Date.now();
    let resetCount = 0;

    // Simulated batch processing
    // In Motia, this would use durable state queries
    const apiKeys = await getActiveApiKeys(); // Mock function

    for (const apiKey of apiKeys.slice(0, config.batchSize)) {
      // Check if window has expired
      const shouldReset = await checkWindowExpired(apiKey, now);

      if (shouldReset) {
        await resetCounter(apiKey);
        resetCount++;

        Logger.debug('counter_reset', {
          apiKey,
          timestamp: now,
        });
      }
    }

    const duration = Date.now() - startTime;

    Logger.info('counter_reset_job_completed', {
      resetCount,
      duration,
      nextRunAt: startTime + config.intervalMs,
    });

    // Schedule next run (Motia handles this automatically)
    // step.schedule(resetExpiredCounters, config.intervalMs);
  } catch (error: any) {
    Logger.error('counter_reset_job_failed', {
      error: error.message,
      stack: error.stack,
    });

    // Motia automatically retries failed background jobs
    throw error;
  }
}

/**
 * Helper functions using StateManager
 */
async function getActiveApiKeys(): Promise<string[]> {
  const { StateManager } = await import('../state/stateManager');
  return StateManager.getAllApiKeys();
}

async function checkWindowExpired(apiKey: string, now: number): Promise<boolean> {
  // This is handled in updateRateLimitState
  return false;
}

async function resetCounter(apiKey: string): Promise<void> {
  // Counter reset is handled automatically in updateRateLimitState
}
