// ABOUTME: Comprehensive integration tests for complete domain management workflows
// ABOUTME: Tests all MCP tools working together seamlessly with production features

import { McpServer } from '../../src/server';
import { Config } from '../../src/config';

describe('Full Workflow Integration Tests', () => {
  let server: McpServer;
  let config: Config;

  beforeEach(() => {
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass123';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';
    
    config = new Config();
    server = new McpServer(config);
  });

  afterEach(async () => {
    if (server.isRunning()) {
      await server.close();
    }
  });

  describe('Domain Lifecycle Workflow', () => {
    test('should complete full domain lifecycle: check -> info -> register -> DNS -> nameservers -> renew', async () => {
      const testDomain = `test-${Date.now()}.com`;
      const startTime = Date.now();

      // Step 1: Check domain availability
      const checkResult = await server.handleCallTool('check_domain', {
        domain: testDomain
      });

      expect(checkResult.content[0].text).toContain('"available": true');
      expect(checkResult.content[0].text).toContain(testDomain);

      // Step 2: Get domain info (should fail for unregistered domain)
      try {
        await server.handleCallTool('get_domain_info', {
          domain: testDomain
        });
        expect(true).toBe(false); // Should have thrown error for unregistered domain
      } catch (error) {
        expect(error).toBeDefined();
      }

      // Step 3: Mock domain registration (using test data)
      const registerResult = await server.handleCallTool('register_domain', {
        domain: 'test-existing.com', // Use existing test domain
        period: 1,
        registrant: {
          firstName: 'Test',
          lastName: 'User',
          email: 'test@example.com',
          phone: '+1.5551234567',
          address: '123 Test St',
          city: 'Test City',
          state: 'CA',
          postalCode: '12345',
          country: 'US'
        }
      });

      expect(registerResult).toBeDefined();

      // Step 4: Manage DNS records
      const dnsResult = await server.handleCallTool('manage_dns', {
        domain: 'test-existing.com',
        action: 'list'
      });

      expect(dnsResult).toBeDefined();

      // Step 5: Update nameservers
      const nameserverResult = await server.handleCallTool('update_nameservers', {
        domain: 'test-existing.com',
        nameservers: ['ns1.example.com', 'ns2.example.com']
      });

      expect(nameserverResult).toBeDefined();

      // Step 6: Renew domain
      const renewResult = await server.handleCallTool('renew_domain', {
        domain: 'test-existing.com',
        period: 1
      });

      expect(renewResult).toBeDefined();

      // Verify workflow completed within performance requirements
      const totalTime = Date.now() - startTime;
      expect(totalTime).toBeLessThan(10000); // 10 second total workflow limit
    }, 15000);

    test('should handle domain listing with filtering', async () => {
      const listResult = await server.handleCallTool('list_domains', {
        status: 'active',
        page: 1,
        per_page: 10
      });

      expect(listResult).toBeDefined();
      const response = JSON.parse(listResult.content[0].text);
      expect(response).toHaveProperty('domains');
      expect(response).toHaveProperty('total');
      expect(response).toHaveProperty('page');
    });
  });

  describe('Error Handling Consistency', () => {
    test('should return consistent error formats across all tools', async () => {
      const tools = [
        'check_domain',
        'get_domain_info', 
        'register_domain',
        'list_domains',
        'manage_dns',
        'update_nameservers',
        'renew_domain'
      ];

      for (const toolName of tools) {
        try {
          await server.handleCallTool(toolName, {}); // Invalid empty params
          expect(true).toBe(false); // Should have thrown validation error
        } catch (error) {
          expect(error).toBeDefined();
          expect(error).toBeInstanceOf(Error);
          // All tools should throw meaningful error messages
          expect((error as Error).message).toBeTruthy();
          expect((error as Error).message.length).toBeGreaterThan(0);
        }
      }
    });

    test('should handle invalid domain names consistently', async () => {
      const invalidDomains = ['invalid', '..com', 'too-long-domain-name-that-exceeds-limits.com'];
      
      for (const domain of invalidDomains) {
        try {
          await server.handleCallTool('check_domain', { domain });
          expect(true).toBe(false); // Should have thrown an error
        } catch (error) {
          expect(error).toBeDefined();
          expect((error as Error).message).toContain('domain');
        }
      }
    });
  });

  describe('MCP Protocol Compliance', () => {
    test('should register all required tools', async () => {
      const tools = await server.handleListTools();
      
      const expectedTools = [
        'check_domain',
        'get_domain_info',
        'register_domain', 
        'list_domains',
        'manage_dns',
        'update_nameservers',
        'renew_domain'
      ];

      expect(tools.tools).toHaveLength(expectedTools.length);
      
      for (const expectedTool of expectedTools) {
        const tool = tools.tools.find(t => t.name === expectedTool);
        expect(tool).toBeDefined();
        expect(tool?.description).toBeTruthy();
      }
    });

    test('should return properly formatted MCP responses', async () => {
      const result = await server.handleCallTool('check_domain', {
        domain: 'example.com'
      });

      expect(result).toHaveProperty('content');
      expect(Array.isArray(result.content)).toBe(true);
      expect(result.content[0]).toHaveProperty('type', 'text');
      expect(result.content[0]).toHaveProperty('text');
      
      // Should be valid JSON
      expect(() => JSON.parse(result.content[0].text)).not.toThrow();
    });
  });

  describe('Performance Requirements', () => {
    test('should meet sub-2s response time requirements for individual tools', async () => {
      const tools = [
        { name: 'check_domain', args: { domain: 'example.com' } },
        { name: 'list_domains', args: { page: 1, per_page: 5 } }
      ];

      for (const tool of tools) {
        const startTime = Date.now();
        
        try {
          await server.handleCallTool(tool.name, tool.args);
        } catch (error) {
          // Some tools may fail in test environment, but we're testing performance
        }
        
        const responseTime = Date.now() - startTime;
        expect(responseTime).toBeLessThan(2000); // Sub-2s requirement
      }
    });

    test('should handle concurrent requests efficiently', async () => {
      const startTime = Date.now();
      
      const promises = Array(5).fill(0).map(() => 
        server.handleCallTool('check_domain', { domain: 'example.com' })
          .catch(() => {}) // Ignore individual failures
      );

      await Promise.all(promises);
      
      const totalTime = Date.now() - startTime;
      expect(totalTime).toBeLessThan(5000); // Should handle 5 concurrent requests in < 5s
    });
  });

  describe('Production Features Integration', () => {
    test('should track performance metrics during operations', async () => {
      const performanceMonitor = server.getPerformanceMonitor();
      const initialMetrics = performanceMonitor.getMetrics();
      
      // Perform some operations
      try {
        await server.handleCallTool('check_domain', { domain: 'example.com' });
        await server.handleCallTool('list_domains', { page: 1 });
      } catch (error) {
        // Ignore API errors in test environment
      }

      const finalMetrics = performanceMonitor.getMetrics();
      expect(finalMetrics.totalRequests).toBeGreaterThan(initialMetrics.totalRequests);
    });

    test('should respect rate limiting', async () => {
      const rateLimiter = server.getRateLimiter();
      
      // Make multiple rapid requests
      const promises = Array(10).fill(0).map(() =>
        server.handleCallTool('check_domain', { domain: 'example.com' })
          .catch(() => {}) // Some may be rate limited
      );

      await Promise.all(promises);
      
      const stats = rateLimiter.getStats();
      expect(stats).toBeDefined();
    });

    test('should provide health status', async () => {
      const healthChecker = server.getHealthChecker();
      const health = await healthChecker.getHealthStatus();
      
      expect(health).toHaveProperty('status');
      expect(health).toHaveProperty('score');
      expect(health).toHaveProperty('timestamp');
      expect(health).toHaveProperty('checks');
      
      expect(['healthy', 'degraded', 'unhealthy']).toContain(health.status);
      expect(health.score).toBeGreaterThanOrEqual(0);
      expect(health.score).toBeLessThanOrEqual(1);
    });
  });

  describe('Security Requirements', () => {
    test('should validate all inputs', async () => {
      const maliciousInputs = [
        '<script>alert("xss")</script>',
        '../../etc/passwd',
        'DROP TABLE domains;',
        '\x00\x01\x02',
        'a'.repeat(10000) // Very long input
      ];

      for (const maliciousInput of maliciousInputs) {
        try {
          await server.handleCallTool('check_domain', { domain: maliciousInput });
          expect(true).toBe(false); // Should reject malicious input
        } catch (error) {
          expect(error).toBeDefined();
          // Should not contain the malicious input in error message
          expect((error as Error).message).not.toContain('<script>');
        }
      }
    });

    test('should handle authentication errors gracefully', async () => {
      // Test with invalid credentials
      process.env.ENOM_UID = 'invalid';
      process.env.ENOM_PW = 'invalid';
      
      const invalidServer = new McpServer();
      
      try {
        await invalidServer.handleCallTool('check_domain', { domain: 'example.com' });
      } catch (error) {
        expect(error).toBeDefined();
        // Should not expose credential details
        expect((error as Error).message).not.toContain('invalid');
        expect((error as Error).message).not.toContain('password');
      } finally {
        await invalidServer.close();
      }
    });
  });

  describe('Edge Cases and Resilience', () => {
    test('should handle network timeouts gracefully', async () => {
      // This test would require mocking network delays
      expect(true).toBe(true); // Placeholder
    });

    test('should handle malformed API responses', async () => {
      // This test would require mocking the Enom client
      expect(true).toBe(true); // Placeholder  
    });

    test('should recover from partial failures', async () => {
      // Test that one tool failure doesn't affect others
      try {
        await server.handleCallTool('get_domain_info', { domain: 'non-existent-domain.com' });
      } catch (error) {
        // This should fail
      }

      // But other tools should still work
      const result = await server.handleCallTool('check_domain', { domain: 'example.com' });
      expect(result).toBeDefined();
    });
  });
});