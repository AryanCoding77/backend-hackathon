/**
 * Motia Runtime Simulator
 * 
 * This simulates the Motia runtime for hackathon demonstration purposes.
 * In production, the actual Motia CLI would provide this functionality.
 * 
 * This simulator:
 * - Executes Steps with proper context
 * - Manages durable state (in-memory for demo)
 * - Schedules Background Steps
 * - Provides observability
 */

import { StepContext, Step, BackgroundStep, MotiaApp } from './runtime';

/**
 * In-memory durable state storage
 * In production Motia, this would be persistent storage
 */
class DurableStateStore {
  private collections = new Map<string, Map<string, any>>();

  async get<T>(collection: string, key: string): Promise<T | null> {
    const coll = this.collections.get(collection);
    if (!coll) return null;
    return coll.get(key) || null;
  }

  async set<T>(collection: string, key: string, value: T): Promise<void> {
    if (!this.collections.has(collection)) {
      this.collections.set(collection, new Map());
    }
    this.collections.get(collection)!.set(key, value);
  }

  async delete(collection: string, key: string): Promise<void> {
    const coll = this.collections.get(collection);
    if (coll) {
      coll.delete(key);
    }
  }

  async query<T>(collection: string, filter?: any): Promise<T[]> {
    const coll = this.collections.get(collection);
    if (!coll) return [];
    return Array.from(coll.values());
  }
}

/**
 * Motia Runtime Simulator
 */
export class MotiaRuntime {
  private stateStore = new DurableStateStore();
  private app: MotiaApp;
  private backgroundIntervals: NodeJS.Timeout[] = [];

  constructor(app: MotiaApp) {
    this.app = app;
  }

  /**
   * Create Step Context
   * This is what Motia provides to every Step execution
   */
  private createContext(stepName: string, request?: any): StepContext {
    const executionId = `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    return {
      state: {
        get: <T>(collection: string, key: string) => this.stateStore.get<T>(collection, key),
        set: <T>(collection: string, key: string, value: T) => this.stateStore.set(collection, key, value),
        delete: (collection: string, key: string) => this.stateStore.delete(collection, key),
        query: <T>(collection: string, filter?: any) => this.stateStore.query<T>(collection, filter),
      },
      log: {
        info: (event: string, data?: Record<string, any>) => {
          console.log(JSON.stringify({
            timestamp: Date.now(),
            level: 'INFO',
            event,
            stepName,
            executionId,
            ...data,
          }));
        },
        warn: (event: string, data?: Record<string, any>) => {
          console.log(JSON.stringify({
            timestamp: Date.now(),
            level: 'WARN',
            event,
            stepName,
            executionId,
            ...data,
          }));
        },
        error: (event: string, data?: Record<string, any>) => {
          console.error(JSON.stringify({
            timestamp: Date.now(),
            level: 'ERROR',
            event,
            stepName,
            executionId,
            ...data,
          }));
        },
        debug: (event: string, data?: Record<string, any>) => {
          if (process.env.DEBUG) {
            console.log(JSON.stringify({
              timestamp: Date.now(),
              level: 'DEBUG',
              event,
              stepName,
              executionId,
              ...data,
            }));
          }
        },
      },
      schedule: {
        step: async (stepName: string, input: any, delay?: number) => {
          // In production Motia, this would schedule a Step execution
          console.log(`[Motia] Scheduled step: ${stepName} with delay: ${delay}ms`);
        },
      },
      request,
      execution: {
        id: executionId,
        stepName,
        startTime: Date.now(),
        retryCount: 0,
      },
    };
  }

  /**
   * Execute a Step with automatic retry
   */
  private async executeStep<TInput, TOutput>(
    stepName: string,
    step: Step<TInput, TOutput>,
    input: TInput,
    request?: any,
    maxRetries: number = 3
  ): Promise<TOutput> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const ctx = this.createContext(stepName, request);
        ctx.execution.retryCount = attempt;

        const result = await step(input, ctx);
        return result;
      } catch (error: any) {
        lastError = error;

        // Don't retry validation errors
        if (error.name === 'ValidationError' || !error.retryable) {
          throw error;
        }

        if (attempt < maxRetries) {
          const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
          console.log(`[Motia] Step ${stepName} failed, retrying in ${delay}ms (attempt ${attempt + 1}/${maxRetries})`);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }

    throw lastError;
  }

  /**
   * Start Background Steps
   */
  private startBackgroundSteps() {
    for (const bgStep of this.app.backgroundSteps) {
      const { name, step, schedule, config } = bgStep;

      // Parse cron expression to interval (simplified)
      const intervalMs = this.parseCronToInterval(schedule.cron);

      console.log(`[Motia] Scheduling background step: ${name} (every ${intervalMs}ms)`);

      const interval = setInterval(async () => {
        try {
          const ctx = this.createContext(name);
          await step(config || {}, ctx);
        } catch (error: any) {
          console.error(`[Motia] Background step ${name} failed:`, error.message);
        }
      }, intervalMs);

      this.backgroundIntervals.push(interval);
    }
  }

  /**
   * Parse cron expression to interval (simplified)
   */
  private parseCronToInterval(cron: string): number {
    // Simplified cron parsing for demo
    if (cron === '*/30 * * * * *') return 30000; // 30 seconds
    if (cron === '*/1 * * * *') return 60000; // 1 minute
    return 60000; // Default 1 minute
  }

  /**
   * Start HTTP server
   */
  async start(port: number = 3000) {
    const express = require('express');
    const app = express();

    app.use(express.json());

    // Register API Steps
    for (const [route, step] of Object.entries(this.app.steps)) {
      const [method, path] = route.split(' ');

      console.log(`[Motia] Registering route: ${method} ${path}`);

      if (method === 'POST') {
        app.post(path, async (req: any, res: any) => {
          try {
            const input = req.body;
            const request = {
              method: req.method,
              path: req.path,
              params: req.params,
              query: req.query,
              body: req.body,
              headers: req.headers,
            };

            const result = await this.executeStep(route, step, input, request);
            res.json(result);
          } catch (error: any) {
            res.status(error.name === 'ValidationError' ? 400 : 500).json({
              error: error.message,
            });
          }
        });
      } else if (method === 'GET') {
        app.get(path, async (req: any, res: any) => {
          try {
            const input = { ...req.params, ...req.query };
            const request = {
              method: req.method,
              path: req.path,
              params: req.params,
              query: req.query,
              body: req.body,
              headers: req.headers,
            };

            const result = await this.executeStep(route, step, input, request);
            res.json(result);
          } catch (error: any) {
            res.status(error.name === 'ValidationError' ? 400 : 500).json({
              error: error.message,
            });
          }
        });
      }
    }

    // Health check
    app.get('/health', (req: any, res: any) => {
      res.json({ status: 'healthy', timestamp: Date.now() });
    });

    // Start Background Steps
    this.startBackgroundSteps();

    // Start server
    app.listen(port, () => {
      console.log(`\n[Motia] Runtime started`);
      console.log(`[Motia] Application: ${this.app.name} v${this.app.version}`);
      console.log(`[Motia] Server: http://localhost:${port}`);
      console.log(`[Motia] API Steps: ${Object.keys(this.app.steps).length}`);
      console.log(`[Motia] Background Steps: ${this.app.backgroundSteps.length}`);
      console.log(`\n🚀 Ready to accept requests!\n`);
    });
  }

  /**
   * Stop the runtime
   */
  stop() {
    for (const interval of this.backgroundIntervals) {
      clearInterval(interval);
    }
    console.log('[Motia] Runtime stopped');
  }
}
