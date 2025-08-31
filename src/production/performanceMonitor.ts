// ABOUTME: Performance monitoring and metrics collection system
// ABOUTME: Tracks request metrics, response times, error rates, and system resource usage

export interface PerformanceMetrics {
  totalRequests: number;
  totalErrors: number;
  concurrentRequests: number;
  peakConcurrentRequests: number;
  rateLimitHits: number;
  memoryUsage: {
    heapUsed: number;
    heapTotal: number;
    external: number;
    rss: number;
  };
  peakMemoryUsage: number;
  startTime: number;
  uptime: number;
}

export interface ToolMetrics {
  requestCount: number;
  errorCount: number;
  errorRate: number;
  totalResponseTime: number;
  averageResponseTime: number;
  slowestRequest: number;
  rateLimitHits: number;
}

export interface QueueMetrics {
  totalProcessed: number;
  averageWaitTime: number;
  currentQueueSize: number;
  peakQueueSize: number;
}

export interface HealthScore {
  score: number; // 0-1 scale
  status: 'healthy' | 'degraded' | 'unhealthy';
  issues: string[];
}

interface RequestTracker {
  startTime: number;
  toolName: string;
}

export class PerformanceMonitor {
  private metrics: PerformanceMetrics;
  private toolMetrics: Map<string, ToolMetrics> = new Map();
  private errorMetrics: Map<string, number> = new Map();
  private rateLimitMetrics: Map<string, number> = new Map();
  private activeRequests: Map<string, RequestTracker> = new Map();
  private queueMetrics: QueueMetrics;
  private startTime: number;
  private memoryLeakDetected: boolean = false;
  private cleanupInterval: NodeJS.Timeout;
  private requestCounter: number = 0;

  constructor() {
    this.startTime = Date.now();
    this.metrics = {
      totalRequests: 0,
      totalErrors: 0,
      concurrentRequests: 0,
      peakConcurrentRequests: 0,
      rateLimitHits: 0,
      memoryUsage: {
        heapUsed: 0,
        heapTotal: 0,
        external: 0,
        rss: 0
      },
      peakMemoryUsage: 0,
      startTime: this.startTime,
      uptime: 0
    };

    this.queueMetrics = {
      totalProcessed: 0,
      averageWaitTime: 0,
      currentQueueSize: 0,
      peakQueueSize: 0
    };

    // Update memory usage and cleanup old metrics every minute
    this.cleanupInterval = setInterval(() => {
      this.updateMemoryUsage();
      this.cleanupOldMetrics();
    }, 60000);

    // Initial memory reading
    this.updateMemoryUsage();
  }

  recordRequest(toolName: string): void {
    this.metrics.totalRequests++;
    this.ensureToolMetrics(toolName);
    this.toolMetrics.get(toolName)!.requestCount++;
  }

  startRequest(toolName: string): string {
    const startTime = Date.now();
    // Create collision-resistant ID using timestamp, process info, and atomic counter
    const processId = process.pid || 0;
    
    // Prevent counter overflow by resetting at safe limit
    if (this.requestCounter >= Number.MAX_SAFE_INTEGER - 1) {
      this.requestCounter = 0;
    }
    const counter = ++this.requestCounter; // Atomic increment before use
    
    const random = Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0');
    const requestId = `${toolName}-${startTime}-${processId}-${counter}-${random}`;
    
    this.activeRequests.set(requestId, {
      startTime,
      toolName
    });

    this.metrics.concurrentRequests++;
    if (this.metrics.concurrentRequests > this.metrics.peakConcurrentRequests) {
      this.metrics.peakConcurrentRequests = this.metrics.concurrentRequests;
    }

    this.recordRequest(toolName);
    return requestId;
  }

  endRequest(requestId: string, success: boolean): void {
    const request = this.activeRequests.get(requestId);
    if (!request) {
      console.warn(`Request ${requestId} not found in active requests`);
      return;
    }

    const endTime = Date.now();
    const responseTime = endTime - request.startTime;

    // Remove from active requests
    this.activeRequests.delete(requestId);
    this.metrics.concurrentRequests = Math.max(0, this.metrics.concurrentRequests - 1);

    this.ensureToolMetrics(request.toolName);
    const toolMetrics = this.toolMetrics.get(request.toolName)!;

    // Update response time metrics
    toolMetrics.totalResponseTime += responseTime;
    toolMetrics.averageResponseTime = toolMetrics.requestCount > 0 
      ? toolMetrics.totalResponseTime / toolMetrics.requestCount 
      : 0;
    
    if (responseTime > toolMetrics.slowestRequest) {
      toolMetrics.slowestRequest = responseTime;
    }

    // Update error metrics
    if (!success) {
      this.metrics.totalErrors++;
      toolMetrics.errorCount++;
    }

    // Recalculate error rate
    toolMetrics.errorRate = toolMetrics.requestCount > 0 
      ? toolMetrics.errorCount / toolMetrics.requestCount 
      : 0;
  }

  recordError(toolName: string, errorType: string, message: string): void {
    this.metrics.totalErrors++;
    
    this.ensureToolMetrics(toolName);
    this.toolMetrics.get(toolName)!.errorCount++;

    // Track error types
    const currentCount = this.errorMetrics.get(errorType) || 0;
    this.errorMetrics.set(errorType, currentCount + 1);
  }

  recordRateLimitHit(toolName: string, limitType: 'tool_limit' | 'global_limit'): void {
    this.metrics.rateLimitHits++;
    
    this.ensureToolMetrics(toolName);
    this.toolMetrics.get(toolName)!.rateLimitHits++;

    // Track rate limit types
    const currentCount = this.rateLimitMetrics.get(limitType) || 0;
    this.rateLimitMetrics.set(limitType, currentCount + 1);
  }

  recordMemorySpike(memoryUsage: number): void {
    if (memoryUsage > this.metrics.peakMemoryUsage) {
      this.metrics.peakMemoryUsage = memoryUsage;
    }

    // Detect potential memory leak (>100MB)
    const memoryLeakThreshold = 100 * 1024 * 1024; // 100MB
    if (memoryUsage > memoryLeakThreshold) {
      this.memoryLeakDetected = true;
    }
  }

  updateMemoryUsage(): void {
    const usage = process.memoryUsage();
    this.metrics.memoryUsage = {
      heapUsed: usage.heapUsed,
      heapTotal: usage.heapTotal,
      external: usage.external,
      rss: usage.rss
    };

    // Only update peak memory, don't trigger leak detection from normal monitoring
    if (usage.rss > this.metrics.peakMemoryUsage) {
      this.metrics.peakMemoryUsage = usage.rss;
    }
    
    this.metrics.uptime = Date.now() - this.startTime;
  }

  isMemoryLeakDetected(): boolean {
    return this.memoryLeakDetected;
  }

  resetMemoryLeakDetection(): void {
    this.memoryLeakDetected = false;
  }

  getMetrics(): PerformanceMetrics {
    this.updateMemoryUsage();
    return { ...this.metrics };
  }

  getToolMetrics(): Record<string, ToolMetrics> {
    const result: Record<string, ToolMetrics> = {};
    for (const [toolName, metrics] of this.toolMetrics) {
      result[toolName] = { ...metrics };
    }
    return result;
  }

  getErrorMetrics(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [errorType, count] of this.errorMetrics) {
      result[errorType] = count;
    }
    return result;
  }

  getRateLimitMetrics(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const [limitType, count] of this.rateLimitMetrics) {
      result[limitType] = count;
    }
    return result;
  }

  // Queue-related methods (called by RequestQueue)
  recordQueueProcessed(waitTime: number): void {
    this.queueMetrics.totalProcessed++;
    
    // Update average wait time
    if (this.queueMetrics.totalProcessed > 0) {
      const totalWaitTime = this.queueMetrics.averageWaitTime * (this.queueMetrics.totalProcessed - 1);
      this.queueMetrics.averageWaitTime = (totalWaitTime + waitTime) / this.queueMetrics.totalProcessed;
    } else {
      this.queueMetrics.averageWaitTime = waitTime;
    }
  }

  updateQueueSize(currentSize: number): void {
    this.queueMetrics.currentQueueSize = currentSize;
    if (currentSize > this.queueMetrics.peakQueueSize) {
      this.queueMetrics.peakQueueSize = currentSize;
    }
  }

  getQueueMetrics(): QueueMetrics {
    return { ...this.queueMetrics };
  }

  getHealthScore(): HealthScore {
    const issues: string[] = [];
    let score = 1.0;

    // Check error rate (penalize if >10%)
    const errorRate = this.metrics.totalRequests > 0 ? this.metrics.totalErrors / this.metrics.totalRequests : 0;
    if (errorRate > 0.5) {
      score -= 0.6; // Severe penalty for >50% error rate
      issues.push('High error rate');
    } else if (errorRate > 0.1) {
      score -= 0.4;
      issues.push('High error rate');
    } else if (errorRate > 0.05) {
      score -= 0.2;
      issues.push('Elevated error rate');
    }

    // Check response times (penalize if average >2s)
    const avgResponseTimes = Array.from(this.toolMetrics.values())
      .map(m => m.averageResponseTime)
      .filter(t => t > 0);
    
    if (avgResponseTimes.length > 0) {
      const overallAvg = avgResponseTimes.reduce((a, b) => a + b, 0) / avgResponseTimes.length;
      if (overallAvg > 2000) {
        score -= 0.3;
        issues.push('Slow response times');
      } else if (overallAvg > 1000) {
        score -= 0.1;
        issues.push('Elevated response times');
      }
    }

    // Check memory usage (penalize if >200MB)
    const memoryMB = this.metrics.memoryUsage.rss / (1024 * 1024);
    if (memoryMB > 200) {
      score -= 0.3;
      issues.push('High memory usage');
    } else if (memoryMB > 100) {
      score -= 0.1;
      issues.push('Elevated memory usage');
    }

    // Check for memory leak
    if (this.memoryLeakDetected) {
      score -= 0.4;
      issues.push('Potential memory leak detected');
    }

    // Check rate limiting (penalize if many hits)
    if (this.metrics.rateLimitHits > 100) {
      score -= 0.2;
      issues.push('Frequent rate limiting');
    }

    score = Math.max(0, Math.min(1, score));

    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (score >= 0.8) {
      status = 'healthy';
    } else if (score >= 0.5) {
      status = 'degraded';
    } else {
      status = 'unhealthy';
    }

    return { score, status, issues };
  }

  reset(): void {
    this.metrics = {
      totalRequests: 0,
      totalErrors: 0,
      concurrentRequests: 0,
      peakConcurrentRequests: 0,
      rateLimitHits: 0,
      memoryUsage: this.metrics.memoryUsage, // Keep current memory reading
      peakMemoryUsage: 0,
      startTime: Date.now(),
      uptime: 0
    };

    this.toolMetrics.clear();
    this.errorMetrics.clear();
    this.rateLimitMetrics.clear();
    this.activeRequests.clear();
    this.memoryLeakDetected = false;

    this.queueMetrics = {
      totalProcessed: 0,
      averageWaitTime: 0,
      currentQueueSize: 0,
      peakQueueSize: 0
    };
  }

  cleanupOldMetrics(): void {
    // This method can be extended to remove old metric data
    // For now, it's a placeholder for future cleanup logic
  }

  private ensureToolMetrics(toolName: string): void {
    if (!this.toolMetrics.has(toolName)) {
      this.toolMetrics.set(toolName, {
        requestCount: 0,
        errorCount: 0,
        errorRate: 0,
        totalResponseTime: 0,
        averageResponseTime: 0,
        slowestRequest: 0,
        rateLimitHits: 0
      });
    }
  }

  destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }
  }
}