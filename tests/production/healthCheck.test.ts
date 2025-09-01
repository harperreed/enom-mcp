// ABOUTME: Test suite for health check endpoints and system monitoring
// ABOUTME: Tests health status reporting, system diagnostics, and monitoring endpoints

import { HealthChecker } from '../../src/production/healthChecker';
import { PerformanceMonitor } from '../../src/production/performanceMonitor';
import { EnomClient } from '../../src/api/client';
import { Config } from '../../src/config';

describe('HealthChecker', () => {
  let healthChecker: HealthChecker;
  let performanceMonitor: PerformanceMonitor;
  let mockEnomClient: jest.Mocked<EnomClient>;
  let config: Config;

  beforeEach(() => {
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass123';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';

    config = new Config();
    performanceMonitor = new PerformanceMonitor();

    mockEnomClient = {
      makeRequest: jest.fn(),
      parseXMLResponse: jest.fn(),
      handleError: jest.fn()
    } as any;

    healthChecker = new HealthChecker(performanceMonitor, mockEnomClient, config);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('basic health checks', () => {
    test('should return healthy status when all systems are OK', async () => {
      // Mock successful API connectivity
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0']
        }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.status).toBe('healthy');
      expect(health.score).toBeGreaterThan(0.8);
      expect(health.timestamp).toBeDefined();
    });

    test('should return basic health structure', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health).toMatchObject({
        status: expect.stringMatching(/healthy|degraded|unhealthy/),
        score: expect.any(Number),
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        version: expect.any(String),
        checks: expect.any(Object)
      });
    });

    test('should include all required health checks', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks).toHaveProperty('api_connectivity');
      expect(health.checks).toHaveProperty('memory_usage');
      expect(health.checks).toHaveProperty('error_rate');
      expect(health.checks).toHaveProperty('response_time');
      expect(health.checks).toHaveProperty('queue_health');
    });
  });

  describe('API connectivity checks', () => {
    test('should detect API connectivity issues', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Connection timeout'));

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.api_connectivity.status).toBe('fail');
      expect(health.checks.api_connectivity.message).toContain('Connection timeout');
      expect(health.status).toBe('degraded');
    });

    test('should handle API errors correctly', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Invalid credentials']
          }
        }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.api_connectivity.status).toBe('fail');
      expect(health.checks.api_connectivity.message).toContain('Invalid credentials');
    });

    test('should succeed with valid API response', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1']
        }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.api_connectivity.status).toBe('pass');
      expect(health.checks.api_connectivity.responseTime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('memory health checks', () => {
    test('should detect healthy memory usage', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Mock normal memory usage
      jest.spyOn(process, 'memoryUsage').mockReturnValue({
        rss: 50 * 1024 * 1024, // 50MB
        heapTotal: 30 * 1024 * 1024, // 30MB
        heapUsed: 20 * 1024 * 1024, // 20MB
        external: 5 * 1024 * 1024, // 5MB
        arrayBuffers: 1 * 1024 * 1024 // 1MB
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.memory_usage.status).toBe('pass');
      expect(health.checks.memory_usage.data?.memoryMB).toBe(50);
    });

    test('should detect high memory usage', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Mock high memory usage (500MB) - should trigger warn status
      const memoryMock = jest.spyOn(process, 'memoryUsage').mockReturnValue({
        rss: 600 * 1024 * 1024, // 600MB to ensure it triggers warn
        heapTotal: 400 * 1024 * 1024,
        heapUsed: 350 * 1024 * 1024,
        external: 50 * 1024 * 1024,
        arrayBuffers: 10 * 1024 * 1024
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.memory_usage.status).toBe('warn');
      expect(health.checks.memory_usage.message).toContain('High memory usage');
      expect(health.checks.memory_usage.data?.memoryMB).toBe(600);

      memoryMock.mockRestore();
    });

    test('should detect memory leaks', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Mock very high memory usage (1GB)
      jest.spyOn(process, 'memoryUsage').mockReturnValue({
        rss: 1024 * 1024 * 1024,
        heapTotal: 800 * 1024 * 1024,
        heapUsed: 700 * 1024 * 1024,
        external: 100 * 1024 * 1024,
        arrayBuffers: 50 * 1024 * 1024
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.memory_usage.status).toBe('fail');
      expect(health.checks.memory_usage.message).toContain('Critical memory usage');
    });
  });

  describe('error rate checks', () => {
    test('should detect healthy error rates', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Simulate low error rate (5%)
      for (let i = 0; i < 20; i++) {
        const requestId = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest(requestId, i < 19); // 1 error out of 20
      }

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.error_rate.status).toBe('pass');
      expect(health.checks.error_rate.data?.errorRate).toBeLessThan(0.1); // Less than 10%
    });

    test('should detect high error rates', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Simulate high error rate (50%)
      for (let i = 0; i < 20; i++) {
        const requestId = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest(requestId, i % 2 === 0); // 50% error rate
      }

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.error_rate.status).toBe('fail');
      expect(health.checks.error_rate.data?.errorRate).toBeGreaterThan(0.4);
      expect(health.checks.error_rate.message).toContain('High error rate');
    });
  });

  describe('response time checks', () => {
    test('should detect healthy response times', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Simulate fast responses (100ms average)
      for (let i = 0; i < 10; i++) {
        const requestId = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest(requestId, true);
      }

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.response_time.status).toBe('pass');
      expect(health.checks.response_time.data?.averageMs).toBeLessThan(500);
    });

    test('should detect slow response times', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Mock Date.now() to simulate slow responses
      let callCount = 0;
      const originalDateNow = Date.now;
      jest.spyOn(Date, 'now').mockImplementation(() => {
        const baseTime = originalDateNow();
        // For endRequest calls (odd numbers), return time + 3000ms
        if (callCount % 2 === 1) {
          callCount++;
          return baseTime + 3000;
        }
        callCount++;
        return baseTime;
      });

      // Simulate slow responses
      for (let i = 0; i < 10; i++) {
        const requestId = performanceMonitor.startRequest('check_domain');
        performanceMonitor.endRequest(requestId, true);
      }

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.response_time.status).toBe('warn');
      expect(health.checks.response_time.data?.averageMs).toBeGreaterThan(2000);
      expect(health.checks.response_time.message).toContain('Slow response times');

      jest.restoreAllMocks();
    });
  });

  describe('queue health checks', () => {
    test('should report healthy queue status', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const health = await healthChecker.getHealthStatus();

      expect(health.checks.queue_health.status).toBe('pass');
      expect(health.checks.queue_health.data?.queueSize).toBeDefined();
      expect(health.checks.queue_health.data?.processing).toBeDefined();
    });
  });

  describe('detailed health checks', () => {
    test('should provide detailed system information', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const detailed = await healthChecker.getDetailedHealth();

      expect(detailed).toMatchObject({
        health: expect.any(Object),
        system: {
          nodeVersion: expect.any(String),
          platform: expect.any(String),
          uptime: expect.any(Number),
          loadAverage: expect.any(Array),
          cpuUsage: expect.any(Object)
        },
        metrics: expect.any(Object),
        dependencies: expect.any(Object)
      });
    });

    test('should include performance metrics in detailed health', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Generate some metrics
      const requestId = performanceMonitor.startRequest('check_domain');
      performanceMonitor.endRequest(requestId, true);

      const detailed = await healthChecker.getDetailedHealth();

      expect(detailed.metrics.totalRequests).toBeGreaterThan(0);
      expect(detailed.metrics.toolMetrics).toBeDefined();
    });

    test('should check external dependencies', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const detailed = await healthChecker.getDetailedHealth();

      expect(detailed.dependencies).toHaveProperty('enom_api');
      expect(detailed.dependencies.enom_api).toMatchObject({
        status: expect.stringMatching(/healthy|unhealthy/),
        responseTime: expect.any(Number)
      });
    });
  });

  describe('health monitoring', () => {
    test('should track health history', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Check health multiple times
      await healthChecker.getHealthStatus();
      await healthChecker.getHealthStatus();
      await healthChecker.getHealthStatus();

      const history = healthChecker.getHealthHistory();
      expect(history).toHaveLength(3);
      expect(history[0]).toMatchObject({
        timestamp: expect.any(String),
        status: expect.any(String),
        score: expect.any(Number)
      });
    });

    test('should limit health history size', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Check health many times
      for (let i = 0; i < 150; i++) {
        await healthChecker.getHealthStatus();
      }

      const history = healthChecker.getHealthHistory();
      expect(history.length).toBeLessThanOrEqual(100); // Should limit to 100 entries
    });

    test('should provide health trends', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      // Generate multiple health checks
      for (let i = 0; i < 10; i++) {
        await healthChecker.getHealthStatus();
      }

      const trends = healthChecker.getHealthTrends();
      expect(trends).toMatchObject({
        averageScore: expect.any(Number),
        trend: expect.stringMatching(/improving|stable|degrading/),
        recentIssues: expect.any(Array)
      });
    });
  });

  describe('readiness checks', () => {
    test('should report ready when all systems are operational', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': { ErrCount: ['0'] }
      });

      const readiness = await healthChecker.checkReadiness();

      expect(readiness.ready).toBe(true);
      expect(readiness.checks).toBeDefined();
    });

    test('should report not ready when critical systems fail', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('API unavailable'));

      const readiness = await healthChecker.checkReadiness();

      expect(readiness.ready).toBe(false);
      expect(readiness.failedChecks).toContain('api_connectivity');
    });
  });

  describe('liveness checks', () => {
    test('should report alive when process is responsive', async () => {
      const liveness = await healthChecker.checkLiveness();

      expect(liveness.alive).toBe(true);
      expect(liveness.timestamp).toBeDefined();
    });

    test('should include basic process information', async () => {
      const liveness = await healthChecker.checkLiveness();

      expect(liveness).toMatchObject({
        alive: true,
        timestamp: expect.any(String),
        uptime: expect.any(Number),
        memoryUsage: expect.any(Object)
      });
    });
  });

  describe('error handling', () => {
    test('should handle health check timeouts', async () => {
      jest.setTimeout(1000);

      // Mock slow API response
      mockEnomClient.makeRequest.mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 2000))
      );

      const health = await healthChecker.getHealthStatus({ timeout: 500 });

      expect(health.checks.api_connectivity.status).toBe('fail');
      expect(health.checks.api_connectivity.message).toContain('timeout');
    });

    test('should continue with other checks if one fails', async () => {
      // Mock API failure
      mockEnomClient.makeRequest.mockRejectedValue(new Error('API failure'));

      const health = await healthChecker.getHealthStatus();

      // API check should fail
      expect(health.checks.api_connectivity.status).toBe('fail');

      // But other checks should still run
      expect(health.checks.memory_usage).toBeDefined();
      expect(health.checks.error_rate).toBeDefined();
    });
  });
});
