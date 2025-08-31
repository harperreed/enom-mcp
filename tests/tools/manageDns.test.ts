// ABOUTME: Test suite for DNS record management tool with CRUD operations
// ABOUTME: Tests DNS record creation, retrieval, updates, deletion, and validation

import { ManageDnsTool } from '../../src/tools/manageDns';
import { EnomClient } from '../../src/api/client';

describe('ManageDnsTool', () => {
  let manageDnsTool: ManageDnsTool;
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
    manageDnsTool = new ManageDnsTool(mockEnomClient);
  });

  describe('getDefinition', () => {
    test('should return correct tool definition', () => {
      const definition = manageDnsTool.getDefinition();
      expect(definition.name).toBe('manage_dns');
      expect(definition.description).toContain('Manage DNS records');
      expect(definition.inputSchema.required).toContain('domain');
      expect(definition.inputSchema.required).toContain('action');
      expect(definition.inputSchema.properties.domain).toBeDefined();
      expect(definition.inputSchema.properties.action).toBeDefined();
      expect(definition.inputSchema.properties.record).toBeDefined();
    });
  });

  describe('parameter validation', () => {
    test('should reject missing parameters', async () => {
      await expect(manageDnsTool.execute({})).rejects.toThrow('Domain name is required');
    });

    test('should reject missing domain', async () => {
      const params = { action: 'create' };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain', async () => {
      const params = { domain: 'invalid_domain', action: 'create' };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject missing action', async () => {
      const params = { domain: 'example.com' };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Action is required');
    });

    test('should reject invalid action', async () => {
      const params = { domain: 'example.com', action: 'invalid' };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid action');
    });

    test('should reject missing record for create action', async () => {
      const params = { domain: 'example.com', action: 'create' };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Record information is required for create action');
    });
  });

  describe('DNS record validation', () => {
    test('should reject invalid record type', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'INVALID', value: '1.2.3.4' }
      };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid DNS record type');
    });

    test('should reject invalid A record value', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: 'invalid-ip' }
      };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid IPv4 address for A record');
    });

    test('should reject invalid AAAA record value', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'AAAA', value: 'invalid-ipv6' }
      };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid IPv6 address for AAAA record');
    });

    test('should reject invalid MX record without priority', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'MX', value: 'mail.example.com' }
      };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('MX record requires priority');
    });

    test('should reject invalid TTL', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '1.2.3.4', ttl: -1 }
      };
      await expect(manageDnsTool.execute(params)).rejects.toThrow('TTL must be between 300 and 86400 seconds');
    });
  });

  describe('create DNS records', () => {
    test('should create A record successfully', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '1.2.3.4', ttl: 3600 }
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result).toMatchObject({
        success: true,
        action: 'create',
        record: {
          name: '@',
          type: 'A',
          value: '1.2.3.4',
          ttl: 3600
        },
        message: 'DNS record created successfully'
      });

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('SetDNS', {
        Domain: 'example.com',
        Action: 'ADD',
        Name: '@',
        Type: 'A',
        Address: '1.2.3.4',
        TTL: 3600
      });
    });

    test('should create MX record with priority', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'MX', value: 'mail.example.com', priority: 10, ttl: 3600 }
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.record.priority).toBe(10);

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('SetDNS', {
        Domain: 'example.com',
        Action: 'ADD',
        Name: '@',
        Type: 'MX',
        Address: 'mail.example.com',
        Priority: 10,
        TTL: 3600
      });
    });

    test('should create CNAME record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: 'www', type: 'CNAME', value: 'example.com' }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
      expect(result.record.ttl).toBe(3600); // Should use default TTL
    });

    test('should create TXT record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'TXT', value: 'v=spf1 include:_spf.google.com ~all' }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
    });
  });

  describe('read DNS records', () => {
    test('should retrieve all DNS records', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDNS: [{
            records: [
              { name: ['@'], type: ['A'], address: ['1.2.3.4'], ttl: ['3600'] },
              { name: ['www'], type: ['CNAME'], address: ['example.com'], ttl: ['3600'] },
              { name: ['@'], type: ['MX'], address: ['mail.example.com'], priority: ['10'], ttl: ['3600'] }
            ]
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'read'
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.action).toBe('read');
      expect(result.record).toBeDefined();
      expect(Array.isArray(result.record)).toBe(true);
      expect(result.record).toHaveLength(3);
    });

    test('should retrieve specific DNS record type', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          GetDNS: [{
            records: [
              { name: ['@'], type: ['A'], address: ['1.2.3.4'], ttl: ['3600'] }
            ]
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'read',
        record: { type: 'A' }
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.record).toHaveLength(1);
      expect(result.record[0].type).toBe('A');
    });
  });

  describe('update DNS records', () => {
    test('should update existing DNS record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'update',
        record: { name: '@', type: 'A', value: '5.6.7.8', old_value: '1.2.3.4' }
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.action).toBe('update');
      expect(result.record.value).toBe('5.6.7.8');

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('SetDNS', {
        Domain: 'example.com',
        Action: 'MODIFY',
        Name: '@',
        Type: 'A',
        Address: '5.6.7.8',
        OldAddress: '1.2.3.4',
        TTL: 3600
      });
    });
  });

  describe('delete DNS records', () => {
    test('should delete DNS record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'delete',
        record: { name: 'www', type: 'CNAME', value: 'example.com' }
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.action).toBe('delete');
      expect(result.message).toBe('DNS record deleted successfully');

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('SetDNS', {
        Domain: 'example.com',
        Action: 'DELETE',
        Name: 'www',
        Type: 'CNAME',
        Address: 'example.com'
      });
    });
  });

  describe('batch operations', () => {
    test('should handle batch create operations', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          SetDNS: [{
            success: ['true']
          }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'batch',
        records: [
          { action: 'create', name: '@', type: 'A', value: '1.2.3.4' },
          { action: 'create', name: 'www', type: 'CNAME', value: 'example.com' },
          { action: 'create', name: '@', type: 'MX', value: 'mail.example.com', priority: 10 }
        ]
      };

      const result = await manageDnsTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.action).toBe('batch');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledTimes(3);
    });
  });

  describe('error handling', () => {
    test('should handle API errors', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['DNS record creation failed']
          }
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '1.2.3.4' }
      };

      await expect(manageDnsTool.execute(params)).rejects.toThrow('Enom API error: DNS record creation failed');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Network timeout'));

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '1.2.3.4' }
      };

      await expect(manageDnsTool.execute(params)).rejects.toThrow('Network timeout');
    });
  });

  describe('DNS record type validation', () => {
    test('should accept valid IPv4 for A record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          SetDNS: [{ success: ['true'] }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '192.168.1.1' }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should accept valid IPv6 for AAAA record', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          SetDNS: [{ success: ['true'] }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'AAAA', value: '2001:0db8:85a3:0000:0000:8a2e:0370:7334' }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should validate NS record value', async () => {
      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'NS', value: 'invalid_ns' }
      };

      await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid domain name for NS record');
    });

    test('should validate PTR record value', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          SetDNS: [{ success: ['true'] }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '1', type: 'PTR', value: 'host.example.com' }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
    });
  });

  describe('edge cases and error scenarios', () => {
    test('should handle malformed API responses', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': null
      });

      const params = {
        domain: 'example.com',
        action: 'read'
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
      expect(Array.isArray(result.record)).toBe(true);
      expect((result.record as any[]).length).toBe(0);
    });

    test('should handle multiple API errors', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['2'],
          errors: {
            Err1: ['First error message'],
            Err2: ['Second error message']
          }
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '@', type: 'A', value: '1.2.3.4' }
      };

      await expect(manageDnsTool.execute(params)).rejects.toThrow('Enom API error: First error message; Second error message');
    });

    test('should validate IPv6 addresses correctly', async () => {
      const validIPv6Cases = [
        '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
        '2001:db8:85a3::8a2e:370:7334',
        '::1',
        '::',
        '2001:db8::1'
      ];

      for (const ipv6 of validIPv6Cases) {
        mockEnomClient.makeRequest.mockResolvedValue({
          'interface-response': {
            ErrCount: ['0'],
            SetDNS: [{ success: ['true'] }]
          }
        });

        const params = {
          domain: 'example.com',
          action: 'create',
          record: { name: '@', type: 'AAAA', value: ipv6 }
        };

        const result = await manageDnsTool.execute(params);
        expect(result.success).toBe(true);
      }
    });

    test('should reject invalid IPv6 addresses', async () => {
      const invalidIPv6Cases = [
        '2001:0db8:85a3::8a2e::7334', // double ::
        '2001:db8:85a3:0000:0000:8a2e:0370:7334:extra', // too many groups
        'invalid-ipv6',
        '2001:gggg:85a3::1' // invalid hex
      ];

      for (const ipv6 of invalidIPv6Cases) {
        const params = {
          domain: 'example.com',
          action: 'create',
          record: { name: '@', type: 'AAAA', value: ipv6 }
        };

        await expect(manageDnsTool.execute(params)).rejects.toThrow('Invalid IPv6 address for AAAA record');
      }
    });

    test('should validate SRV record format correctly', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          SetDNS: [{ success: ['true'] }]
        }
      });

      const params = {
        domain: 'example.com',
        action: 'create',
        record: { name: '_sip._tcp', type: 'SRV', value: '10 5060 sip.example.com', priority: 10 }
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should reject invalid SRV record format', async () => {
      const invalidSRVCases = [
        'invalid-srv-format', // wrong format
        'invalid-weight 5060 sip.example.com', // invalid weight
        '10 invalid-port sip.example.com', // invalid port
        '10 5060 invalid_domain' // invalid domain
      ];

      for (const srvValue of invalidSRVCases) {
        const params = {
          domain: 'example.com',
          action: 'create',
          record: { name: '_sip._tcp', type: 'SRV', value: srvValue, priority: 10 }
        };

        await expect(manageDnsTool.execute(params)).rejects.toThrow();
      }
    });

    test('should handle empty or null response gracefully', async () => {
      mockEnomClient.makeRequest.mockResolvedValue(null);

      const params = {
        domain: 'example.com',
        action: 'read'
      };

      const result = await manageDnsTool.execute(params);
      expect(result.success).toBe(true);
      expect(Array.isArray(result.record)).toBe(true);
      expect((result.record as any[]).length).toBe(0);
    });
  });
});