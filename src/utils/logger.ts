// ABOUTME: Comprehensive logging system with structured logging, levels, and security-aware output
// ABOUTME: Provides consistent logging across all MCP tools with performance monitoring integration

import { EnomMcpError, sanitizeInput } from './errors';

export enum LogLevel {
  ERROR = 0,
  WARN = 1, 
  INFO = 2,
  DEBUG = 3,
  TRACE = 4
}

export interface LogEntry {
  timestamp: string;
  level: string;
  message: string;
  tool?: string;
  requestId?: string;
  userId?: string;
  context?: Record<string, any>;
  performance?: {
    responseTime?: number;
    memoryUsage?: number;
  };
}

export class Logger {
  private static instance: Logger;
  private logLevel: LogLevel;
  private isProduction: boolean;

  private constructor() {
    this.logLevel = this.parseLogLevel(process.env.LOG_LEVEL || 'INFO');
    this.isProduction = process.env.NODE_ENV === 'production';
  }

  public static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  private parseLogLevel(level: string): LogLevel {
    switch (level.toUpperCase()) {
      case 'ERROR': return LogLevel.ERROR;
      case 'WARN': return LogLevel.WARN;
      case 'INFO': return LogLevel.INFO;
      case 'DEBUG': return LogLevel.DEBUG;
      case 'TRACE': return LogLevel.TRACE;
      default: return LogLevel.INFO;
    }
  }

  private shouldLog(level: LogLevel): boolean {
    return level <= this.logLevel;
  }

  private createLogEntry(
    level: LogLevel,
    message: string,
    context?: LogContext
  ): LogEntry {
    return {
      timestamp: new Date().toISOString(),
      level: LogLevel[level],
      message: sanitizeInput(message, 500),
      tool: context?.tool,
      requestId: context?.requestId,
      userId: context?.userId,
      context: context?.data ? this.sanitizeContext(context.data) : undefined,
      performance: context?.performance
    };
  }

  private sanitizeContext(context: Record<string, any>, depth: number = 0, visited: WeakSet<object> = new WeakSet(), currentPath: object[] = []): Record<string, any> {
    // Prevent infinite recursion and DoS attacks
    if (depth > 5) {
      return { '[TRUNCATED]': 'Object too deeply nested for logging' };
    }
    
    const sanitized: Record<string, any> = {};
    
    for (const [key, value] of Object.entries(context)) {
      // Redact sensitive information
      if (this.isSensitiveField(key)) {
        sanitized[key] = '[REDACTED]';
      } else if (typeof value === 'string') {
        sanitized[key] = sanitizeInput(value, 200);
      } else if (typeof value === 'object' && value !== null) {
        // Check for true circular references (in current path)
        if (currentPath.includes(value)) {
          sanitized[key] = '[CIRCULAR]';
        } else if (visited.has(value)) {
          // This is a shared reference, not circular
          sanitized[key] = '[SHARED]';
        } else {
          // Add to visited set and current path, then recurse
          visited.add(value);
          currentPath.push(value);
          try {
            sanitized[key] = this.sanitizeContext(value, depth + 1, visited, currentPath);
          } catch (error) {
            sanitized[key] = '[ERROR]';
          }
          // Remove from current path but keep in visited
          currentPath.pop();
        }
      } else {
        sanitized[key] = value;
      }
    }
    
    return sanitized;
  }

  private isSensitiveField(field: string): boolean {
    const sensitivePatterns = [
      'password', 'passwd', 'pwd',
      'token', 'secret', 'key',
      'authorization', 'auth',
      'credential', 'api_key',
      'session', 'cookie'
    ];
    
    const lowerField = field.toLowerCase();
    return sensitivePatterns.some(pattern => lowerField.includes(pattern));
  }

  private output(entry: LogEntry): void {
    if (this.isProduction) {
      // In production, output structured JSON for log aggregation
      console.log(JSON.stringify(entry));
    } else {
      // In development, output human-readable format
      const contextStr = entry.context ? ` ${JSON.stringify(entry.context)}` : '';
      const toolStr = entry.tool ? ` [${entry.tool}]` : '';
      const perfStr = entry.performance ? 
        ` (${entry.performance.responseTime}ms, ${Math.round((entry.performance.memoryUsage || 0) / 1024 / 1024)}MB)` : '';
      
      console.log(`${entry.timestamp} ${entry.level}${toolStr}: ${entry.message}${contextStr}${perfStr}`);
    }
  }

  public error(message: string, context?: LogContext): void {
    if (this.shouldLog(LogLevel.ERROR)) {
      const entry = this.createLogEntry(LogLevel.ERROR, message, context);
      this.output(entry);
    }
  }

  public errorFromException(error: EnomMcpError | Error, context?: LogContext): void {
    if (error instanceof EnomMcpError) {
      this.error(error.message, {
        ...context,
        data: {
          ...context?.data,
          code: error.code,
          details: error.details
        }
      });
    } else {
      this.error(error.message, {
        ...context,
        data: {
          ...context?.data,
          stack: this.isProduction ? undefined : error.stack
        }
      });
    }
  }

  public warn(message: string, context?: LogContext): void {
    if (this.shouldLog(LogLevel.WARN)) {
      const entry = this.createLogEntry(LogLevel.WARN, message, context);
      this.output(entry);
    }
  }

  public info(message: string, context?: LogContext): void {
    if (this.shouldLog(LogLevel.INFO)) {
      const entry = this.createLogEntry(LogLevel.INFO, message, context);
      this.output(entry);
    }
  }

  public debug(message: string, context?: LogContext): void {
    if (this.shouldLog(LogLevel.DEBUG)) {
      const entry = this.createLogEntry(LogLevel.DEBUG, message, context);
      this.output(entry);
    }
  }

  public trace(message: string, context?: LogContext): void {
    if (this.shouldLog(LogLevel.TRACE)) {
      const entry = this.createLogEntry(LogLevel.TRACE, message, context);
      this.output(entry);
    }
  }

  // Structured logging methods for common operations
  public logRequest(tool: string, operation: string, params: any, requestId?: string): void {
    this.info(`Request started: ${operation}`, {
      tool,
      requestId,
      data: { operation, paramCount: Object.keys(params || {}).length }
    });
  }

  public logResponse(tool: string, operation: string, success: boolean, responseTime: number, requestId?: string): void {
    const level = success ? LogLevel.INFO : LogLevel.WARN;
    const message = `Request ${success ? 'completed' : 'failed'}: ${operation}`;
    
    if (this.shouldLog(level)) {
      const entry = this.createLogEntry(level, message, {
        tool,
        requestId,
        performance: { responseTime },
        data: { operation, success }
      });
      this.output(entry);
    }
  }

  public logApiCall(method: string, url: string, statusCode?: number, responseTime?: number): void {
    const success = statusCode ? statusCode < 400 : false;
    const message = `API call: ${method} ${url}${statusCode ? ` -> ${statusCode}` : ''}`;
    
    this.info(message, {
      tool: 'api-client',
      performance: { responseTime },
      data: { method, url, statusCode, success }
    });
  }

  public logPerformance(operation: string, metrics: PerformanceMetrics, tool?: string): void {
    this.debug(`Performance metrics: ${operation}`, {
      tool,
      performance: {
        responseTime: metrics.responseTime,
        memoryUsage: metrics.memoryUsage
      },
      data: {
        operation,
        concurrent: metrics.concurrentRequests,
        queueSize: metrics.queueSize
      }
    });
  }

  public logSecurity(event: string, severity: 'low' | 'medium' | 'high', details: Record<string, any>): void {
    const level = severity === 'high' ? LogLevel.ERROR : 
                 severity === 'medium' ? LogLevel.WARN : LogLevel.INFO;
    
    if (this.shouldLog(level)) {
      const entry = this.createLogEntry(level, `Security event: ${event}`, {
        data: { 
          event, 
          severity, 
          ...this.sanitizeContext(details)
        }
      });
      this.output(entry);
    }
  }

  public logRateLimit(tool: string, clientId: string, limit: number, remaining: number): void {
    this.warn(`Rate limit approaching: ${tool}`, {
      tool,
      data: {
        clientId: sanitizeInput(clientId, 50),
        limit,
        remaining,
        utilizationPercent: Math.round(((limit - remaining) / limit) * 100)
      }
    });
  }

  public logHealthCheck(status: string, score: number, issues: string[]): void {
    const level = status === 'unhealthy' ? LogLevel.ERROR :
                 status === 'degraded' ? LogLevel.WARN : LogLevel.INFO;
    
    if (this.shouldLog(level)) {
      const entry = this.createLogEntry(level, `Health check: ${status}`, {
        tool: 'health-checker',
        data: { status, score, issues }
      });
      this.output(entry);
    }
  }
}

export interface LogContext {
  tool?: string;
  requestId?: string;
  userId?: string;
  data?: Record<string, any>;
  performance?: PerformanceMetrics;
}

export interface PerformanceMetrics {
  responseTime?: number;
  memoryUsage?: number;
  concurrentRequests?: number;
  queueSize?: number;
}

// Singleton logger instance for easy access
export const logger = Logger.getInstance();

// Helper function for request logging with automatic ID generation
export function createRequestLogger(tool: string) {
  return {
    logRequest: (operation: string, params: any) => {
      const requestId = `${tool}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
      logger.logRequest(tool, operation, params, requestId);
      return requestId;
    },
    
    logResponse: (requestId: string, operation: string, success: boolean, responseTime: number) => {
      logger.logResponse(tool, operation, success, responseTime, requestId);
    },
    
    logError: (requestId: string, error: EnomMcpError | Error) => {
      logger.errorFromException(error, { tool, requestId });
    }
  };
}