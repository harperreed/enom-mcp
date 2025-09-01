// ABOUTME: Request queuing and throttling system for handling burst traffic
// ABOUTME: Provides priority-based queuing, overflow protection, and graceful degradation

import { PerformanceMonitor } from './performanceMonitor';

export interface RequestQueueConfig {
  maxQueueSize: number;
  maxConcurrent: number;
  processingDelayMs: number;
  priorityLevels?: Record<string, number>; // tool name -> priority (1-5, higher = more important)
  overflowStrategy?: 'reject' | 'drop_oldest';
}

export interface QueuedRequest {
  id: string;
  toolName: string;
  execute: () => Promise<any>;
  priority: number;
  timestamp: number;
}

export interface QueueStats {
  queued: number;
  processing: number;
  processed: number;
  errors: number;
  averageWaitTime: number;
  peakQueueSize: number;
}

export class RequestQueue {
  private config: RequestQueueConfig;
  private performanceMonitor: PerformanceMonitor;
  private queue: QueuedRequest[] = [];
  private processing: Set<string> = new Set();
  private stats: QueueStats;
  private isRunning: boolean = true;
  private processingInterval: NodeJS.Timeout | null = null;

  constructor(config: RequestQueueConfig, performanceMonitor: PerformanceMonitor) {
    this.config = {
      overflowStrategy: 'reject',
      ...config
    };
    this.performanceMonitor = performanceMonitor;

    this.stats = {
      queued: 0,
      processing: 0,
      processed: 0,
      errors: 0,
      averageWaitTime: 0,
      peakQueueSize: 0
    };

    // Start processing loop
    this.startProcessing();
  }

  async enqueue(request: QueuedRequest): Promise<any> {
    return new Promise((resolve, reject) => {
      // Validate request
      if (!request.execute || typeof request.execute !== 'function') {
        reject(new Error('Request execute function is required'));
        return;
      }

      if (request.priority < 1 || request.priority > 5) {
        reject(new Error('Priority must be between 1 and 5'));
        return;
      }

      // Check queue size limits
      if (this.queue.length >= this.config.maxQueueSize) {
        if (this.config.overflowStrategy === 'reject') {
          reject(new Error('Queue is full'));
          return;
        } else if (this.config.overflowStrategy === 'drop_oldest') {
          // Remove oldest request
          this.queue.shift();
        }
      }

      // Enhance request with resolution/rejection handlers
      const enhancedRequest: QueuedRequest & { resolve: any; reject: any } = {
        ...request,
        resolve,
        reject
      };

      // Add to queue and sort by priority (higher priority first)
      this.queue.push(enhancedRequest as QueuedRequest);
      this.queue.sort((a, b) => {
        // First sort by priority (higher first)
        if (a.priority !== b.priority) {
          return b.priority - a.priority;
        }
        // Then by timestamp (earlier first)
        return a.timestamp - b.timestamp;
      });

      // Update stats
      this.stats.queued = this.queue.length;
      if (this.queue.length > this.stats.peakQueueSize) {
        this.stats.peakQueueSize = this.queue.length;
      }

      // Update performance monitor
      this.performanceMonitor.updateQueueSize(this.queue.length);
    });
  }

  private startProcessing(): void {
    const processNext = async () => {
      if (!this.isRunning) {
        return;
      }

      // Check if we can process more requests
      if (this.processing.size >= this.config.maxConcurrent) {
        return;
      }

      // Get next request from queue
      const request = this.queue.shift() as
        | (QueuedRequest & { resolve: any; reject: any })
        | undefined;
      if (!request) {
        return;
      }

      // Start processing
      this.processing.add(request.id);
      this.stats.processing = this.processing.size;
      this.stats.queued = this.queue.length;

      const startTime = Date.now();
      const waitTime = startTime - request.timestamp;

      try {
        // Execute the request
        const result = await request.execute();

        // Update stats
        this.stats.processed++;
        this.updateAverageWaitTime(waitTime);
        this.performanceMonitor.recordQueueProcessed(waitTime);

        // Resolve the promise
        request.resolve(result);
      } catch (error) {
        this.stats.errors++;
        request.reject(error);
      } finally {
        // Remove from processing set
        this.processing.delete(request.id);
        this.stats.processing = this.processing.size;

        // Update performance monitor
        this.performanceMonitor.updateQueueSize(this.queue.length);
      }
    };

    // Process requests continuously
    this.processingInterval = setInterval(() => {
      // Process as many requests as we can up to the concurrent limit
      while (this.processing.size < this.config.maxConcurrent && this.queue.length > 0) {
        processNext().catch((error) => {
          console.error('Error in request processing:', error);
        });
      }
    }, this.config.processingDelayMs || 10);
  }

  private updateAverageWaitTime(waitTime: number): void {
    const totalWaitTime = this.stats.averageWaitTime * (this.stats.processed - 1);
    this.stats.averageWaitTime = (totalWaitTime + waitTime) / this.stats.processed;
  }

  getStats(): QueueStats {
    return { ...this.stats };
  }

  clear(): void {
    // Reject all pending requests to prevent memory leaks
    const rejectedRequests = this.queue as (QueuedRequest & { reject: any })[];
    rejectedRequests.forEach((request) => {
      if (request.reject) {
        try {
          request.reject(new Error('Queue cleared'));
        } catch (error) {
          // Ignore errors from already resolved/rejected promises
        }
      }
    });

    this.queue = [];
    this.stats.queued = 0;
    this.performanceMonitor.updateQueueSize(0);
  }

  async stop(): Promise<void> {
    this.isRunning = false;

    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }

    // Wait for all processing requests to complete
    while (this.processing.size > 0) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Clear remaining queue
    this.clear();
  }

  async destroy(): Promise<void> {
    await this.stop();
  }

  // Get queue priority for a tool
  getToolPriority(toolName: string): number {
    return this.config.priorityLevels?.[toolName] || 1;
  }

  // Get current queue snapshot for monitoring
  getQueueSnapshot(): Array<{ id: string; toolName: string; priority: number; waitTime: number }> {
    const now = Date.now();
    return this.queue.map((request) => ({
      id: request.id,
      toolName: request.toolName,
      priority: request.priority,
      waitTime: now - request.timestamp
    }));
  }

  // Health check for queue
  isHealthy(): boolean {
    const queueUtilization = this.queue.length / this.config.maxQueueSize;
    const processingUtilization = this.processing.size / this.config.maxConcurrent;

    // Consider unhealthy if queue is >90% full or processing is backed up
    return (
      queueUtilization < 0.9 && processingUtilization < 1.0 && this.stats.averageWaitTime < 5000
    );
  }

  // Get detailed queue health info
  getHealthInfo() {
    const queueUtilization = this.queue.length / this.config.maxQueueSize;
    const processingUtilization = this.processing.size / this.config.maxConcurrent;

    return {
      healthy: this.isHealthy(),
      queueUtilization,
      processingUtilization,
      averageWaitTime: this.stats.averageWaitTime,
      errorRate: this.stats.processed > 0 ? this.stats.errors / this.stats.processed : 0,
      recommendations: this.getRecommendations(queueUtilization, processingUtilization)
    };
  }

  private getRecommendations(queueUtil: number, processUtil: number): string[] {
    const recommendations: string[] = [];

    if (queueUtil > 0.8) {
      recommendations.push(
        'Queue utilization high - consider increasing maxConcurrent or reducing request load'
      );
    }

    if (processUtil > 0.9) {
      recommendations.push('Processing capacity nearly maxed - consider increasing maxConcurrent');
    }

    if (this.stats.averageWaitTime > 2000) {
      recommendations.push(
        'High average wait times - consider optimizing request processing or increasing capacity'
      );
    }

    if (this.stats.errors > this.stats.processed * 0.1) {
      recommendations.push('High error rate - investigate request processing issues');
    }

    return recommendations;
  }
}
