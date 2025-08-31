// ABOUTME: Test suite for domain listing tool with pagination and filtering
// ABOUTME: Tests basic listing, pagination, status filters, and performance scenarios

import { ListDomainsTool } from '../../src/tools/listDomains';
import { EnomClient } from '../../src/api/client';

describe('ListDomainsTool', () => {
  let listDomainsTool: ListDomainsTool;
  let mockEnomClient: jest.Mocked<EnomClient>;

  beforeEach(() => {
    // Set up environment variables for Config
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass123';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';
    process.env.ENOM_RESPONSETYPE = 'XML';

    mockEnomClient = {
      makeRequest: jest.fn(),
      parseXMLResponse: jest.fn(),
      handleError: jest.fn()
    } as any;
    listDomainsTool = new ListDomainsTool(mockEnomClient);
  });

  describe('getDefinition', () => {
    test('should return correct tool definition', () => {
      const definition = listDomainsTool.getDefinition();
      expect(definition.name).toBe('list_domains');
      expect(definition.description).toContain('List domains with pagination and filtering');
      expect(definition.inputSchema.properties.page).toBeDefined();
      expect(definition.inputSchema.properties.per_page).toBeDefined();
      expect(definition.inputSchema.properties.status).toBeDefined();
      expect(definition.inputSchema.properties.expiring_days).toBeDefined();
    });
  });

  describe('parameter validation', () => {
    test('should work with no parameters (defaults)', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['example1.com'],
                Status: ['Registered'],
                Expiration: ['2025-01-01 00:00:00'],
                AutoRenew: ['1']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({});
      expect(result.page).toBe(1);
      expect(result.domains).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    test('should reject invalid page number', async () => {
      await expect(listDomainsTool.execute({ page: 0 })).rejects.toThrow('Page must be a positive integer');
    });

    test('should reject invalid per_page number', async () => {
      await expect(listDomainsTool.execute({ per_page: 0 })).rejects.toThrow('Per page must be between 1 and 100');
    });

    test('should reject per_page over limit', async () => {
      await expect(listDomainsTool.execute({ per_page: 101 })).rejects.toThrow('Per page must be between 1 and 100');
    });

    test('should reject invalid status filter', async () => {
      await expect(listDomainsTool.execute({ status: 'invalid' })).rejects.toThrow('Invalid status filter');
    });

    test('should reject invalid expiring_days', async () => {
      await expect(listDomainsTool.execute({ expiring_days: -1 })).rejects.toThrow('Expiring days must be a positive integer');
    });
  });

  describe('basic domain listing', () => {
    test('should list domains with correct format', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['example1.com'],
                Status: ['Registered'],
                Expiration: ['2025-01-01 00:00:00'],
                AutoRenew: ['1']
              },
              {
                Domain: ['example2.org'],
                Status: ['Active'],
                Expiration: ['2025-06-15 12:30:45'],
                AutoRenew: ['0']
              }
            ],
            Count: ['2']
          }]
        }
      });

      const result = await listDomainsTool.execute({});

      expect(result).toMatchObject({
        domains: [
          {
            domain: 'example1.com',
            status: 'active',
            expiration_date: '2025-01-01T00:00:00.000Z',
            auto_renew: true
          },
          {
            domain: 'example2.org',
            status: 'active',
            expiration_date: '2025-06-15T12:30:45.000Z',
            auto_renew: false
          }
        ],
        total: 2,
        page: 1,
        pages: 1
      });
    });

    test('should handle empty domain list', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [],
            Count: ['0']
          }]
        }
      });

      const result = await listDomainsTool.execute({});
      expect(result.domains).toHaveLength(0);
      expect(result.total).toBe(0);
      expect(result.pages).toBe(0);
    });
  });

  describe('pagination', () => {
    test('should handle pagination correctly', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['example3.com'],
                Status: ['Registered'],
                Expiration: ['2025-03-01 00:00:00'],
                AutoRenew: ['1']
              }
            ],
            Count: ['25'] // Total count
          }]
        }
      });

      const result = await listDomainsTool.execute({ page: 2, per_page: 10 });

      expect(result.page).toBe(2);
      expect(result.total).toBe(25);
      expect(result.pages).toBe(3); // ceil(25/10)
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 2,
        PageSize: 10
      });
    });

    test('should calculate pages correctly for exact multiples', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [],
            Count: ['50']
          }]
        }
      });

      const result = await listDomainsTool.execute({ per_page: 25 });
      expect(result.pages).toBe(2); // 50/25 = 2 exactly
    });

    test('should handle large datasets efficiently', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: Array.from({ length: 100 }, (_, i) => ({
              Domain: [`domain${i}.com`],
              Status: ['Registered'],
              Expiration: ['2025-01-01 00:00:00'],
              AutoRenew: ['1']
            })),
            Count: ['1000']
          }]
        }
      });

      const result = await listDomainsTool.execute({ per_page: 100 });
      expect(result.domains).toHaveLength(100);
      expect(result.total).toBe(1000);
      expect(result.pages).toBe(10);
    });
  });

  describe('status filtering', () => {
    test('should filter by active status', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['active1.com'],
                Status: ['Registered'],
                Expiration: ['2025-01-01 00:00:00'],
                AutoRenew: ['1']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({ status: 'active' });
      expect(result.domains).toHaveLength(1);
      expect(result.domains[0].status).toBe('active');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 1,
        PageSize: 20,
        Status: 'Registered'
      });
    });

    test('should filter by expired status', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['expired1.com'],
                Status: ['Expired'],
                Expiration: ['2020-01-01 00:00:00'],
                AutoRenew: ['0']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({ status: 'expired' });
      expect(result.domains[0].status).toBe('expired');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 1,
        PageSize: 20,
        Status: 'Expired'
      });
    });

    test('should filter by pending status', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['pending1.com'],
                Status: ['Pending'],
                Expiration: ['2025-01-01 00:00:00'],
                AutoRenew: ['1']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({ status: 'pending' });
      expect(result.domains[0].status).toBe('pending');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 1,
        PageSize: 20,
        Status: 'Pending'
      });
    });
  });

  describe('expiring domains filtering', () => {
    test('should filter domains expiring in specified days', async () => {
      const expiringDate = new Date();
      expiringDate.setDate(expiringDate.getDate() + 30);
      const formattedDate = expiringDate.toISOString().slice(0, 19).replace('T', ' ');

      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['expiring1.com'],
                Status: ['Registered'],
                Expiration: [formattedDate],
                AutoRenew: ['0']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({ expiring_days: 30 });
      expect(result.domains).toHaveLength(1);
      expect(result.domains[0].domain).toBe('expiring1.com');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 1,
        PageSize: 20,
        ExpiringDays: 30
      });
    });
  });

  describe('combined filtering', () => {
    test('should handle multiple filters together', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['filtered1.com'],
                Status: ['Registered'],
                Expiration: ['2025-02-01 00:00:00'],
                AutoRenew: ['1']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({
        page: 2,
        per_page: 5,
        status: 'active',
        expiring_days: 60
      });

      expect(result.page).toBe(2);
      expect(result.domains).toHaveLength(1);
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomains', {
        Page: 2,
        PageSize: 5,
        Status: 'Registered',
        ExpiringDays: 60
      });
    });
  });

  describe('error handling', () => {
    test('should handle API errors gracefully', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Domain listing failed']
          }
        }
      });

      await expect(listDomainsTool.execute({})).rejects.toThrow('Enom API error: Domain listing failed');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Network timeout'));

      await expect(listDomainsTool.execute({})).rejects.toThrow('Network timeout');
    });

    test('should handle invalid API response format', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'invalid-response': {}
      });

      await expect(listDomainsTool.execute({})).rejects.toThrow('Invalid response format from Enom API');
    });

    test('should handle malformed domain data', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                // Missing required fields
                Domain: ['incomplete.com']
              }
            ],
            Count: ['1']
          }]
        }
      });

      const result = await listDomainsTool.execute({});
      // Should handle gracefully with defaults
      expect(result.domains).toHaveLength(1);
      expect(result.domains[0].domain).toBe('incomplete.com');
      expect(result.domains[0].status).toBe('unknown');
      expect(result.domains[0].auto_renew).toBe(false);
      // Should have a far-future date for unknown expiration
      expect(new Date(result.domains[0].expiration_date).getFullYear()).toBeGreaterThan(2100);
    });
  });

  describe('response format validation', () => {
    test('should match exact response specification', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDomains: [{
            Domain: [
              {
                Domain: ['spec.com'],
                Status: ['Registered'],
                Expiration: ['2025-12-31 23:59:59'],
                AutoRenew: ['1']
              }
            ],
            Count: ['10']
          }]
        }
      });

      const result = await listDomainsTool.execute({ per_page: 5 });

      // Validate exact response format
      expect(result).toEqual({
        domains: [
          {
            domain: 'spec.com',
            status: 'active',
            expiration_date: '2025-12-31T23:59:59.000Z',
            auto_renew: true
          }
        ],
        total: 10,
        page: 1,
        per_page: 5,
        pages: 2
      });
    });
  });
});