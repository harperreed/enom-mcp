// ABOUTME: Test suite for rate limiting functionality with global and per-tool limits
// ABOUTME: Tests request throttling, queuing, and burst traffic handling

import { RateLimiter } from '../../src/production/rateLimiter';
import { PerformanceMonitor } from '../../src/production/performanceMonitor';

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;
  let performanceMonitor: PerformanceMonitor;

  beforeEach(() => {
    performanceMonitor = new PerformanceMonitor();
    rateLimiter = new RateLimiter({
      globalLimit: 100, // requests per minute
      perToolLimits: {
        'check_domain': 150, // Higher than global to test global limits
        'register_domain': 50,
        'manage_dns': 80,
        'renew_domain': 60,
        'list_domains': 75,
        'get_domain_info': 120,
        'update_nameservers': 40
      },
      windowSizeMs: 60000 // 1 minute
    }, performanceMonitor);
  });

  afterEach(() => {
    rateLimiter.reset();
  });

  describe('global rate limiting', () => {
    test('should allow requests under global limit', async () => {
      // Make 50 requests, all should pass
      for (let i = 0; i < 50; i++) {
        const result = await rateLimiter.checkLimit('test-client', 'check_domain');
        expect(result.allowed).toBe(true);
        expect(result.remainingRequests).toBe(100 - (i + 1));
      }
    });

    test('should block requests over global limit', async () => {
      // Make 101 requests, last one should be blocked
      for (let i = 0; i < 100; i++) {
        await rateLimiter.checkLimit('test-client', 'check_domain');
      }

      const result = await rateLimiter.checkLimit('test-client', 'check_domain');
      expect(result.allowed).toBe(false);
      expect(result.retryAfter).toBeGreaterThan(0);
      expect(result.reason).toBe('Global rate limit exceeded');
    });

    test('should reset global limit after window expires', async () => {
      jest.useFakeTimers();

      // Exhaust global limit
      for (let i = 0; i < 100; i++) {
        await rateLimiter.checkLimit('test-client', 'check_domain');
      }

      // Should be blocked
      let result = await rateLimiter.checkLimit('test-client', 'check_domain');
      expect(result.allowed).toBe(false);

      // Fast-forward past window
      jest.advanceTimersByTime(60001);

      // Should be allowed again
      result = await rateLimiter.checkLimit('test-client', 'check_domain');
      expect(result.allowed).toBe(true);

      jest.useRealTimers();
    });
  });

  describe('per-tool rate limiting', () => {
    test('should enforce per-tool limits', async () => {
      // update_nameservers has limit of 40
      for (let i = 0; i < 40; i++) {
        const result = await rateLimiter.checkLimit('test-client', 'update_nameservers');
        expect(result.allowed).toBe(true);
      }

      // 41st request should be blocked for this tool
      const result = await rateLimiter.checkLimit('test-client', 'update_nameservers');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Tool rate limit exceeded for update_nameservers');
    });

    test('should allow different tools to have independent limits', async () => {
      // Exhaust update_nameservers limit (40)
      for (let i = 0; i < 40; i++) {
        await rateLimiter.checkLimit('test-client', 'update_nameservers');
      }

      // update_nameservers should be blocked
      let result = await rateLimiter.checkLimit('test-client', 'update_nameservers');
      expect(result.allowed).toBe(false);

      // But register_domain should still work (has 50 limit)
      result = await rateLimiter.checkLimit('test-client', 'register_domain');
      expect(result.allowed).toBe(true);
    });

    test('should handle tools with different limits correctly', async () => {
      // register_domain has limit of 50
      for (let i = 0; i < 50; i++) {
        const result = await rateLimiter.checkLimit('test-client', 'register_domain');
        expect(result.allowed).toBe(true);
      }

      // 51st register_domain request should be blocked
      const result = await rateLimiter.checkLimit('test-client', 'register_domain');
      expect(result.allowed).toBe(false);
    });
  });

  describe('multiple clients', () => {
    test('should track limits separately per client', async () => {
      // Client 1 exhausts their update_nameservers limit
      for (let i = 0; i < 40; i++) {
        await rateLimiter.checkLimit('client-1', 'update_nameservers');
      }

      // Client 1 should be blocked
      let result = await rateLimiter.checkLimit('client-1', 'update_nameservers');
      expect(result.allowed).toBe(false);

      // Client 2 should still be allowed
      result = await rateLimiter.checkLimit('client-2', 'update_nameservers');
      expect(result.allowed).toBe(true);
    });

    test('should still enforce global limit across all clients', async () => {
      // Fill up most of global limit with client-1
      for (let i = 0; i < 60; i++) {
        await rateLimiter.checkLimit('client-1', 'check_domain');
      }

      // Use rest with client-2
      for (let i = 0; i < 40; i++) {
        await rateLimiter.checkLimit('client-2', 'check_domain');
      }

      // Next request from any client should be blocked
      const result = await rateLimiter.checkLimit('client-3', 'check_domain');
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Global rate limit exceeded');
    });
  });

  describe('burst handling', () => {
    test('should handle burst traffic within limits', async () => {
      const promises: Promise<any>[] = [];
      
      // Send 20 concurrent requests
      for (let i = 0; i < 20; i++) {
        promises.push(rateLimiter.checkLimit('test-client', 'check_domain'));
      }

      const results = await Promise.all(promises);
      
      // All should be allowed (within check_domain limit of 30)
      results.forEach(result => {
        expect(result.allowed).toBe(true);
      });
    });

    test('should handle burst traffic exceeding limits', async () => {
      const promises: Promise<any>[] = [];
      
      // Send 50 concurrent requests (exceeds update_nameservers limit of 40)
      for (let i = 0; i < 50; i++) {
        promises.push(rateLimiter.checkLimit('test-client', 'update_nameservers'));
      }

      const results = await Promise.all(promises);
      
      const allowed = results.filter(r => r.allowed);
      const blocked = results.filter(r => !r.allowed);
      
      // Should have exactly 40 allowed, 10 blocked
      expect(allowed.length).toBe(40);
      expect(blocked.length).toBe(10);
    });
  });

  describe('metrics integration', () => {
    test('should record rate limit hits in performance monitor', async () => {
      // Exhaust update_nameservers limit to trigger rate limiting
      for (let i = 0; i < 40; i++) {
        await rateLimiter.checkLimit('test-client', 'update_nameservers');
      }

      // This should be rate limited
      await rateLimiter.checkLimit('test-client', 'update_nameservers');

      const metrics = performanceMonitor.getMetrics();
      expect(metrics.rateLimitHits).toBeGreaterThan(0);
    });

    test('should track rate limit metrics per tool', async () => {
      // Trigger rate limiting for different tools
      for (let i = 0; i < 41; i++) {
        await rateLimiter.checkLimit('test-client', 'update_nameservers');
      }

      for (let i = 0; i < 51; i++) {
        await rateLimiter.checkLimit('test-client', 'register_domain');
      }

      const toolMetrics = performanceMonitor.getToolMetrics();
      expect(toolMetrics['update_nameservers'].rateLimitHits).toBeGreaterThan(0);
      expect(toolMetrics['register_domain'].rateLimitHits).toBeGreaterThan(0);
    });
  });

  describe('configuration', () => {
    test('should respect custom rate limit configuration', async () => {
      const customRateLimiter = new RateLimiter({
        globalLimit: 50,
        perToolLimits: {
          'check_domain': 10
        },
        windowSizeMs: 30000
      }, performanceMonitor);

      // Should allow 10 requests (custom limit)
      for (let i = 0; i < 10; i++) {
        const result = await customRateLimiter.checkLimit('test-client', 'check_domain');
        expect(result.allowed).toBe(true);
      }

      // 11th should be blocked
      const result = await customRateLimiter.checkLimit('test-client', 'check_domain');
      expect(result.allowed).toBe(false);
    });

    test('should handle undefined tool limits gracefully', async () => {
      // Request for tool not in configuration should use global limit only
      const result = await rateLimiter.checkLimit('test-client', 'unknown_tool');
      expect(result.allowed).toBe(true);
    });
  });

  describe('error handling', () => {
    test('should handle invalid client IDs', async () => {
      expect(async () => {
        await rateLimiter.checkLimit('', 'check_domain');
      }).rejects.toThrow('Client ID cannot be empty');

      expect(async () => {
        await rateLimiter.checkLimit(null as any, 'check_domain');
      }).rejects.toThrow('Client ID must be a string');
    });

    test('should handle invalid tool names', async () => {
      expect(async () => {
        await rateLimiter.checkLimit('test-client', '');
      }).rejects.toThrow('Tool name cannot be empty');

      expect(async () => {
        await rateLimiter.checkLimit('test-client', null as any);
      }).rejects.toThrow('Tool name must be a string');
    });
  });
});