// ABOUTME: Health monitoring system for production deployment
// ABOUTME: Provides comprehensive health checks, readiness/liveness probes, and system diagnostics

import { PerformanceMonitor } from './performanceMonitor';
import { EnomClient } from '../api/client';
import { Config } from '../config';
import * as os from 'os';

export interface HealthCheck {
  status: 'pass' | 'warn' | 'fail';
  message?: string;
  responseTime?: number;
  data?: Record<string, any>;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  score: number;
  timestamp: string;
  uptime: number;
  version: string;
  checks: {
    api_connectivity: HealthCheck;
    memory_usage: HealthCheck;
    error_rate: HealthCheck;
    response_time: HealthCheck;
    queue_health: HealthCheck;
  };
}

export interface DetailedHealth {
  health: HealthStatus;
  system: {
    nodeVersion: string;
    platform: string;
    uptime: number;
    loadAverage: number[];
    cpuUsage: NodeJS.CpuUsage;
  };
  metrics: any;
  dependencies: {
    enom_api: {
      status: 'healthy' | 'unhealthy';
      responseTime: number;
    };
  };
}

export interface ReadinessCheck {
  ready: boolean;
  checks: Record<string, HealthCheck>;
  failedChecks?: string[];
}

export interface LivenessCheck {
  alive: boolean;
  timestamp: string;
  uptime: number;
  memoryUsage: NodeJS.MemoryUsage;
}

export interface HealthHistoryEntry {
  timestamp: string;
  status: string;
  score: number;
}

export interface HealthTrends {
  averageScore: number;
  trend: 'improving' | 'stable' | 'degrading';
  recentIssues: string[];
}

export class HealthChecker {
  private performanceMonitor: PerformanceMonitor;
  private enumClient: EnomClient;
  private config: Config;
  private healthHistory: HealthHistoryEntry[] = [];
  private maxHistorySize = 100;
  private startTime: number;

  constructor(performanceMonitor: PerformanceMonitor, enumClient: EnomClient, config: Config) {
    this.performanceMonitor = performanceMonitor;
    this.enumClient = enumClient;
    this.config = config;
    this.startTime = Date.now();
  }

  async getHealthStatus(options?: { timeout?: number }): Promise<HealthStatus> {
    const startTime = Date.now();
    const timeout = options?.timeout || 5000;

    // Run health checks in parallel with timeout
    const checkPromises = {
      api_connectivity: this.checkApiConnectivity(timeout),
      memory_usage: this.checkMemoryUsage(),
      error_rate: this.checkErrorRate(),
      response_time: this.checkResponseTime(),
      queue_health: this.checkQueueHealth()
    };

    const checks: HealthStatus['checks'] = {
      api_connectivity: { status: 'fail', message: 'Timeout' },
      memory_usage: { status: 'fail', message: 'Timeout' },
      error_rate: { status: 'fail', message: 'Timeout' },
      response_time: { status: 'fail', message: 'Timeout' },
      queue_health: { status: 'fail', message: 'Timeout' }
    };

    // Wait for all checks to complete or timeout
    const results = await Promise.allSettled([
      checkPromises.api_connectivity,
      checkPromises.memory_usage,
      checkPromises.error_rate,
      checkPromises.response_time,
      checkPromises.queue_health
    ]);

    if (results[0].status === 'fulfilled') checks.api_connectivity = results[0].value;
    if (results[1].status === 'fulfilled') checks.memory_usage = results[1].value;
    if (results[2].status === 'fulfilled') checks.error_rate = results[2].value;
    if (results[3].status === 'fulfilled') checks.response_time = results[3].value;
    if (results[4].status === 'fulfilled') checks.queue_health = results[4].value;

    // Calculate overall health score
    let score = 1.0;
    let failCount = 0;
    let warnCount = 0;

    Object.values(checks).forEach((check) => {
      if (check.status === 'fail') {
        failCount++;
        score -= 0.3;
      } else if (check.status === 'warn') {
        warnCount++;
        score -= 0.1;
      }
    });

    score = Math.max(0, Math.min(1, score));

    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (score >= 0.8 && failCount === 0) {
      status = 'healthy';
    } else if (score >= 0.5 || failCount <= 1) {
      status = 'degraded';
    } else {
      status = 'unhealthy';
    }

    const healthStatus: HealthStatus = {
      status,
      score,
      timestamp: new Date().toISOString(),
      uptime: Date.now() - this.startTime,
      version: process.env.npm_package_version || '1.0.0',
      checks
    };

    // Add to history
    this.addToHistory({
      timestamp: healthStatus.timestamp,
      status: healthStatus.status,
      score: healthStatus.score
    });

    return healthStatus;
  }

  async getDetailedHealth(): Promise<DetailedHealth> {
    const health = await this.getHealthStatus();

    const system = {
      nodeVersion: process.version,
      platform: os.platform(),
      uptime: process.uptime(),
      loadAverage: os.loadavg(),
      cpuUsage: process.cpuUsage()
    };

    const metrics = {
      ...this.performanceMonitor.getMetrics(),
      toolMetrics: this.performanceMonitor.getToolMetrics()
    };

    // Test API connectivity for dependencies
    let apiStatus: 'healthy' | 'unhealthy' = 'unhealthy';
    let apiResponseTime = 0;

    try {
      const startTime = Date.now();
      await this.enumClient.makeRequest('Check', {
        domain: 'test.com'
      });
      apiResponseTime = Date.now() - startTime;
      apiStatus = 'healthy';
    } catch (error) {
      apiStatus = 'unhealthy';
    }

    const dependencies = {
      enom_api: {
        status: apiStatus,
        responseTime: apiResponseTime
      }
    };

    return {
      health,
      system,
      metrics,
      dependencies
    };
  }

  async checkReadiness(): Promise<ReadinessCheck> {
    const health = await this.getHealthStatus();
    const criticalChecks = ['api_connectivity', 'memory_usage'];

    const failedChecks: string[] = [];
    let ready = true;

    for (const checkName of criticalChecks) {
      const check = health.checks[checkName as keyof typeof health.checks];
      if (check.status === 'fail') {
        failedChecks.push(checkName);
        ready = false;
      }
    }

    return {
      ready,
      checks: health.checks,
      failedChecks: failedChecks.length > 0 ? failedChecks : undefined
    };
  }

  async checkLiveness(): Promise<LivenessCheck> {
    return {
      alive: true,
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage()
    };
  }

  getHealthHistory(): HealthHistoryEntry[] {
    return [...this.healthHistory];
  }

  getHealthTrends(): HealthTrends {
    if (this.healthHistory.length === 0) {
      return {
        averageScore: 1.0,
        trend: 'stable',
        recentIssues: []
      };
    }

    const scores = this.healthHistory.map((entry) => entry.score);
    const averageScore = scores.reduce((a, b) => a + b, 0) / scores.length;

    // Determine trend by comparing first half vs second half
    let trend: 'improving' | 'stable' | 'degrading' = 'stable';
    if (this.healthHistory.length >= 4) {
      const midpoint = Math.floor(this.healthHistory.length / 2);
      const firstHalf = scores.slice(0, midpoint);
      const secondHalf = scores.slice(midpoint);

      const firstAvg = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const secondAvg = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

      if (secondAvg > firstAvg + 0.1) {
        trend = 'improving';
      } else if (secondAvg < firstAvg - 0.1) {
        trend = 'degrading';
      }
    }

    // Find recent issues (last 10 entries with status != healthy)
    const recentIssues = this.healthHistory
      .slice(-10)
      .filter((entry) => entry.status !== 'healthy')
      .map((entry) => `${entry.status} at ${entry.timestamp}`);

    return {
      averageScore,
      trend,
      recentIssues
    };
  }

  private async checkApiConnectivity(timeout: number): Promise<HealthCheck> {
    try {
      const startTime = Date.now();

      let timeoutHandle: NodeJS.Timeout | undefined;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error('API connectivity check timeout')),
          timeout
        );
      });

      const apiCall = this.enumClient.makeRequest('Check', {
        domain: 'test.com'
      });

      const response = await Promise.race([apiCall, timeoutPromise]);

      // Clear timeout if API call completed first
      if (timeoutHandle) clearTimeout(timeoutHandle);
      const responseTime = Date.now() - startTime;

      // Check if response indicates success
      if (response && typeof response === 'object' && 'interface-response' in response) {
        const interfaceResponse = (response as any)['interface-response'];
        const errCount = parseInt(interfaceResponse.ErrCount?.[0] || '1');

        if (errCount === 0) {
          return {
            status: 'pass',
            responseTime,
            message: 'API connectivity successful'
          };
        } else {
          const errorMessage = interfaceResponse.errors?.Err1?.[0] || 'API returned error';
          return {
            status: 'fail',
            responseTime,
            message: errorMessage
          };
        }
      }

      return {
        status: 'fail',
        responseTime,
        message: 'Invalid API response format'
      };
    } catch (error: any) {
      return {
        status: 'fail',
        message: error.message || 'API connectivity failed'
      };
    }
  }

  private async checkMemoryUsage(): Promise<HealthCheck> {
    const memoryUsage = process.memoryUsage();
    const memoryMB = Math.round(memoryUsage.rss / (1024 * 1024));

    if (memoryMB > 1000) {
      // 1GB
      return {
        status: 'fail',
        message: 'Critical memory usage',
        data: { memoryMB }
      };
    } else if (memoryMB > 500) {
      // 500MB
      return {
        status: 'warn',
        message: 'High memory usage',
        data: { memoryMB }
      };
    } else {
      return {
        status: 'pass',
        message: 'Memory usage normal',
        data: { memoryMB }
      };
    }
  }

  private async checkErrorRate(): Promise<HealthCheck> {
    const metrics = this.performanceMonitor.getMetrics();
    const errorRate = metrics.totalRequests > 0 ? metrics.totalErrors / metrics.totalRequests : 0;

    if (errorRate > 0.2) {
      // 20%
      return {
        status: 'fail',
        message: 'High error rate',
        data: { errorRate }
      };
    } else if (errorRate > 0.1) {
      // 10%
      return {
        status: 'warn',
        message: 'Elevated error rate',
        data: { errorRate }
      };
    } else {
      return {
        status: 'pass',
        message: 'Error rate normal',
        data: { errorRate }
      };
    }
  }

  private async checkResponseTime(): Promise<HealthCheck> {
    const toolMetrics = this.performanceMonitor.getToolMetrics();
    const averageResponseTimes = Object.values(toolMetrics)
      .map((m) => m.averageResponseTime)
      .filter((t) => t > 0);

    if (averageResponseTimes.length === 0) {
      return {
        status: 'pass',
        message: 'No response time data',
        data: { averageMs: 0 }
      };
    }

    const overallAverage =
      averageResponseTimes.reduce((a, b) => a + b, 0) / averageResponseTimes.length;

    if (overallAverage > 5000) {
      // 5 seconds
      return {
        status: 'fail',
        message: 'Critical response times',
        data: { averageMs: Math.round(overallAverage) }
      };
    } else if (overallAverage > 2000) {
      // 2 seconds
      return {
        status: 'warn',
        message: 'Slow response times',
        data: { averageMs: Math.round(overallAverage) }
      };
    } else {
      return {
        status: 'pass',
        message: 'Response times normal',
        data: { averageMs: Math.round(overallAverage) }
      };
    }
  }

  private async checkQueueHealth(): Promise<HealthCheck> {
    const queueMetrics = this.performanceMonitor.getQueueMetrics();

    return {
      status: 'pass',
      message: 'Queue operational',
      data: {
        queueSize: queueMetrics.currentQueueSize,
        processing: queueMetrics.totalProcessed,
        averageWaitTime: queueMetrics.averageWaitTime
      }
    };
  }

  private addToHistory(entry: HealthHistoryEntry): void {
    this.healthHistory.push(entry);

    // Limit history size
    if (this.healthHistory.length > this.maxHistorySize) {
      this.healthHistory = this.healthHistory.slice(-this.maxHistorySize);
    }
  }
}
