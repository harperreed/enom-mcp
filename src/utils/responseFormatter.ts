// ABOUTME: Standardized response formatting system for all MCP tool outputs
// ABOUTME: Ensures consistent structure, error handling, and optimized JSON serialization

import { logger } from './logger';

export interface McpResponse {
  content: Array<{
    type: 'text';
    text: string;
  }>;
}

export interface SuccessResponse {
  success: true;
  data: any;
  timestamp: string;
  requestId?: string;
  performance?: {
    responseTime: number;
  };
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: string;
  requestId?: string;
}

export interface ResponseContext {
  tool: string;
  operation: string;
  requestId?: string;
  startTime?: number;
}

export class ResponseFormatter {
  private static readonly MAX_RESPONSE_SIZE = 100 * 1024; // 100KB limit
  private static readonly JSON_REPLACER_MAX_DEPTH = 10;

  static formatSuccessResponse(data: any, context: ResponseContext): McpResponse {
    try {
      const responseTime = context.startTime ? Date.now() - context.startTime : undefined;
      
      const formattedResponse: SuccessResponse = {
        success: true,
        data: this.sanitizeResponseData(data),
        timestamp: new Date().toISOString(),
        requestId: context.requestId,
        ...(responseTime !== undefined && { performance: { responseTime } })
      };

      const responseText = this.serializeResponse(formattedResponse);
      
      // Log successful response
      logger.info(`Response generated: ${context.tool}.${context.operation}`, {
        tool: context.tool,
        requestId: context.requestId,
        performance: { responseTime },
        data: {
          operation: context.operation,
          responseSize: responseText.length
        }
      });

      return {
        content: [{
          type: 'text',
          text: responseText
        }]
      };

    } catch (error) {
      logger.errorFromException(error instanceof Error ? error : new Error(String(error)), {
        tool: context.tool,
        requestId: context.requestId,
        data: { operation: context.operation, stage: 'response_formatting' }
      });

      // Fallback to basic response if formatting fails
      return this.formatErrorResponse(
        new Error('Response formatting failed'),
        'INTERNAL_ERROR',
        context
      );
    }
  }

  static formatErrorResponse(error: any, errorCode: string = 'INTERNAL_ERROR', context: ResponseContext): McpResponse {
    try {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: errorCode,
          message: this.extractErrorMessage(error),
          details: this.extractErrorDetails(error)
        },
        timestamp: new Date().toISOString(),
        requestId: context.requestId
      };

      const responseText = this.serializeResponse(errorResponse);

      // Log error response
      logger.error(`Error response generated: ${context.tool}.${context.operation}`, {
        tool: context.tool,
        requestId: context.requestId,
        data: {
          operation: context.operation,
          errorCode,
          errorMessage: errorResponse.error.message,
          responseSize: responseText.length
        }
      });

      return {
        content: [{
          type: 'text',
          text: responseText
        }]
      };

    } catch (formattingError) {
      // Ultimate fallback if even error formatting fails
      logger.error('Critical error in response formatting', {
        tool: context.tool,
        requestId: context.requestId,
        data: { 
          operation: context.operation,
          originalError: String(error),
          formattingError: String(formattingError)
        }
      });

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            success: false,
            error: {
              code: 'RESPONSE_FORMATTING_ERROR',
              message: 'An internal error occurred while formatting the response'
            },
            timestamp: new Date().toISOString(),
            requestId: context.requestId
          }, null, 2)
        }]
      };
    }
  }

  private static sanitizeResponseData(data: any, depth: number = 0): any {
    if (depth > this.JSON_REPLACER_MAX_DEPTH) {
      return '[Circular or too deep]';
    }

    if (data === null || data === undefined) {
      return data;
    }

    if (typeof data === 'string') {
      return this.sanitizeString(data);
    }

    if (typeof data === 'number') {
      return isFinite(data) ? data : null;
    }

    if (typeof data === 'boolean') {
      return data;
    }

    if (data instanceof Date) {
      return data.toISOString();
    }

    if (Array.isArray(data)) {
      return data.map(item => this.sanitizeResponseData(item, depth + 1));
    }

    if (typeof data === 'object') {
      const sanitized: Record<string, any> = {};
      
      for (const [key, value] of Object.entries(data)) {
        // Skip functions and symbols
        if (typeof value === 'function' || typeof value === 'symbol') {
          continue;
        }

        // Sanitize key
        const sanitizedKey = this.sanitizeString(key);
        if (sanitizedKey) {
          sanitized[sanitizedKey] = this.sanitizeResponseData(value, depth + 1);
        }
      }
      
      return sanitized;
    }

    return null;
  }

  private static sanitizeString(str: string): string {
    if (typeof str !== 'string') {
      return String(str || '');
    }

    return str
      .replace(/[\x00-\x1F\x7F-\x9F]/g, '') // Remove control characters
      .replace(/[<>\"'&]/g, '') // Remove potentially dangerous characters
      .trim();
  }

  private static serializeResponse(response: SuccessResponse | ErrorResponse): string {
    const jsonString = JSON.stringify(response, this.createJsonReplacer(), 2);
    
    // Check response size and truncate if necessary
    if (jsonString.length > this.MAX_RESPONSE_SIZE) {
      logger.warn('Response too large, truncating', {
        data: { 
          originalSize: jsonString.length, 
          maxSize: this.MAX_RESPONSE_SIZE 
        }
      });

      const truncated = jsonString.substring(0, this.MAX_RESPONSE_SIZE - 100) + '\n... [Response truncated due to size limit]';
      return truncated;
    }

    return jsonString;
  }

  private static createJsonReplacer(): (key: string, value: any) => any {
    const seen = new WeakSet();
    const depthMap = new WeakMap();

    return function replacer(this: any, key: string, value: any): any {
      if (value === null || value === undefined) {
        return value;
      }

      // Handle circular references and depth tracking for objects
      if (typeof value === 'object') {
        if (seen.has(value)) {
          return '[Circular]';
        }
        
        // Calculate depth by traversing up the prototype chain of 'this'
        let depth = 0;
        let current = this;
        while (current && current !== value && depth < ResponseFormatter.JSON_REPLACER_MAX_DEPTH + 2) {
          depth++;
          // Try to find parent in the object chain
          const parent = Object.getPrototypeOf(current);
          if (parent === Object.prototype || parent === Array.prototype || !parent) break;
          current = parent;
        }
        
        // Simple heuristic: if we have many nested objects, we're probably deep
        if (key !== '' && typeof this === 'object') {
          const parentDepth = depthMap.get(this) || 0;
          const currentDepth = parentDepth + 1;
          depthMap.set(value, currentDepth);
          
          if (currentDepth > ResponseFormatter.JSON_REPLACER_MAX_DEPTH) {
            return '[Too deep]';
          }
        }
        
        seen.add(value);
      }

      // Convert functions to string representation
      if (typeof value === 'function') {
        return '[Function]';
      }

      // Convert symbols to string representation
      if (typeof value === 'symbol') {
        return '[Symbol]';
      }

      // Handle special number values
      if (typeof value === 'number') {
        if (!isFinite(value)) {
          return null;
        }
      }

      // Handle BigInt
      if (typeof value === 'bigint') {
        return value.toString();
      }

      return value;
    };
  }

  private static extractErrorMessage(error: any): string {
    if (!error) {
      return 'Unknown error occurred';
    }

    if (typeof error === 'string') {
      return this.sanitizeString(error);
    }

    if (error.message) {
      return this.sanitizeString(error.message);
    }

    return this.sanitizeString(String(error));
  }

  private static extractErrorDetails(error: any): any {
    if (!error || typeof error !== 'object') {
      return undefined;
    }

    const details: Record<string, any> = {};

    // Extract common error properties
    if (error.code) {
      details.code = this.sanitizeString(String(error.code));
    }

    if (error.name && error.name !== 'Error') {
      details.name = this.sanitizeString(error.name);
    }

    if (error.details && typeof error.details === 'object') {
      details.additionalInfo = this.sanitizeResponseData(error.details);
    }

    // Only include stack trace in development
    if (process.env.NODE_ENV !== 'production' && error.stack) {
      details.stack = this.sanitizeString(error.stack);
    }

    return Object.keys(details).length > 0 ? details : undefined;
  }

  // Helper method for tools to easily format responses
  static success(data: any, tool: string, operation: string = 'execute', requestId?: string, startTime?: number): McpResponse {
    return this.formatSuccessResponse(data, {
      tool,
      operation,
      requestId,
      startTime
    });
  }

  // Helper method for tools to easily format error responses
  static error(error: any, errorCode: string, tool: string, operation: string = 'execute', requestId?: string): McpResponse {
    return this.formatErrorResponse(error, errorCode, {
      tool,
      operation,
      requestId
    });
  }
}

// Legacy compatibility function for existing code
export function formatMcpResponse(data: any, tool: string = 'unknown', requestId?: string): McpResponse {
  return ResponseFormatter.success(data, tool, 'execute', requestId);
}

// Error response helper
export function formatMcpErrorResponse(error: any, errorCode: string = 'INTERNAL_ERROR', tool: string = 'unknown', requestId?: string): McpResponse {
  return ResponseFormatter.error(error, errorCode, tool, requestId);
}