// ABOUTME: Test suite for domain registration tool with comprehensive validation
// ABOUTME: Tests contact validation, registration parameters, and error handling

import { RegisterDomainTool } from '../../src/tools/registerDomain';
import { EnomClient } from '../../src/api/client';
import { Config } from '../../src/config';

describe('RegisterDomainTool', () => {
  let registerDomainTool: RegisterDomainTool;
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
    registerDomainTool = new RegisterDomainTool(mockEnomClient);
  });

  describe('getDefinition', () => {
    test('should return correct tool definition', () => {
      const definition = registerDomainTool.getDefinition();
      expect(definition.name).toBe('register_domain');
      expect(definition.description).toContain('Register a new domain');
      expect(definition.inputSchema.required).toContain('domain');
      expect(definition.inputSchema.required).toContain('registrant');
      expect(definition.inputSchema.properties.domain).toBeDefined();
      expect(definition.inputSchema.properties.registrant).toBeDefined();
      expect(definition.inputSchema.properties.years).toBeDefined();
      expect(definition.inputSchema.properties.nameservers).toBeDefined();
      expect(definition.inputSchema.properties.privacy).toBeDefined();
      expect(definition.inputSchema.properties.auto_renew).toBeDefined();
    });
  });

  describe('parameter validation', () => {
    test('should reject missing parameters', async () => {
      await expect(registerDomainTool.execute({})).rejects.toThrow('Domain name is required');
    });

    test('should reject missing domain', async () => {
      const params = {
        registrant: {
          first_name: 'John',
          last_name: 'Doe',
          email: 'john@example.com',
          address: '123 Main St',
          city: 'Anytown',
          state: 'CA',
          postal_code: '12345',
          country: 'US',
          phone: '+1.5551234567'
        }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain format', async () => {
      const params = {
        domain: 'invalid_domain',
        registrant: {
          first_name: 'John',
          last_name: 'Doe',
          email: 'john@example.com',
          address: '123 Main St',
          city: 'Anytown',
          state: 'CA',
          postal_code: '12345',
          country: 'US',
          phone: '+1.5551234567'
        }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject unsupported TLD', async () => {
      const params = {
        domain: 'test.unsupported',
        registrant: {
          first_name: 'John',
          last_name: 'Doe',
          email: 'john@example.com',
          address: '123 Main St',
          city: 'Anytown',
          state: 'CA',
          postal_code: '12345',
          country: 'US',
          phone: '+1.5551234567'
        }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject missing registrant information', async () => {
      const params = {
        domain: 'test.com'
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Registrant information is required');
    });
  });

  describe('contact information validation', () => {
    const baseRegistrant = {
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com',
      address: '123 Main St',
      city: 'Anytown',
      state: 'CA',
      postal_code: '12345',
      country: 'US',
      phone: '+1.5551234567'
    };

    test('should reject missing first name', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, first_name: undefined }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('First name is required');
    });

    test('should reject missing last name', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, last_name: undefined }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Last name is required');
    });

    test('should reject invalid email format', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, email: 'invalid-email' }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid email format');
    });

    test('should reject missing address', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, address: undefined }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Address is required');
    });

    test('should reject missing city', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, city: undefined }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('City is required');
    });

    test('should reject missing postal code', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, postal_code: undefined }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Postal code is required');
    });

    test('should reject invalid country code', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, country: 'INVALID' }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid country code');
    });

    test('should reject invalid phone number format', async () => {
      const params = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, phone: '123-invalid' }
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid phone number format');
    });
  });

  describe('registration period validation', () => {
    const validRegistrant = {
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com',
      address: '123 Main St',
      city: 'Anytown',
      state: 'CA',
      postal_code: '12345',
      country: 'US',
      phone: '+1.5551234567'
    };

    test('should reject registration period less than 1 year', async () => {
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        years: 0
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Registration period must be between 1 and 10 years');
    });

    test('should reject registration period more than 10 years', async () => {
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        years: 11
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Registration period must be between 1 and 10 years');
    });

    test('should accept valid registration periods', async () => {
      // Mock domain availability check first
      mockEnomClient.makeRequest.mockImplementation((command) => {
        if (command === 'Check') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              CommandResponse: [{
                DomainCount: ['1'],
                Domain: [{
                  Domain: ['test.com'],
                  RRPCode: ['210'] // Available
                }]
              }]
            }
          });
        } else if (command === 'Purchase') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              RegisterDomain: [{
                domain: ['test.com'],
                orderid: ['12345'],
                success: ['true']
              }]
            }
          });
        }
        return Promise.resolve({});
      });

      for (let years = 1; years <= 10; years++) {
        const params = {
          domain: 'test.com',
          registrant: validRegistrant,
          years
        };
        const result = await registerDomainTool.execute(params);
        expect(result.success).toBe(true);
        expect(result.domain).toBe('test.com');
      }
    });
  });

  describe('nameserver validation', () => {
    const validRegistrant = {
      first_name: 'John',
      last_name: 'Doe',
      email: 'john@example.com',
      address: '123 Main St',
      city: 'Anytown',
      state: 'CA',
      postal_code: '12345',
      country: 'US',
      phone: '+1.5551234567'
    };

    test('should reject invalid nameserver format', async () => {
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: ['invalid-nameserver']
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('At least 2 nameservers are required');
    });

    test('should require at least 2 nameservers', async () => {
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: ['ns1.example.com']
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('At least 2 nameservers are required');
    });

    test('should reject more than 12 nameservers', async () => {
      const nameservers = Array.from({ length: 13 }, (_, i) => `ns${i + 1}.example.com`);
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow('Maximum 12 nameservers allowed');
    });

    test('should accept valid nameservers', async () => {
      mockEnomClient.makeRequest.mockImplementation((command) => {
        if (command === 'Check') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              CommandResponse: [{
                DomainCount: ['1'],
                Domain: [{
                  Domain: ['test.com'],
                  RRPCode: ['210'] // Available
                }]
              }]
            }
          });
        } else if (command === 'Purchase') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              RegisterDomain: [{
                domain: ['test.com'],
                orderid: ['12345'],
                success: ['true']
              }]
            }
          });
        }
        return Promise.resolve({});
      });

      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: ['ns1.example.com', 'ns2.example.com']
      };
      const result = await registerDomainTool.execute(params);
      expect(result.success).toBe(true);
      expect(result.nameservers).toEqual(['ns1.example.com', 'ns2.example.com']);
    });
  });

  describe('successful domain registration', () => {
    const validParams = {
      domain: 'test.com',
      registrant: {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com',
        address: '123 Main St',
        city: 'Anytown',
        state: 'CA',
        postal_code: '12345',
        country: 'US',
        phone: '+1.5551234567'
      },
      years: 2,
      nameservers: ['ns1.example.com', 'ns2.example.com'],
      privacy: true,
      auto_renew: false
    };

    beforeEach(() => {
      // Mock successful domain check (available)
      mockEnomClient.makeRequest.mockImplementation((command) => {
        if (command === 'Check') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              CommandResponse: [{
                DomainCount: ['1'],
                Domain: [{
                  Domain: ['test.com'],
                  RRPCode: ['210']
                }]
              }]
            }
          });
        } else if (command === 'Purchase') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              RegisterDomain: [{
                domain: ['test.com'],
                orderid: ['12345'],
                success: ['true'],
                expiration: ['2026-01-01 00:00:00']
              }]
            }
          });
        }
        return Promise.resolve({});
      });
    });

    test('should register domain with valid parameters', async () => {
      const result = await registerDomainTool.execute(validParams);

      expect(result).toEqual({
        success: true,
        domain: 'test.com',
        order_id: '12345',
        expiration_date: '2026-01-01T00:00:00.000Z',
        nameservers: ['ns1.example.com', 'ns2.example.com'],
        message: 'Domain registered successfully'
      });

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('Check', {
        Domain: 'test.com'
      });
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('Purchase', expect.objectContaining({
        Domain: 'test.com',
        NumYears: 2
      }));
    });

    test('should handle domain already taken', async () => {
      mockEnomClient.makeRequest.mockImplementation((command) => {
        if (command === 'Check') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              CommandResponse: [{
                DomainCount: ['1'],
                Domain: [{
                  Domain: ['test.com'],
                  RRPCode: ['211'] // Domain taken
                }]
              }]
            }
          });
        }
        return Promise.resolve({});
      });

      await expect(registerDomainTool.execute(validParams)).rejects.toThrow('Domain test.com is not available');
    });

    test('should use default values for optional parameters', async () => {
      const minimalParams = {
        domain: 'test.com',
        registrant: validParams.registrant
      };

      const result = await registerDomainTool.execute(minimalParams);

      expect(result.success).toBe(true);
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('Purchase', expect.objectContaining({
        NumYears: 1, // Default
        IDProtect: 'N', // Default privacy off
        Renew: 'N' // Default auto-renew off
      }));
    });
  });

  describe('API error handling', () => {
    const validParams = {
      domain: 'test.com',
      registrant: {
        first_name: 'John',
        last_name: 'Doe',
        email: 'john@example.com',
        address: '123 Main St',
        city: 'Anytown',
        state: 'CA',
        postal_code: '12345',
        country: 'US',
        phone: '+1.5551234567'
      }
    };

    test('should handle API errors during registration', async () => {
      mockEnomClient.makeRequest.mockImplementation((command) => {
        if (command === 'Check') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['0'],
              ResponseCount: ['1'],
              CommandResponse: [{
                DomainCount: ['1'],
                Domain: [{
                  Domain: ['test.com'],
                  RRPCode: ['210']
                }]
              }]
            }
          });
        } else if (command === 'Purchase') {
          return Promise.resolve({
            'interface-response': {
              ErrCount: ['1'],
              errors: {
                Err1: ['Registration failed: Insufficient funds']
              }
            }
          });
        }
        return Promise.resolve({});
      });

      await expect(registerDomainTool.execute(validParams)).rejects.toThrow('Enom API error: Registration failed: Insufficient funds');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(new Error('Network error'));

      await expect(registerDomainTool.execute(validParams)).rejects.toThrow('Network error');
    });
  });
});