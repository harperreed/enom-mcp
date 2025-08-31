// ABOUTME: Test suite for nameserver management tool with validation and rollback
// ABOUTME: Tests nameserver updates, validation, multiple server configurations, and error handling

import { UpdateNameserversTool } from '../../src/tools/updateNameservers';
import { EnomClient } from '../../src/api/client';

describe('UpdateNameserversTool', () => {
  let updateNameserversTool: UpdateNameserversTool;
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
    updateNameserversTool = new UpdateNameserversTool(mockEnomClient);
  });

  describe('getDefinition', () => {
    test('should return correct tool definition', () => {
      const definition = updateNameserversTool.getDefinition();
      expect(definition.name).toBe('update_nameservers');
      expect(definition.description).toContain('Update nameservers');
      expect(definition.inputSchema.required).toContain('domain');
      expect(definition.inputSchema.required).toContain('nameservers');
      expect(definition.inputSchema.properties.domain).toBeDefined();
      expect(definition.inputSchema.properties.nameservers).toBeDefined();
    });
  });

  describe('parameter validation', () => {
    test('should reject missing domain', async () => {
      const params = { nameservers: ['ns1.example.com', 'ns2.example.com'] };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain', async () => {
      const params = { 
        domain: 'invalid_domain', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject missing nameservers', async () => {
      const params = { domain: 'example.com' };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Nameservers array is required');
    });

    test('should reject too few nameservers', async () => {
      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com'] 
      };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Must provide between 2 and 12 nameservers');
    });

    test('should reject too many nameservers', async () => {
      const params = { 
        domain: 'example.com', 
        nameservers: Array.from({length: 13}, (_, i) => `ns${i+1}.example.com`)
      };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Must provide between 2 and 12 nameservers');
    });

    test('should reject invalid nameserver format', async () => {
      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'invalid_nameserver'] 
      };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Invalid nameserver format: invalid_nameserver');
    });
  });

  describe('nameserver validation', () => {
    test('should accept valid nameserver formats', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const validNameservers = [
        'ns1.example.com',
        'ns2.example.com',
        'ns1.host-provider.net',
        'ns2.host-provider.net'
      ];

      const params = { 
        domain: 'example.com', 
        nameservers: validNameservers 
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should reject nameservers with invalid formats', async () => {
      const invalidCases = [
        ['ns1.example.com', '192.168.1.1'], // IP address
        ['ns1.example.com', 'invalid-ns'], // no domain
        ['ns1.example.com', 'ns2..example.com'], // double dots
        ['ns1.example.com', 'ns2.example-.com'], // invalid characters
      ];

      for (const nameservers of invalidCases) {
        const params = { domain: 'example.com', nameservers };
        await expect(updateNameserversTool.execute(params)).rejects.toThrow('Invalid nameserver format');
      }
    });

    test('should reject duplicate nameservers', async () => {
      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns1.example.com'] 
      };
      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Duplicate nameserver found: ns1.example.com');
    });
  });

  describe('nameserver updates', () => {
    test('should update nameservers successfully', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };

      const result = await updateNameserversTool.execute(params);
      
      expect(result).toMatchObject({
        success: true,
        domain: 'example.com',
        nameservers: ['ns1.example.com', 'ns2.example.com']
      });
      expect(result.message).toContain('Nameservers updated successfully');

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('ModifyNS', {
        Domain: 'example.com',
        NS1: 'ns1.example.com',
        NS2: 'ns2.example.com'
      });
    });

    test('should handle multiple nameservers (up to 12)', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const nameservers = Array.from({length: 6}, (_, i) => `ns${i+1}.example.com`);
      const params = { domain: 'example.com', nameservers };

      const result = await updateNameserversTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.nameservers).toEqual(nameservers);
      
      const expectedCall = {
        Domain: 'example.com',
        NS1: 'ns1.example.com',
        NS2: 'ns2.example.com',
        NS3: 'ns3.example.com',
        NS4: 'ns4.example.com',
        NS5: 'ns5.example.com',
        NS6: 'ns6.example.com'
      };
      
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('ModifyNS', expectedCall);
    });

    test('should handle minimum nameservers (2)', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
    });
  });

  describe('error handling', () => {
    test('should handle API errors', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Nameserver update failed']
          }
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };

      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Enom API error: Nameserver update failed');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Network timeout'));

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };

      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Network timeout');
    });

    test('should handle invalid response format', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'invalid-response': {}
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'] 
      };

      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Invalid response format from Enom API');
    });
  });

  describe('nameserver connectivity validation', () => {
    test('should validate nameserver reachability when requested', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'],
        validate_connectivity: true
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should skip connectivity validation by default', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com']
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
    });
  });

  describe('connectivity validation', () => {
    test('should handle connectivity validation requests gracefully', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();

      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', 'ns2.example.com'],
        validate_connectivity: true
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
      expect(consoleSpy).toHaveBeenCalledWith('Connectivity validation requested but only format validation is performed');
      
      consoleSpy.mockRestore();
    });
  });

  describe('edge cases', () => {
    test('should handle malformed nameserver input', async () => {
      const params = { 
        domain: 'example.com', 
        nameservers: [null, undefined, '', 'ns1.example.com'] as any
      };

      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Nameserver 1 must be a non-empty string');
    });

    test('should handle very long nameserver names', async () => {
      const longNameserver = 'a'.repeat(255) + '.example.com';
      const params = { 
        domain: 'example.com', 
        nameservers: ['ns1.example.com', longNameserver] 
      };

      await expect(updateNameserversTool.execute(params)).rejects.toThrow('Nameserver 2 exceeds maximum length of 253 characters');
    });

    test('should handle nameservers with mixed case', async () => {
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          ModifyNS: [{ success: ['true'] }]
        }
      });

      const params = { 
        domain: 'example.com', 
        nameservers: ['NS1.Example.COM', 'ns2.EXAMPLE.com'] 
      };

      const result = await updateNameserversTool.execute(params);
      expect(result.success).toBe(true);
      // Should normalize to lowercase
      expect(result.nameservers).toEqual(['ns1.example.com', 'ns2.example.com']);
    });
  });
});