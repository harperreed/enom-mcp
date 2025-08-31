// ABOUTME: Rate limiting implementation with global and per-tool limits
// ABOUTME: Provides request throttling, burst handling, and performance monitoring integration

import { PerformanceMonitor } from './performanceMonitor';

export interface RateLimitConfig {
  globalLimit: number; // requests per window
  perToolLimits: Record<string, number>; // tool name -> limit
  windowSizeMs: number; // time window in milliseconds
}

export interface RateLimitResult {
  allowed: boolean;
  remainingRequests: number;
  resetTime: number;
  retryAfter?: number; // seconds to wait before retry
  reason?: string;
}

interface RequestRecord {
  timestamp: number;
  toolName: string;
  clientId: string;
}

interface ClientLimits {
  globalCount: number;
  toolCounts: Record<string, number>;
  windowStart: number;
}

export class RateLimiter {
  private config: RateLimitConfig;
  private performanceMonitor: PerformanceMonitor;
  private clientLimits: Map<string, ClientLimits> = new Map();
  private globalRequests: RequestRecord[] = [];
  private cleanupInterval: NodeJS.Timeout;

  constructor(config: RateLimitConfig, performanceMonitor: PerformanceMonitor) {
    this.config = config;
    this.performanceMonitor = performanceMonitor;

    // Clean up old records every minute
    this.cleanupInterval = setInterval(() => {
      this.cleanup();
    }, 60000);
  }

  async checkLimit(clientId: string, toolName: string): Promise<RateLimitResult> {
    // Validate inputs with enhanced security checks
    if (typeof clientId !== 'string') {
      throw new Error('Client ID must be a string');
    }
    if (clientId.trim() === '') {
      throw new Error('Client ID cannot be empty');
    }
    if (clientId.length > 128) {
      throw new Error('Client ID too long (max 128 characters)');
    }
    // Validate client ID contains only safe characters
    if (!/^[a-zA-Z0-9._-]+$/.test(clientId)) {
      throw new Error('Client ID contains invalid characters (only alphanumeric, dots, dashes, underscores allowed)');
    }
    
    if (typeof toolName !== 'string') {
      throw new Error('Tool name must be a string');
    }
    if (toolName.trim() === '') {
      throw new Error('Tool name cannot be empty');
    }
    if (toolName.length > 64) {
      throw new Error('Tool name too long (max 64 characters)');
    }
    // Validate tool name contains only safe characters
    if (!/^[a-zA-Z0-9_-]+$/.test(toolName)) {
      throw new Error('Tool name contains invalid characters (only alphanumeric, dashes, underscores allowed)');
    }

    const now = Date.now();
    
    // Clean up old records for this check
    this.cleanupClient(clientId, now);
    this.cleanupGlobalRecords(now);

    // Get or create client limits
    let clientLimits = this.clientLimits.get(clientId);
    if (!clientLimits || this.isWindowExpired(clientLimits.windowStart, now)) {
      clientLimits = {
        globalCount: 0,
        toolCounts: {},
        windowStart: now
      };
      this.clientLimits.set(clientId, clientLimits);
    }

    // Check global limit first
    const globalCount = this.getGlobalRequestCount(now);
    if (globalCount >= this.config.globalLimit) {
      this.performanceMonitor.recordRateLimitHit(toolName, 'global_limit');
      return {
        allowed: false,
        remainingRequests: 0,
        resetTime: this.getNextWindowReset(now),
        retryAfter: Math.ceil((this.getNextWindowReset(now) - now) / 1000),
        reason: 'Global rate limit exceeded'
      };
    }

    // Check per-tool limit
    const toolLimit = this.config.perToolLimits[toolName];
    if (toolLimit) {
      const toolCount = clientLimits.toolCounts[toolName] || 0;
      if (toolCount >= toolLimit) {
        this.performanceMonitor.recordRateLimitHit(toolName, 'tool_limit');
        return {
          allowed: false,
          remainingRequests: Math.max(0, toolLimit - toolCount),
          resetTime: this.getNextWindowReset(clientLimits.windowStart),
          retryAfter: Math.ceil((this.getNextWindowReset(clientLimits.windowStart) - now) / 1000),
          reason: `Tool rate limit exceeded for ${toolName}`
        };
      }
    }

    // Record the request first, then calculate remaining
    this.recordRequest(clientId, toolName, now);
    
    // Calculate remaining after recording the request
    const newGlobalCount = this.getGlobalRequestCount(now);
    const newToolCount = clientLimits.toolCounts[toolName] || 0;
    
    const remainingGlobal = Math.max(0, this.config.globalLimit - newGlobalCount);
    const remainingTool = toolLimit ? Math.max(0, toolLimit - newToolCount) : Infinity;
    
    return {
      allowed: true,
      remainingRequests: Math.min(remainingGlobal, remainingTool === Infinity ? remainingGlobal : remainingTool),
      resetTime: this.getNextWindowReset(now)
    };
  }

  private recordRequest(clientId: string, toolName: string, timestamp: number): void {
    // Record in global requests
    this.globalRequests.push({
      timestamp,
      toolName,
      clientId
    });

    // Update client limits
    const clientLimits = this.clientLimits.get(clientId)!;
    clientLimits.globalCount++;
    clientLimits.toolCounts[toolName] = (clientLimits.toolCounts[toolName] || 0) + 1;
  }

  private getGlobalRequestCount(now: number): number {
    const windowStart = now - this.config.windowSizeMs;
    return this.globalRequests.filter(req => req.timestamp > windowStart).length;
  }

  private isWindowExpired(windowStart: number, now: number): boolean {
    return (now - windowStart) >= this.config.windowSizeMs;
  }

  private getNextWindowReset(referenceTime: number): number {
    return referenceTime + this.config.windowSizeMs;
  }

  private cleanupClient(clientId: string, now: number): void {
    const clientLimits = this.clientLimits.get(clientId);
    if (clientLimits && this.isWindowExpired(clientLimits.windowStart, now)) {
      this.clientLimits.delete(clientId);
    }
  }

  private cleanupGlobalRecords(now: number): void {
    const cutoff = now - this.config.windowSizeMs;
    this.globalRequests = this.globalRequests.filter(req => req.timestamp > cutoff);
  }

  private cleanup(): void {
    const now = Date.now();
    
    // Cleanup expired client limits
    const expiredClients: string[] = [];
    for (const [clientId, limits] of this.clientLimits) {
      if (this.isWindowExpired(limits.windowStart, now)) {
        expiredClients.push(clientId);
      }
    }
    expiredClients.forEach(clientId => this.clientLimits.delete(clientId));

    // Cleanup old global records
    this.cleanupGlobalRecords(now);
  }

  reset(): void {
    this.clientLimits.clear();
    this.globalRequests = [];
  }

  getStats() {
    return {
      totalClients: this.clientLimits.size,
      totalGlobalRequests: this.globalRequests.length,
      clientLimits: Array.from(this.clientLimits.entries()).map(([clientId, limits]) => ({
        clientId,
        globalCount: limits.globalCount,
        toolCounts: { ...limits.toolCounts },
        windowStart: limits.windowStart
      }))
    };
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}