/**
 * Structured logging for observability
 * 
 * Motia provides built-in observability through structured logs
 * that can be streamed in real-time. This replaces external
 * logging services and APM tools.
 */

export enum LogLevel {
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
  DEBUG = 'DEBUG',
}

export interface LogEntry {
  timestamp: number;
  level: LogLevel;
  event: string;
  apiKey?: string;
  data?: Record<string, any>;
}

export class Logger {
  /**
   * Log structured event for streaming and debugging
   */
  static log(level: LogLevel, event: string, data?: Record<string, any>): void {
    const entry: LogEntry = {
      timestamp: Date.now(),
      level,
      event,
      ...data,
    };

    // In Motia, this would be captured by the runtime's observability system
    console.log(JSON.stringify(entry));
  }

  static info(event: string, data?: Record<string, any>): void {
    this.log(LogLevel.INFO, event, data);
  }

  static warn(event: string, data?: Record<string, any>): void {
    this.log(LogLevel.WARN, event, data);
  }

  static error(event: string, data?: Record<string, any>): void {
    this.log(LogLevel.ERROR, event, data);
  }

  static debug(event: string, data?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, event, data);
  }
}
