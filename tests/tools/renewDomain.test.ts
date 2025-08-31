// ABOUTME: Test suite for domain renewal tool with lifecycle management and validation
// ABOUTME: Tests renewal periods, pricing, expiration handling, and auto-renewal management

import { RenewDomainTool } from '../../src/tools/renewDomain';
import { EnomClient } from '../../src/api/client';

describe('RenewDomainTool', () => {
  let renewDomainTool: RenewDomainTool;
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
    renewDomainTool = new RenewDomainTool(mockEnomClient);
  });

  describe('getDefinition', () => {
    test('should return correct tool definition', () => {
      const definition = renewDomainTool.getDefinition();
      expect(definition.name).toBe('renew_domain');
      expect(definition.description).toContain('Renew a domain registration');
      expect(definition.inputSchema.required).toContain('domain');
      expect(definition.inputSchema.required).toContain('years');
      expect(definition.inputSchema.properties.domain).toBeDefined();
      expect(definition.inputSchema.properties.years).toBeDefined();
      expect(definition.inputSchema.properties.auto_renew).toBeDefined();
      expect(definition.inputSchema.properties.confirm_pricing).toBeDefined();
    });
  });

  describe('parameter validation', () => {
    test('should reject missing domain', async () => {
      const params = { years: 1 };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain', async () => {
      const params = { 
        domain: 'invalid_domain', 
        years: 1 
      };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject missing years', async () => {
      const params = { domain: 'example.com' };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal years is required');
    });

    test('should reject invalid years (too few)', async () => {
      const params = { 
        domain: 'example.com', 
        years: 0 
      };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal years must be between 1 and 10');
    });

    test('should reject invalid years (too many)', async () => {
      const params = { 
        domain: 'example.com', 
        years: 11 
      };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal years must be between 1 and 10');
    });

    test('should reject non-integer years', async () => {
      const params = { 
        domain: 'example.com', 
        years: 1.5 
      };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal years must be a whole number');
    });
  });

  describe('domain renewal validation', () => {
    test('should reject unsupported TLD', async () => {
      const params = { 
        domain: 'example.xyz', 
        years: 1 
      };
      await expect(renewDomainTool.execute(params)).rejects.toThrow('Unsupported TLD: xyz');
    });

    test('should normalize domain name to lowercase', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12345'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12345']
        }
      });

      const params = { 
        domain: 'EXAMPLE.COM', 
        years: 1,
        confirm_pricing: true 
      };

      const result = await renewDomainTool.execute(params);
      expect(result.domain).toBe('example.com');
    });
  });

  describe('successful domain renewals', () => {
    test('should renew active domain successfully', async () => {
      // Mock pricing check
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12345'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      // Mock actual renewal
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12345'],
          DomainResult: [{
            Domain: ['example.com'],
            ExpDate: ['2025-01-15']
          }]
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result).toMatchObject({
        success: true,
        domain: 'example.com',
        new_expiration_date: '2025-01-15',
        order_id: '12345'
      });
      expect(result.message).toContain('Domain renewed successfully');

      expect(mockEnomClient.makeRequest).toHaveBeenNthCalledWith(1, 'PE_GetDomainPricing', {
        Domain: 'example.com',
        ProductType: 'renewal',
        Years: 1
      });

      expect(mockEnomClient.makeRequest).toHaveBeenNthCalledWith(2, 'ExtendDomain', {
        Domain: 'example.com',
        Years: 1
      });
    });

    test('should handle multi-year renewal', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['47.85'],
            OrderID: ['12346'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12346'],
          DomainResult: [{
            Domain: ['example.com'],
            ExpDate: ['2027-01-15']
          }]
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 3,
        confirm_pricing: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.new_expiration_date).toBe('2027-01-15');
      expect(result.order_id).toBe('12346');
    });

    test('should provide pricing estimate without confirmation', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['31.90'],
            OrderID: ['12347'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 2 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal will cost $31.90 for 2 years. Set confirm_pricing: true to proceed');
    });
  });

  describe('expired domain renewals', () => {
    test('should renew expired domain within grace period', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['25.95'],
            OrderID: ['12348'],
            OrderDate: ['2024-01-15'],
            GracePeriodFee: ['10.00']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12348'],
          DomainResult: [{
            Domain: ['expired.com'],
            ExpDate: ['2025-01-15']
          }]
        }
      });

      const params = { 
        domain: 'expired.com', 
        years: 1,
        confirm_pricing: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.message).toContain('Expired domain renewed successfully');
    });

    test('should handle grace period fees', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['35.95'],
            OrderID: ['12349'],
            OrderDate: ['2024-01-15'],
            GracePeriodFee: ['20.00']
          }]
        }
      });

      const params = { 
        domain: 'grace-period.com', 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('includes grace period fee of $20.00');
    });
  });

  describe('auto-renewal management', () => {
    test('should enable auto-renewal when requested', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12350'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12350'],
          DomainResult: [{
            Domain: ['example.com'],
            ExpDate: ['2025-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['SetRenewalMode']
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true,
        auto_renew: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.message).toContain('Auto-renewal enabled');

      expect(mockEnomClient.makeRequest).toHaveBeenNthCalledWith(3, 'SetRenewalMode', {
        Domain: 'example.com',
        RenewalMode: 'auto'
      });
    });

    test('should disable auto-renewal when explicitly set to false', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12351'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12351'],
          DomainResult: [{
            Domain: ['example.com'],
            ExpDate: ['2025-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['SetRenewalMode']
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true,
        auto_renew: false 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.message).toContain('Auto-renewal disabled');

      expect(mockEnomClient.makeRequest).toHaveBeenNthCalledWith(3, 'SetRenewalMode', {
        Domain: 'example.com',
        RenewalMode: 'manual'
      });
    });
  });

  describe('renewal conflicts', () => {
    test('should handle already renewed domain error', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Domain has already been renewed for the maximum period']
          }
        }
      });

      const params = { 
        domain: 'maxed-out.com', 
        years: 1,
        confirm_pricing: true 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Enom API error: Domain has already been renewed for the maximum period');
    });

    test('should handle domain not found error', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Domain not found in your account']
          }
        }
      });

      const params = { 
        domain: 'not-found.com', 
        years: 1,
        confirm_pricing: true 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Enom API error: Domain not found in your account');
    });

    test('should handle domain in redemption period', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Domain is in redemption period - contact support']
          }
        }
      });

      const params = { 
        domain: 'redemption.com', 
        years: 1,
        confirm_pricing: true 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Enom API error: Domain is in redemption period - contact support');
    });
  });

  describe('pricing and billing', () => {
    test('should handle pricing calculation errors', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Unable to calculate renewal pricing']
          }
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Enom API error: Unable to calculate renewal pricing');
    });

    test('should handle insufficient funds error', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12352'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Insufficient funds for renewal']
          }
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Enom API error: Insufficient funds for renewal');
    });

    test('should format pricing information correctly', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['79.75'],
            OrderID: ['12353'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 5 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Renewal will cost $79.75 for 5 years. Set confirm_pricing: true to proceed');
    });
  });

  describe('error handling', () => {
    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Network timeout'));

      const params = { 
        domain: 'example.com', 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Network timeout');
    });

    test('should handle invalid response format', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'invalid-response': {}
      });

      const params = { 
        domain: 'example.com', 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Invalid response format from Enom API');
    });

    test('should handle missing order data in pricing response', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1']
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('No pricing data returned from API');
    });

    test('should handle missing renewal result data', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12354'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12354']
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.new_expiration_date).toBe('Updated - check domain info');
    });
  });

  describe('edge cases', () => {
    test('should handle malformed domain input', async () => {
      const params = { 
        domain: null, 
        years: 1 
      };

      await expect(renewDomainTool.execute(params as any)).rejects.toThrow('Domain name is required');
    });

    test('should handle malformed years input', async () => {
      const params = { 
        domain: 'example.com', 
        years: 'invalid' 
      };

      await expect(renewDomainTool.execute(params as any)).rejects.toThrow('Renewal years must be a number');
    });

    test('should handle very long domain names', async () => {
      const longDomain = 'a'.repeat(250) + '.com';
      const params = { 
        domain: longDomain, 
        years: 1 
      };

      await expect(renewDomainTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should handle auto-renewal setting errors gracefully', async () => {
      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          OrderDetail: [{
            SubTotal: ['15.95'],
            OrderID: ['12355'],
            OrderDate: ['2024-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['ExtendDomain'],
          OrderID: ['12355'],
          DomainResult: [{
            Domain: ['example.com'],
            ExpDate: ['2025-01-15']
          }]
        }
      });

      mockEnomClient.makeRequest.mockResolvedValueOnce({
        'interface-response': {
          ErrCount: ['1'],
          errors: {
            Err1: ['Failed to update auto-renewal setting']
          }
        }
      });

      const params = { 
        domain: 'example.com', 
        years: 1,
        confirm_pricing: true,
        auto_renew: true 
      };

      const result = await renewDomainTool.execute(params);
      
      expect(result.success).toBe(true);
      expect(result.message).toContain('but auto-renewal update failed');
    });
  });
});