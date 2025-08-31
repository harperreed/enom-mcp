// ABOUTME: Test suite for get_domain_info MCP tool functionality  
// ABOUTME: Tests domain information retrieval, date parsing, status handling, and complex XML parsing

import { DomainInfoTool } from '../../src/tools/domainInfo';
import { EnomClient } from '../../src/api/client';
import { Config } from '../../src/config';

// Mock EnomClient
jest.mock('../../src/api/client');
const MockedEnomClient = EnomClient as jest.MockedClass<typeof EnomClient>;

describe('DomainInfoTool', () => {
  let domainInfoTool: DomainInfoTool;
  let mockEnomClient: jest.Mocked<EnomClient>;
  let config: Config;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass123';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';

    config = new Config();
    mockEnomClient = new MockedEnomClient(config) as jest.Mocked<EnomClient>;
    domainInfoTool = new DomainInfoTool(mockEnomClient);
    
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Domain Information Retrieval', () => {
    test('should retrieve domain info for active domain', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['example.com'],
            'status': ['clientTransferProhibited'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['1'],
            'private': ['0'],
            'services': {
              'entry': [{
                'service': ['10'],
                'status': ['Active']
              }]
            },
            'nameservers': {
              'nameserver': [
                { 'name': ['ns1.example.com'] },
                { 'name': ['ns2.example.com'] }
              ]
            },
            'contacts': {
              'registrant': {
                'fname': ['John'],
                'lname': ['Doe'],
                'org': ['Example Corp'],
                'address': ['123 Main St'],
                'city': ['Anytown'],
                'state': ['CA'],
                'postalcode': ['12345'],
                'country': ['US'],
                'phone': ['+1.5551234567'],
                'email': ['john@example.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'example.com' });

      expect(result).toEqual({
        domain: 'example.com',
        status: 'active',
        created_date: '2020-01-15T10:30:00.000Z',
        expiration_date: '2025-01-15T10:30:00.000Z',
        auto_renew: true,
        locked: true,
        privacy: false,
        nameservers: ['ns1.example.com', 'ns2.example.com'],
        registrant: {
          first_name: 'John',
          last_name: 'Doe',
          organization: 'Example Corp',
          address: '123 Main St',
          city: 'Anytown',
          state: 'CA',
          postal_code: '12345',
          country: 'US',
          phone: '+1.5551234567',
          email: 'john@example.com'
        },
        dns_records: []
      });

      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomainInfo', {
        Domain: 'example.com'
      });
    });

    test('should retrieve domain info for expired domain', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['expired.com'],
            'status': ['expired'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2023-01-15 10:30:00'],
            'auto-renew': ['0'],
            'lock': ['0'],
            'private': ['1'],
            'nameservers': {
              'nameserver': []
            },
            'contacts': {
              'registrant': {
                'fname': ['Jane'],
                'lname': ['Smith'],
                'email': ['jane@expired.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'expired.com' });

      expect(result).toEqual({
        domain: 'expired.com',
        status: 'expired',
        created_date: '2020-01-15T10:30:00.000Z',
        expiration_date: '2023-01-15T10:30:00.000Z',
        auto_renew: false,
        locked: false,
        privacy: true,
        nameservers: [],
        registrant: {
          first_name: 'Jane',
          last_name: 'Smith',
          organization: null,
          address: null,
          city: null,
          state: null,
          postal_code: null,
          country: null,
          phone: null,
          email: 'jane@expired.com'
        },
        dns_records: []
      });
    });

    test('should handle domain with DNS records', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['withrecords.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': {
              'nameserver': [
                { 'name': ['ns1.withrecords.com'] }
              ]
            },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@withrecords.com']
              }
            },
            'dns-records': {
              'record': [
                {
                  'name': ['@'],
                  'type': ['A'],
                  'address': ['192.168.1.1'],
                  'ttl': ['300']
                },
                {
                  'name': ['www'],
                  'type': ['CNAME'],
                  'address': ['withrecords.com'],
                  'ttl': ['300']
                }
              ]
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'withrecords.com' });

      expect(result.dns_records).toEqual([
        {
          name: '@',
          type: 'A',
          value: '192.168.1.1',
          ttl: 300
        },
        {
          name: 'www',
          type: 'CNAME',
          value: 'withrecords.com',
          ttl: 300
        }
      ]);
    });

    test('should handle DNS records with various TTL formats', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['ttltest.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': {
              'nameserver': [{ 'name': ['ns1.ttltest.com'] }]
            },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@ttltest.com']
              }
            },
            'dns-records': {
              'record': [
                {
                  'name': ['@'],
                  'type': ['A'],
                  'address': ['192.168.1.1'],
                  'ttl': ['3600']
                },
                {
                  'name': ['www'],
                  'type': ['CNAME'],
                  'address': ['ttltest.com'],
                  'ttl': ['  600  ']
                },
                {
                  'name': ['mail'],
                  'type': ['MX'],
                  'address': ['mail.ttltest.com'],
                  'ttl': ['']
                },
                {
                  'name': ['ftp'],
                  'type': ['CNAME'],
                  'address': ['ttltest.com']
                }
              ]
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'ttltest.com' });

      expect(result.dns_records).toEqual([
        {
          name: '@',
          type: 'A',
          value: '192.168.1.1',
          ttl: 3600
        },
        {
          name: 'www',
          type: 'CNAME',
          value: 'ttltest.com',
          ttl: 600
        },
        {
          name: 'mail',
          type: 'MX',
          value: 'mail.ttltest.com',
          ttl: 300 // Default when empty string
        },
        {
          name: 'ftp',
          type: 'CNAME',
          value: 'ttltest.com',
          ttl: 300 // Default when missing
        }
      ]);
    });
  });

  describe('Domain Validation', () => {
    test('should reject empty domain name', async () => {
      await expect(domainInfoTool.execute({ domain: '' }))
        .rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain format', async () => {
      await expect(domainInfoTool.execute({ domain: 'invalid domain.com' }))
        .rejects.toThrow('Invalid domain name format');
    });

    test('should reject unsupported TLD', async () => {
      await expect(domainInfoTool.execute({ domain: 'example.xyz' }))
        .rejects.toThrow('Unsupported TLD: xyz');
    });

    test('should normalize domain names to lowercase', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['example.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@example.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'EXAMPLE.COM' });

      expect(result.domain).toBe('example.com');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('GetDomainInfo', {
        Domain: 'example.com'
      });
    });
  });

  describe('Error Handling', () => {
    test('should handle non-existent domain', async () => {
      const errorResponse = {
        'interface-response': {
          'ErrCount': ['1'],
          'errors': {
            'Err1': ['Domain not found']
          }
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(errorResponse);

      await expect(domainInfoTool.execute({ domain: 'nonexistent.com' }))
        .rejects.toThrow('Enom API error: Domain not found');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(
        new Error('Network error connecting to Enom API')
      );

      await expect(domainInfoTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Network error connecting to Enom API');
    });

    test('should handle malformed response', async () => {
      const malformedResponse = {
        'invalid-response': {
          'data': 'malformed'
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(malformedResponse);

      await expect(domainInfoTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Invalid response format from Enom API');
    });

    test('should handle missing domain data', async () => {
      const incompleteResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['0']
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(incompleteResponse);

      await expect(domainInfoTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('No domain information returned from API');
    });
  });

  describe('Date Parsing', () => {
    test('should parse dates correctly', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['datetest.com'],
            'status': ['active'],
            'registration-date': ['2020-12-25 15:45:30'],
            'expiration-date': ['2025-12-25 15:45:30'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@datetest.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'datetest.com' });

      expect(result.created_date).toBe('2020-12-25T15:45:30.000Z');
      expect(result.expiration_date).toBe('2025-12-25T15:45:30.000Z');
    });

    test('should handle invalid date formats gracefully', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['baddate.com'],
            'status': ['active'],
            'registration-date': ['invalid-date-format'],
            'expiration-date': ['2025-01-01 00:00:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@baddate.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'baddate.com' });

      expect(result.created_date).toBeNull();
      expect(result.expiration_date).toBe('2025-01-01T00:00:00.000Z');
    });

    test('should handle dates with multiple spaces', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['spacydate.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15   15:45:30'],
            'expiration-date': ['  2025-12-25  10:30:00  '],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'fname': ['Test'],
                'lname': ['User'],
                'email': ['test@spacydate.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'spacydate.com' });

      expect(result.created_date).toBe('2020-01-15T15:45:30.000Z');
      expect(result.expiration_date).toBe('2025-12-25T10:30:00.000Z');
    });
  });

  describe('Status Interpretation', () => {
    test('should interpret various domain statuses', async () => {
      const statusMappings = [
        { input: 'clientTransferProhibited', expected: 'active' },
        { input: 'active', expected: 'active' },
        { input: 'expired', expected: 'expired' },
        { input: 'pending', expected: 'pending' },
        { input: 'suspended', expected: 'suspended' },
        { input: 'unknown-status', expected: 'unknown' }
      ];

      for (const { input, expected } of statusMappings) {
        const mockResponse = {
          'interface-response': {
            'ErrCount': ['0'],
            'ResponseCount': ['1'],
            'Command': ['GetDomainInfo'],
            'DomainCount': ['1'],
            'GetDomainInfo': [{
              'domain': ['status-test.com'],
              'status': [input],
              'registration-date': ['2020-01-15 10:30:00'],
              'expiration-date': ['2025-01-15 10:30:00'],
              'auto-renew': ['1'],
              'lock': ['0'],
              'private': ['0'],
              'nameservers': { 'nameserver': [] },
              'contacts': {
                'registrant': {
                  'fname': ['Test'],
                  'lname': ['User'],
                  'email': ['test@status-test.com']
                }
              }
            }]
          }
        };

        mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

        const result = await domainInfoTool.execute({ domain: 'status-test.com' });
        expect(result.status).toBe(expected);
      }
    });
  });

  describe('MCP Tool Interface', () => {
    test('should provide correct tool definition', () => {
      const toolDefinition = domainInfoTool.getDefinition();

      expect(toolDefinition).toEqual({
        name: 'get_domain_info',
        description: 'Get detailed information about a domain including status, dates, and configuration',
        inputSchema: {
          type: 'object',
          properties: {
            domain: {
              type: 'string',
              description: 'Domain name to get information for (e.g., example.com)'
            }
          },
          required: ['domain']
        }
      });
    });

    test('should validate input parameters', async () => {
      // Missing required parameter
      await expect(domainInfoTool.execute({}))
        .rejects.toThrow('Domain name is required');

      // Invalid parameter type
      await expect(domainInfoTool.execute({ domain: 123 }))
        .rejects.toThrow('Domain name must be a string');
    });
  });

  describe('Complex Contact Information', () => {
    test('should handle complete contact information', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['fullcontact.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'fname': ['John'],
                'lname': ['Doe'],
                'org': ['Acme Corporation'],
                'address': ['123 Business Ave'],
                'address2': ['Suite 100'],
                'city': ['Business City'],
                'state': ['CA'],
                'postalcode': ['90210'],
                'country': ['US'],
                'phone': ['+1.5551234567'],
                'fax': ['+1.5551234568'],
                'email': ['john.doe@acme.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'fullcontact.com' });

      expect(result.registrant).toEqual({
        first_name: 'John',
        last_name: 'Doe',
        organization: 'Acme Corporation',
        address: '123 Business Ave, Suite 100',
        city: 'Business City',
        state: 'CA',
        postal_code: '90210',
        country: 'US',
        phone: '+1.5551234567',
        email: 'john.doe@acme.com'
      });
    });

    test('should handle minimal contact information', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['GetDomainInfo'],
          'DomainCount': ['1'],
          'GetDomainInfo': [{
            'domain': ['minimal.com'],
            'status': ['active'],
            'registration-date': ['2020-01-15 10:30:00'],
            'expiration-date': ['2025-01-15 10:30:00'],
            'auto-renew': ['1'],
            'lock': ['0'],
            'private': ['0'],
            'nameservers': { 'nameserver': [] },
            'contacts': {
              'registrant': {
                'email': ['contact@minimal.com']
              }
            }
          }]
        }
      };

      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await domainInfoTool.execute({ domain: 'minimal.com' });

      expect(result.registrant).toEqual({
        first_name: null,
        last_name: null,
        organization: null,
        address: null,
        city: null,
        state: null,
        postal_code: null,
        country: null,
        phone: null,
        email: 'contact@minimal.com'
      });
    });
  });
});