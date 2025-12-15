/**
 * Auto-Unblock Background Step
 * 
 * Motia Background Step that automatically unblocks users
 * after their cooldown period expires.
 * 
 * Replaces message queues and delayed jobs.
 */

import { BackgroundStep, StepContext } from '../motia/runtime';
import { AbuseDetectionState } from '../state/schemas';

/**
 * Auto-Unblock Expired Blocks
 * 
 * This Background Step:
 * 1. Queries all blocked users
 * 2. Checks if block has expired
 * 3. Unblocks expired users
 * 4. Logs the operation
 * 
 * Motia ensures:
 * - Scheduled execution every 30 seconds
 * - Durable execution (survives restarts)
 * - Automatic retries on failure
 */
export const autoUnblockStep: BackgroundStep = async (
  config,
  ctx: StepContext
): Promise<void> => {
  const startTime = Date.now();
  
  ctx.log.info('auto_unblock_job_started', {
    executionId: ctx.execution.id,
  });
  
  try {
    const now = Date.now();
    let unblockedCount = 0;
    
    // Query all abuse detection states
    const allAbuseStates = await ctx.state.query<AbuseDetectionState>('abuseDetection');
    
    // Filter for blocked users
    const blockedUsers = allAbuseStates.filter(state => state.isBlocked);
    
    for (const abuseState of blockedUsers) {
      // Check if block has expired
      if (abuseState.blockExpiry && now >= abuseState.blockExpiry) {
        // Unblock the user
        const unblocked: AbuseDetectionState = {
          ...abuseState,
          isBlocked: false,
          blockExpiry: null,
          blockReason: null,
          violationCount: 0,
          // Keep abuse score for historical tracking
        };
        
        await ctx.state.set('abuseDetection', abuseState.apiKey, unblocked);
        unblockedCount++;
        
        ctx.log.info('user_auto_unblocked', {
          apiKey: abuseState.apiKey,
          blockDuration: now - (abuseState.blockExpiry - 60000),
          previousAbuseScore: abuseState.abuseScore,
        });
      }
    }
    
    const duration = Date.now() - startTime;
    
    ctx.log.info('auto_unblock_job_completed', {
      unblockedCount,
      duration,
      totalBlocked: blockedUsers.length,
    });
  } catch (error: any) {
    ctx.log.error('auto_unblock_job_failed', {
      error: error.message,
      stack: error.stack,
    });
    
    // Motia will automatically retry
    throw error;
  }
};
