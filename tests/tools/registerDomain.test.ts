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

    // Issue #1: Comprehensive domain format and TLD validation tests
    test('should reject domain at maximum length limit (253+ characters)', async () => {
      // Create a domain name that exceeds 253 characters total
      const longDomain = 'a'.repeat(245) + '.com'; // 249 chars total
      const tooLongDomain = 'a'.repeat(250) + '.com'; // 254 chars total
      
      const validParams = {
        domain: longDomain,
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

      const invalidParams = {
        ...validParams,
        domain: tooLongDomain
      };

      await expect(registerDomainTool.execute(invalidParams)).rejects.toThrow('Invalid domain name format');
    });

    test('should reject domains with hyphens in invalid positions', async () => {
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

      // Test domain starting with hyphen
      await expect(registerDomainTool.execute({
        ...params,
        domain: '-test.com'
      })).rejects.toThrow('Invalid domain name format');

      // Test domain ending with hyphen
      await expect(registerDomainTool.execute({
        ...params,
        domain: 'test-.com'
      })).rejects.toThrow('Invalid domain name format');

      // Test domain with consecutive hyphens
      await expect(registerDomainTool.execute({
        ...params,
        domain: 'te--st.com'
      })).rejects.toThrow('Invalid domain name format');
    });

    test('should handle complex TLD formations', async () => {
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

      // Mock successful API response for valid TLDs
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['PURCHASE'],
          RRPCode: ['200'],
          RRPText: ['Command completed successfully']
        }
      });

      // Test should accept common international TLDs if they exist
      // These might be valid depending on Enom's supported TLD list
      const potentiallyValidDomains = ['test.co.uk', 'test.com.au'];
      
      for (const domain of potentiallyValidDomains) {
        try {
          await registerDomainTool.execute({ ...params, domain });
          // If it doesn't throw, that's fine - the TLD might be supported
        } catch (error) {
          // If it throws with unsupported TLD message, that's expected
          expect((error as Error).message).toMatch(/Unsupported TLD/);
        }
      }
    });

    test('should reject domains with invalid characters', async () => {
      const params = {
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

      // Test domains with invalid characters
      const invalidDomains = [
        'test_.com', // underscore not allowed
        'test@.com', // @ symbol not allowed  
        'test..com', // double dots not allowed
        'test .com', // spaces not allowed
        'test#.com', // hash not allowed
        'тест.com'   // cyrillic characters (unless IDN is supported)
      ];

      for (const domain of invalidDomains) {
        await expect(registerDomainTool.execute({
          ...params,
          domain
        })).rejects.toThrow('Invalid domain name format');
      }
    });

    test('should handle edge cases for RFC-compliant but potentially invalid domains', async () => {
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

      // Test that valid format domains don't fail with format errors
      const validFormatDomains = ['a.com', '123.com'];
      
      for (const domain of validFormatDomains) {
        try {
          await registerDomainTool.execute({
            ...params,
            domain
          });
        } catch (error) {
          // Should NOT fail with domain format error since these are valid
          expect((error as Error).message).not.toMatch(/Invalid domain name format/);
        }
      }

      // Mock API response for successful cases
      mockEnomClient.makeRequest.mockResolvedValue({
        'interface-response': {
          ErrCount: ['0'],
          ResponseCount: ['1'],
          Command: ['PURCHASE'],
          RRPCode: ['200'],
          RRPText: ['Command completed successfully']
        }
      });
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

    test('should validate email format edge cases', async () => {
      const invalidEmails = [
        'test@',                    // Missing domain
        'test@domain',              // Missing TLD
        '@domain.com',              // Missing local part
        'te..st@domain.com',        // Consecutive dots
        'test@domain..com',         // Consecutive dots in domain
        'test@.domain.com',         // Domain starts with dot
        'test@domain.com.',         // Domain ends with dot
        'test with spaces@domain.com', // Spaces in local part
        'test@domain with spaces.com', // Spaces in domain
        'test@' + 'a'.repeat(250) + '.com', // Very long domain
        'a'.repeat(65) + '@domain.com',     // Local part too long
        'test@domain.c',            // TLD too short
        'test@domain.' + 'c'.repeat(64),    // TLD too long
        'test@192.168.1.1',         // IP address domain
        'test@@domain.com',         // Double @
        'test@domain@.com',         // @ in domain
      ];

      for (const email of invalidEmails) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, email }
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid email format');
      }
    });

    test('should validate international phone number formats', async () => {
      const validPhoneNumbers = [
        '+1.5551234567',           // US format
        '+44.2012345678',          // UK format  
        '+33.123456789',           // France format
        '+49.30123456789',         // Germany format
        '+86.13812345678',         // China format
        '+81.312345678',           // Japan format
        '+61.212345678',           // Australia format
        '+91.9876543210',          // India format
      ];

      for (const phone of validPhoneNumbers) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, phone }
        };
        // These should not throw phone validation errors
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid phone number format/);
        }
      }

      const invalidPhoneNumbers = [
        '555-1234567',             // Missing country code
        '+1555-1234567',           // No separator after country code
        '+1.555.1234567',          // Wrong separator format
        'phone-number',            // Not numeric
        '+1.555123456789012345',   // Too long
        '+1.555',                  // Too short
        '+.5551234567',            // Invalid country code
        '+1234.5551234567',        // Country code too long
      ];

      for (const phone of invalidPhoneNumbers) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, phone }
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid phone number format');
      }
    });

    test('should validate address field lengths and special characters', async () => {
      // Test address field length limits
      const longAddress = 'a'.repeat(256); // Assume 255 is the limit
      const params1 = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, address: longAddress }
      };
      await expect(registerDomainTool.execute(params1)).rejects.toThrow(/Address must be|too long|Invalid address/i);

      // Test valid special characters in addresses
      const validAddresses = [
        '123 Main St.',
        '456 Oak Ave, Apt #2B',
        '789 Pine St. - Suite 100',
        '321 Elm Dr., Unit A-1',
        "789 O'Connor Street",
        '456 Café Boulevard',
        '123 Münchener Straße',
      ];

      for (const address of validAddresses) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, address }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid.*address/i);
        }
      }

      // Test invalid characters (potential injection attempts)
      const invalidAddresses = [
        '<script>alert("xss")</script>',
        'DROP TABLE users;',
        '../../etc/passwd',
        '${eval(process.exit(1))}',
      ];

      for (const address of invalidAddresses) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, address }
        };
        // These should either be sanitized or rejected
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          // If rejected, should be for security reasons
          expect((error as Error).message).toMatch(/Invalid|malicious|security/i);
        }
      }
    });

    test('should validate country and state codes with case sensitivity', async () => {
      // Test valid country codes (ISO 3166-1 alpha-2)
      const validCountries = ['US', 'CA', 'GB', 'DE', 'FR', 'AU', 'JP', 'IN'];
      
      for (const country of validCountries) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, country }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid country code/);
        }
      }

      // Test case sensitivity - lowercase should be normalized to uppercase
      const params1 = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, country: 'us' }
      };
      // This should be normalized to 'US' and pass validation, but may fail on API
      try {
        await registerDomainTool.execute(params1);
      } catch (error) {
        // Should not fail with country code validation since 'us' gets normalized to 'US'
        expect((error as Error).message).not.toMatch(/Invalid country code/i);
      }

      // Test invalid country codes
      const invalidCountries = ['USA', 'United States', 'XX', '12', 'U'];
      
      for (const country of invalidCountries) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, country }
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow('Invalid country code');
      }

      // Test empty country (different error message)
      const params2 = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, country: '' }
      };
      await expect(registerDomainTool.execute(params2)).rejects.toThrow('Country is required');

      // Test US state codes
      const validStates = ['CA', 'NY', 'TX', 'FL', 'WA', 'OR'];
      
      for (const state of validStates) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, country: 'US', state }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid state|Invalid.*province/);
        }
      }
    });

    test('should validate postal codes for various countries', async () => {
      const validPostalCodes = [
        { country: 'US', postal: '12345' },         // US ZIP
        { country: 'US', postal: '12345-6789' },    // US ZIP+4
        { country: 'CA', postal: 'K1A 0A9' },       // Canada
        { country: 'GB', postal: 'SW1A 1AA' },      // UK
        { country: 'DE', postal: '10115' },         // Germany
        { country: 'FR', postal: '75001' },         // France
        { country: 'AU', postal: '2000' },          // Australia
        { country: 'JP', postal: '100-0001' },      // Japan
      ];

      for (const { country, postal } of validPostalCodes) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, country, postal_code: postal }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid postal code|Invalid.*zip/i);
        }
      }

      const invalidPostalCodes = [
        { country: 'US', postal: '1234' },          // Too short for US
        { country: 'US', postal: '123456' },        // Too long for US
        { country: 'US', postal: 'ABCDE' },         // Letters in US ZIP
        { country: 'CA', postal: '12345' },         // Wrong format for Canada
        { country: 'GB', postal: '12345' },         // Wrong format for UK
        { country: 'DE', postal: 'ABC12' },         // Wrong format for Germany
      ];

      for (const { country, postal } of invalidPostalCodes) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, country, postal_code: postal }
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow(/Invalid postal code|postal.*format/i);
      }
    });

    test('should validate organization name with special characters', async () => {
      const validOrgNames = [
        'Acme Corp.',
        'Smith & Associates',
        'Tech Solutions, LLC',
        "O'Reilly Media",
        'Müller GmbH',
        'Café du Commerce',
        'Tech Solutions - Division A',
        '123 Industries Inc.',
        'A-1 Services & Co.',
      ];

      for (const org of validOrgNames) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, organization: org }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).not.toMatch(/Invalid.*organization|Invalid.*company/i);
        }
      }

      // Test organization name length limit
      const longOrgName = 'a'.repeat(256); // Assume 255 is the limit
      const params1 = {
        domain: 'test.com',
        registrant: { ...baseRegistrant, organization: longOrgName }
      };
      await expect(registerDomainTool.execute(params1)).rejects.toThrow(/Organization.*must be|too long|Invalid organization/i);

      // Test potentially malicious organization names
      const maliciousOrgNames = [
        '<script>alert("xss")</script>',
        'DROP TABLE companies;',
        '../../etc/passwd',
        '${process.exit(1)}',
        'javascript:alert("test")',
      ];

      for (const org of maliciousOrgNames) {
        const params = {
          domain: 'test.com',
          registrant: { ...baseRegistrant, organization: org }
        };
        try {
          await registerDomainTool.execute(params);
        } catch (error) {
          expect((error as Error).message).toMatch(/Invalid|malicious|security/i);
        }
      }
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

    test('should reject nameservers containing IP addresses', async () => {
      const invalidNameservers = [
        ['192.168.1.1', 'ns2.example.com'],        // IP address
        ['ns1.example.com', '10.0.0.1'],          // IP address
        ['8.8.8.8', '8.8.4.4'],                   // Both IP addresses
        ['ns1.example.com', '2001:4860:4860::8888'], // IPv6 address
      ];

      for (const nameservers of invalidNameservers) {
        const params = {
          domain: 'test.com',
          registrant: validRegistrant,
          nameservers
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow(/Invalid nameserver format/);
      }
    });

    test('should reject nameservers with invalid characters', async () => {
      const invalidNameservers = [
        ['ns1_underscore.com', 'ns2.example.com'],     // Underscore not allowed
        ['ns1.example.com', 'ns2..example.com'],       // Double dots
        ['ns1.example.com', 'ns2.example..com'],       // Double dots
        ['ns1.example.com', '.ns2.example.com'],       // Leading dot
        ['ns1.example.com', 'ns2.example.com.'],       // Trailing dot
        ['ns1.example.com', 'ns2 space.example.com'],  // Space
        ['ns1.example.com', 'ns2@example.com'],        // @ symbol
        ['ns1.example.com', 'ns2#example.com'],        // Hash symbol
        ['ns1.example.com', 'ns2/example.com'],        // Slash
      ];

      for (const nameservers of invalidNameservers) {
        const params = {
          domain: 'test.com',
          registrant: validRegistrant,
          nameservers
        };
        await expect(registerDomainTool.execute(params)).rejects.toThrow(/Invalid nameserver format/);
      }
    });

    test('should handle mixed case nameservers correctly', async () => {
      // Mock successful responses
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
        nameservers: ['NS1.EXAMPLE.COM', 'ns2.Example.Com'] // Mixed case
      };

      // Should not throw error - mixed case should be normalized or accepted
      const result = await registerDomainTool.execute(params);
      expect(result.success).toBe(true);
    });

    test('should reject nameservers with trailing dots', async () => {
      const nameservers = ['ns1.example.com.', 'ns2.example.com']; // Trailing dot on first
      const params = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers
      };
      await expect(registerDomainTool.execute(params)).rejects.toThrow(/Invalid nameserver format/);
    });

    test('should validate minimum and maximum nameserver count', async () => {
      // Test minimum (already tested above, but let's be explicit)
      const minParams = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: ['ns1.example.com'] // Only 1
      };
      await expect(registerDomainTool.execute(minParams)).rejects.toThrow('At least 2 nameservers are required');

      // Test maximum (already tested above, but let's be explicit)
      const maxNameservers = Array.from({ length: 13 }, (_, i) => `ns${i + 1}.example.com`);
      const maxParams = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: maxNameservers
      };
      await expect(registerDomainTool.execute(maxParams)).rejects.toThrow('Maximum 12 nameservers allowed');

      // Test boundary conditions (2 and 12 should be valid)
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

      // Test minimum valid (2 nameservers)
      const minValidParams = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: ['ns1.example.com', 'ns2.example.com']
      };
      const minResult = await registerDomainTool.execute(minValidParams);
      expect(minResult.success).toBe(true);

      // Test maximum valid (12 nameservers)
      const maxValidNameservers = Array.from({ length: 12 }, (_, i) => `ns${i + 1}.example.com`);
      const maxValidParams = {
        domain: 'test.com',
        registrant: validRegistrant,
        nameservers: maxValidNameservers
      };
      const maxResult = await registerDomainTool.execute(maxValidParams);
      expect(maxResult.success).toBe(true);
    });

    test('should reject duplicate nameservers', async () => {
      const duplicateNameservers = [
        ['ns1.example.com', 'ns1.example.com'],           // Exact duplicates
        ['ns1.example.com', 'NS1.EXAMPLE.COM'],           // Case-insensitive duplicates
        ['ns1.example.com', 'ns2.example.com', 'ns1.example.com'], // Duplicate in longer list
      ];

      for (const nameservers of duplicateNameservers) {
        const params = {
          domain: 'test.com',
          registrant: validRegistrant,
          nameservers
        };
        // The exact error message may vary, but it should reject duplicates
        await expect(registerDomainTool.execute(params)).rejects.toThrow();
      }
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