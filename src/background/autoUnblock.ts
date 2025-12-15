/**
 * Background Job: Auto-unblock users after cooldown
 * 
 * This Motia background step automatically unblocks users
 * when their block period expires. Replaces cron jobs and
 * message queues for scheduled tasks.
 */

import { StateManager } from '../state/stateManager';
import { Logger } from '../utils/logger';

export interface AutoUnblockConfig {
  checkIntervalMs: number; // How often to check for expired blocks
}

/**
 * Motia Background Step: Check and unblock expired blocks
 */
export async function autoUnblockExpiredUsers(config: AutoUnblockConfig): Promise<void> {
  const startTime = Date.now();

  Logger.info('auto_unblock_job_started', {
    checkIntervalMs: config.checkIntervalMs,
  });

  try {
    const now = Date.now();
    let unblockedCount = 0;

    // Get all blocked users from durable state
    const blockedUsers = await getBlockedUsers();

    for (const apiKey of blockedUsers) {
      const abuseState = await StateManager.getAbuseState(apiKey);

      // Check if block has expired
      if (abuseState.blockExpiry && now >= abuseState.blockExpiry) {
        await StateManager.unblockUser(abuseState);
        unblockedCount++;

        Logger.info('user_auto_unblocked', {
          apiKey,
          blockDuration: now - (abuseState.blockExpiry - 60000),
        });
      }
    }

    const duration = Date.now() - startTime;

    Logger.info('auto_unblock_job_completed', {
      unblockedCount,
      duration,
    });
  } catch (error: any) {
    Logger.error('auto_unblock_job_failed', {
      error: error.message,
      stack: error.stack,
    });

    throw error;
  }
}

async function getBlockedUsers(): Promise<string[]> {
  const { StateManager } = await import('../state/stateManager');
  return StateManager.getBlockedUsers();
}
