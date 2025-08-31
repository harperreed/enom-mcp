// ABOUTME: Test suite for performance monitoring and metrics collection
// ABOUTME: Tests request tracking, response times, error rates, and resource usage monitoring

import { PerformanceMonitor } from '../../src/production/performanceMonitor';

describe('PerformanceMonitor', () => {
  let performanceMonitor: PerformanceMonitor;

  beforeEach(() => {
    performanceMonitor = new PerformanceMonitor();
  });

  describe('request tracking', () => {
    test('should track total request count', async () => {
      performanceMonitor.recordRequest('check_domain');
      performanceMonitor.recordRequest('register_domain');
      performanceMonitor.recordRequest('check_domain');

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.totalRequests).toBe(3);
    });

    test('should track requests per tool', async () => {
      performanceMonitor.recordRequest('check_domain');
      performanceMonitor.recordRequest('check_domain');
      performanceMonitor.recordRequest('register_domain');

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].requestCount).toBe(2);
      expect(toolMetrics['register_domain'].requestCount).toBe(1);
    });

    test('should track concurrent requests', async () => {
      const startTime1 = performanceMonitor.startRequest('check_domain');
      const startTime2 = performanceMonitor.startRequest('register_domain');

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.concurrentRequests).toBe(2);

      performanceMonitor.endRequest('check_domain', startTime1, true);

      const metricsAfter = performanceMonitor.getMetrics();
      expect(metricsAfter.concurrentRequests).toBe(1);
    });

    test('should track peak concurrent requests', async () => {
      // Start 5 concurrent requests
      const startTimes = [];
      for (let i = 0; i < 5; i++) {
        startTimes.push(performanceMonitor.startRequest('check_domain'));
      }

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.peakConcurrentRequests).toBe(5);

      // End all requests
      startTimes.forEach(startTime => {
        performanceMonitor.endRequest('check_domain', startTime, true);
      });

      // Peak should still be 5
      const finalMetrics = performanceMonitor.getMetrics();
      expect(finalMetrics.peakConcurrentRequests).toBe(5);
      expect(finalMetrics.concurrentRequests).toBe(0);
    });
  });

  describe('response time tracking', () => {
    test('should track response times', async () => {
      jest.useFakeTimers();

      const startTime = performanceMonitor.startRequest('check_domain');
      
      // Simulate 500ms request
      jest.advanceTimersByTime(500);
      
      performanceMonitor.endRequest('check_domain', startTime, true);

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].totalResponseTime).toBe(500);
      expect(toolMetrics['check_domain'].averageResponseTime).toBe(500);

      jest.useRealTimers();
    });

    test('should calculate average response times correctly', async () => {
      jest.useFakeTimers();

      // First request - 100ms
      let startTime = performanceMonitor.startRequest('check_domain');
      jest.advanceTimersByTime(100);
      performanceMonitor.endRequest('check_domain', startTime, true);

      // Second request - 300ms
      startTime = performanceMonitor.startRequest('check_domain');
      jest.advanceTimersByTime(300);
      performanceMonitor.endRequest('check_domain', startTime, true);

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].averageResponseTime).toBe(200); // (100 + 300) / 2

      jest.useRealTimers();
    });

    test('should track slowest requests', async () => {
      jest.useFakeTimers();

      // Fast request
      let startTime = performanceMonitor.startRequest('check_domain');
      jest.advanceTimersByTime(100);
      performanceMonitor.endRequest('check_domain', startTime, true);

      // Slow request
      startTime = performanceMonitor.startRequest('check_domain');
      jest.advanceTimersByTime(2000);
      performanceMonitor.endRequest('check_domain', startTime, true);

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].slowestRequest).toBe(2000);

      jest.useRealTimers();
    });
  });

  describe('error tracking', () => {
    test('should track error counts', async () => {
      const startTime1 = performanceMonitor.startRequest('check_domain');
      const startTime2 = performanceMonitor.startRequest('check_domain');
      const startTime3 = performanceMonitor.startRequest('register_domain');

      performanceMonitor.endRequest('check_domain', startTime1, true);  // success
      performanceMonitor.endRequest('check_domain', startTime2, false); // error
      performanceMonitor.endRequest('register_domain', startTime3, false); // error

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].errorCount).toBe(1);
      expect(toolMetrics['register_domain'].errorCount).toBe(1);

      const globalMetrics = performanceMonitor.getMetrics();
      expect(globalMetrics.totalErrors).toBe(2);
    });

    test('should calculate error rates correctly', async () => {
      // 2 successful requests, 1 error
      const startTime1 = performanceMonitor.startRequest('check_domain');
      const startTime2 = performanceMonitor.startRequest('check_domain');
      const startTime3 = performanceMonitor.startRequest('check_domain');

      performanceMonitor.endRequest('check_domain', startTime1, true);
      performanceMonitor.endRequest('check_domain', startTime2, true);
      performanceMonitor.endRequest('check_domain', startTime3, false);

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].errorRate).toBeCloseTo(0.333, 2); // 1/3
    });

    test('should record specific error types', async () => {
      performanceMonitor.recordError('check_domain', 'ValidationError', 'Invalid domain format');
      performanceMonitor.recordError('check_domain', 'APIError', 'Enom API timeout');
      performanceMonitor.recordError('register_domain', 'ValidationError', 'Invalid contact info');

      const errorMetrics = performanceMonitor.getErrorMetrics();
      expect(errorMetrics['ValidationError']).toBe(2);
      expect(errorMetrics['APIError']).toBe(1);
    });
  });

  describe('memory monitoring', () => {
    test('should track memory usage', async () => {
      performanceMonitor.updateMemoryUsage();

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.memoryUsage.heapUsed).toBeGreaterThan(0);
      expect(metrics.memoryUsage.heapTotal).toBeGreaterThan(0);
      expect(metrics.memoryUsage.external).toBeGreaterThan(0);
    });

    test('should track peak memory usage', async () => {
      performanceMonitor.updateMemoryUsage();
      const initialMetrics = performanceMonitor.getMetrics();
      const initialPeak = initialMetrics.peakMemoryUsage;

      // Simulate memory spike (this is just for testing, won't actually increase memory)
      performanceMonitor.recordMemorySpike(initialPeak + 1000000); // 1MB more

      const updatedMetrics = performanceMonitor.getMetrics();
      expect(updatedMetrics.peakMemoryUsage).toBe(initialPeak + 1000000);
    });

    test('should detect memory leaks', async () => {
      const initialMemory = 50 * 1024 * 1024; // 50 MiB
      const warningThreshold = 100 * 1024 * 1024; // 100 MiB

      // Reset memory leak detection to ensure clean test state
      performanceMonitor.resetMemoryLeakDetection();

      performanceMonitor.recordMemorySpike(initialMemory);
      expect(performanceMonitor.isMemoryLeakDetected()).toBe(false);

      performanceMonitor.recordMemorySpike(warningThreshold + 1024 * 1024); // 101 MiB
      expect(performanceMonitor.isMemoryLeakDetected()).toBe(true);
    });
  });

  describe('rate limiting metrics', () => {
    test('should track rate limit hits', async () => {
      performanceMonitor.recordRateLimitHit('check_domain', 'tool_limit');
      performanceMonitor.recordRateLimitHit('register_domain', 'global_limit');
      performanceMonitor.recordRateLimitHit('check_domain', 'global_limit');

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.rateLimitHits).toBe(3);

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['check_domain'].rateLimitHits).toBe(2);
      expect(toolMetrics['register_domain'].rateLimitHits).toBe(1);
    });

    test('should track rate limit types', async () => {
      performanceMonitor.recordRateLimitHit('check_domain', 'tool_limit');
      performanceMonitor.recordRateLimitHit('register_domain', 'global_limit');
      performanceMonitor.recordRateLimitHit('manage_dns', 'global_limit');

      const rateLimitMetrics = performanceMonitor.getRateLimitMetrics();
      expect(rateLimitMetrics['tool_limit']).toBe(1);
      expect(rateLimitMetrics['global_limit']).toBe(2);
    });
  });

  describe('health metrics', () => {
    test('should calculate overall health score', async () => {
      // Good scenario - low error rate, good response times
      for (let i = 0; i < 10; i++) {
        const startTime = performanceMonitor.startRequest('check_domain');
        // Simulate short response time
        performanceMonitor.endRequest('check_domain', startTime + 100, true);
      }

      const health = performanceMonitor.getHealthScore();
      expect(health.score).toBeGreaterThan(0.8); // Should be healthy
      expect(health.status).toBe('healthy');
    });

    test('should detect unhealthy conditions', async () => {
      // Bad scenario - high error rate
      for (let i = 0; i < 10; i++) {
        const startTime = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest('check_domain', startTime + 100, false); // All errors
      }

      const health = performanceMonitor.getHealthScore();
      expect(health.score).toBeLessThan(0.5); // Should be unhealthy
      expect(health.status).toBe('unhealthy');
      expect(health.issues).toContain('High error rate');
    });

    test('should detect degraded performance', async () => {
      // Slow responses
      for (let i = 0; i < 10; i++) {
        const startTime = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest('check_domain', startTime + 5000, true); // 5s responses
      }

      const health = performanceMonitor.getHealthScore();
      expect(health.score).toBeLessThan(0.8);
      expect(health.status).toBe('degraded');
      expect(health.issues).toContain('Slow response times');
    });
  });

  describe('metrics reset and cleanup', () => {
    test('should reset metrics correctly', async () => {
      // Generate some metrics
      const startTime = performanceMonitor.startRequest('check_domain');
      performanceMonitor.endRequest('check_domain', startTime, false);
      performanceMonitor.recordRateLimitHit('check_domain', 'global_limit');

      let metrics = performanceMonitor.getMetrics();
      expect(metrics.totalRequests).toBe(1);
      expect(metrics.totalErrors).toBe(1);
      expect(metrics.rateLimitHits).toBe(1);

      // Reset
      performanceMonitor.reset();

      metrics = performanceMonitor.getMetrics();
      expect(metrics.totalRequests).toBe(0);
      expect(metrics.totalErrors).toBe(0);
      expect(metrics.rateLimitHits).toBe(0);
      expect(metrics.concurrentRequests).toBe(0);
    });

    test('should handle window-based metrics cleanup', async () => {
      jest.useFakeTimers();

      // Create some metrics
      const startTime = performanceMonitor.startRequest('check_domain');
      performanceMonitor.endRequest('check_domain', startTime, true);

      let metrics = performanceMonitor.getMetrics();
      expect(metrics.totalRequests).toBe(1);

      // Fast-forward 1 hour
      jest.advanceTimersByTime(60 * 60 * 1000);

      // Trigger cleanup (this would normally be called periodically)
      performanceMonitor.cleanupOldMetrics();

      // Recent metrics should still be there, but can test that the method runs without error
      metrics = performanceMonitor.getMetrics();
      expect(metrics).toBeDefined();

      jest.useRealTimers();
    });
  });
});