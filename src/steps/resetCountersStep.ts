/**
 * Reset Counters Background Step
 * 
 * This is a Motia Background Step that runs on a schedule.
 * It replaces cron jobs and demonstrates:
 * - Scheduled execution by Motia runtime
 * - Querying durable state
 * - Batch processing
 * - Automatic retries on failure
 */

import { BackgroundStep, StepContext } from '../motia/runtime';
import { RateLimitState } from '../state/schemas';

export interface ResetCountersConfig {
  batchSize: number;
}

/**
 * Reset Expired Rate Limit Windows
 * 
 * This Background Step:
 * 1. Queries all rate limit states
 * 2. Checks which windows have expired
 * 3. Resets expired counters
 * 4. Logs the operation
 * 
 * Motia automatically:
 * - Schedules this Step based on cron expression
 * - Retries on failure
 * - Ensures durable execution
 */
export const resetCountersStep: BackgroundStep<ResetCountersConfig> = async (
  config,
  ctx: StepContext
): Promise<void> => {
  const startTime = Date.now();
  
  ctx.log.info('reset_counters_job_started', {
    batchSize: config.batchSize,
    executionId: ctx.execution.id,
  });
  
  try {
    const now = Date.now();
    let resetCount = 0;
    
    // Query all rate limit states from durable storage
    // Motia provides efficient querying
    const allRateLimits = await ctx.state.query<RateLimitState>('rateLimits');
    
    // Process in batches
    const batch = allRateLimits.slice(0, config.batchSize);
    
    for (const rateLimit of batch) {
      const windowElapsed = now - rateLimit.windowStartTime;
      
      // Check if window has expired
      if (windowElapsed >= rateLimit.windowDurationMs) {
        // Reset the counter
        const resetState: RateLimitState = {
          ...rateLimit,
          requestCount: 0,
          windowStartTime: now,
        };
        
        await ctx.state.set('rateLimits', rateLimit.apiKey, resetState);
        resetCount++;
        
        ctx.log.debug('counter_reset', {
          apiKey: rateLimit.apiKey,
          previousCount: rateLimit.requestCount,
        });
      }
    }
    
    const duration = Date.now() - startTime;
    
    ctx.log.info('reset_counters_job_completed', {
      resetCount,
      duration,
      totalChecked: batch.length,
    });
  } catch (error: any) {
    ctx.log.error('reset_counters_job_failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Motia will automatically retry this Step
    throw error;
  }
};
