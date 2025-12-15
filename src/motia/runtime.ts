/**
 * Motia Runtime Type Definitions
 * 
 * These types define the Motia programming model:
 * - Steps: The single primitive for all execution
 * - Durable State: Persistent state managed by runtime
 * - Context: Execution context provided to Steps
 * - Observability: Built-in logging and streaming
 */

/**
 * Step Context
 * Provided by Motia runtime to every Step execution
 */
export interface StepContext {
  /**
   * Durable state operations
   * All state is automatically persisted and survives failures
   */
  state: {
    get<T>(collection: string, key: string): Promise<T | null>;
    set<T>(collection: string, key: string, value: T): Promise<void>;
    delete(collection: string, key: string): Promise<void>;
    query<T>(collection: string, filter?: any): Promise<T[]>;
  };
  
  /**
   * Structured logging
   * Automatically captured by Motia for streaming and analysis
   */
  log: {
    info(event: string, data?: Record<string, any>): void;
    warn(event: string, data?: Record<string, any>): void;
    error(event: string, data?: Record<string, any>): void;
    debug(event: string, data?: Record<string, any>): void;
  };
  
  /**
   * Step scheduling
   * Schedule other Steps to run (replaces message queues)
   */
  schedule: {
    step(stepName: string, input: any, delay?: number): Promise<void>;
  };
  
  /**
   * Request metadata (for API Steps)
   */
  request?: {
    method: string;
    path: string;
    params: Record<string, string>;
    query: Record<string, string>;
    body: any;
    headers: Record<string, string>;
  };
  
  /**
   * Execution metadata
   */
  execution: {
    id: string;
    stepName: string;
    startTime: number;
    retryCount: number;
  };
}

/**
 * Step Definition
 * A Step is the single primitive in Motia
 * It's a function that receives context and returns a result
 */
export type Step<TInput = any, TOutput = any> = (
  input: TInput,
  ctx: StepContext
) => Promise<TOutput>;

/**
 * Background Step Definition
 * Same as Step but scheduled by Motia runtime
 */
export type BackgroundStep<TConfig = any> = (
  config: TConfig,
  ctx: StepContext
) => Promise<void>;

/**
 * Motia Application Definition
 */
export interface MotiaApp {
  name: string;
  version: string;
  
  /**
   * API Steps
   * Maps HTTP routes to Step functions
   */
  steps: Record<string, Step>;
  
  /**
   * Background Steps
   * Scheduled Steps that run periodically
   */
  backgroundSteps: Array<{
    name: string;
    step: BackgroundStep;
    schedule: {
      cron: string;
    };
    config?: any;
  }>;
  
  /**
   * State schema definition
   * Tells Motia what durable state to manage
   */
  state: Record<string, {
    type: 'map' | 'list' | 'value';
    keyType?: string;
    valueType: string;
  }>;
  
  /**
   * Observability configuration
   */
  observability: {
    structuredLogs: boolean;
    streaming: boolean;
    metrics: boolean;
    tracing: boolean;
  };
}

/**
 * Motia Runtime Error
 * Thrown when Step execution fails
 * Motia automatically retries with exponential backoff
 */
export class StepError extends Error {
  constructor(
    message: string,
    public code: string,
    public retryable: boolean = true
  ) {
    super(message);
    this.name = 'StepError';
  }
}

/**
 * Validation Error
 * Non-retryable error for invalid input
 */
export class ValidationError extends StepError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR', false);
  }
}
