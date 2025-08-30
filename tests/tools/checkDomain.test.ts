// ABOUTME: Test suite for check_domain MCP tool functionality
// ABOUTME: Tests domain availability checking, validation, MCP integration, and error handling

import { CheckDomainTool } from '../../src/tools/checkDomain';
import { EnomClient } from '../../src/api/client';
import { Config } from '../../src/config';

// Mock EnomClient
jest.mock('../../src/api/client');
const MockedEnomClient = EnomClient as jest.MockedClass<typeof EnomClient>;

describe('CheckDomainTool', () => {
  let checkDomainTool: CheckDomainTool;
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
    checkDomainTool = new CheckDomainTool(mockEnomClient);
    
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Domain Availability Checking', () => {
    test('should check domain availability for available domain', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{
            '$': { name: 'example.com' },
            '_': '210'
          }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ domain: 'example.com' });

      expect(result).toEqual({
        available: true,
        domain: 'example.com',
        price: null,
        alternatives: []
      });
      
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('Check', {
        Domain: 'example.com'
      });
    });

    test('should check domain availability for unavailable domain', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{
            '$': { name: 'taken.com' },
            '_': '211'
          }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ domain: 'taken.com' });

      expect(result).toEqual({
        available: false,
        domain: 'taken.com',
        price: null,
        alternatives: []
      });
    });

    test('should handle premium domains with pricing', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{
            '$': { name: 'premium.com' },
            '_': '210',
            'price': ['199.95']
          }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ domain: 'premium.com' });

      expect(result).toEqual({
        available: true,
        domain: 'premium.com',
        price: 199.95,
        alternatives: []
      });
    });

    test('should check multiple TLD variations', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['3'],
          'Command': ['Check'],
          'DomainCount': ['3'],
          'Domain': [
            { '$': { name: 'example.com' }, '_': '210' },
            { '$': { name: 'example.net' }, '_': '211' },
            { '$': { name: 'example.org' }, '_': '210' }
          ]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ 
        domain: 'example.com',
        checkAlternatives: true 
      });

      expect(result).toEqual({
        available: true,
        domain: 'example.com',
        price: null,
        alternatives: [
          { domain: 'example.net', available: false, price: null },
          { domain: 'example.org', available: true, price: null }
        ]
      });
    });
  });

  describe('Domain Validation', () => {
    test('should reject empty domain name', async () => {
      await expect(checkDomainTool.execute({ domain: '' }))
        .rejects.toThrow('Domain name is required');
    });

    test('should reject invalid domain format', async () => {
      await expect(checkDomainTool.execute({ domain: 'invalid domain.com' }))
        .rejects.toThrow('Invalid domain name format');
    });

    test('should reject domain without TLD', async () => {
      await expect(checkDomainTool.execute({ domain: 'example' }))
        .rejects.toThrow('Invalid domain name format');
    });

    test('should reject domain with unsupported TLD', async () => {
      await expect(checkDomainTool.execute({ domain: 'example.xyz' }))
        .rejects.toThrow('Unsupported TLD: xyz');
    });

    test('should accept valid domain names', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{ '$': { name: 'valid-domain.com' }, '_': '210' }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const validDomains = [
        'example.com',
        'test-domain.net',
        'domain123.org',
        'subdomain.example.info'
      ];

      for (const domain of validDomains) {
        mockResponse['interface-response']['Domain'][0]['$'].name = domain;
        const result = await checkDomainTool.execute({ domain });
        expect(result.domain).toBe(domain);
      }
    });

    test('should normalize domain names to lowercase', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{ '$': { name: 'example.com' }, '_': '210' }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ domain: 'EXAMPLE.COM' });

      expect(result.domain).toBe('example.com');
      expect(mockEnomClient.makeRequest).toHaveBeenCalledWith('Check', {
        Domain: 'example.com'
      });
    });
  });

  describe('API Error Handling', () => {
    test('should handle Enom API errors gracefully', async () => {
      const errorResponse = {
        'interface-response': {
          'ErrCount': ['1'],
          'errors': {
            'Err1': ['Invalid domain name']
          }
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(errorResponse);

      await expect(checkDomainTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Enom API error: Invalid domain name');
    });

    test('should handle network errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(
        new Error('Network error connecting to Enom API')
      );

      await expect(checkDomainTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Network error connecting to Enom API');
    });

    test('should handle rate limiting errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(
        new Error('Rate limit exceeded')
      );

      await expect(checkDomainTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Rate limit exceeded');
    });

    test('should handle malformed XML responses', async () => {
      const malformedResponse = {
        'invalid-response': {
          'data': 'malformed'
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(malformedResponse);

      await expect(checkDomainTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('Invalid response format from Enom API');
    });

    test('should handle missing domain data in response', async () => {
      const incompleteResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['0']
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(incompleteResponse);

      await expect(checkDomainTool.execute({ domain: 'example.com' }))
        .rejects.toThrow('No domain data returned from API');
    });
  });

  describe('Response Formatting', () => {
    test('should format response exactly per specification', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{
            '$': { name: 'example.com' },
            '_': '210'
          }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ domain: 'example.com' });

      expect(result).toMatchObject({
        available: expect.any(Boolean),
        domain: expect.any(String),
        alternatives: expect.any(Array)
      });
      
      // Price can be null or number
      expect(result.price === null || typeof result.price === 'number').toBe(true);
      
      // Verify exact keys are present
      expect(Object.keys(result).sort()).toEqual(['available', 'domain', 'price', 'alternatives'].sort());
    });

    test('should include alternatives when requested', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['3'],
          'Command': ['Check'],
          'DomainCount': ['3'],
          'Domain': [
            { '$': { name: 'example.com' }, '_': '210' },
            { '$': { name: 'example.net' }, '_': '211' },
            { '$': { name: 'example.org' }, '_': '210', 'price': ['25.00'] }
          ]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);

      const result = await checkDomainTool.execute({ 
        domain: 'example.com',
        checkAlternatives: true 
      });

      expect(result.alternatives).toHaveLength(2);
      expect(result.alternatives[0]).toMatchObject({
        domain: expect.any(String),
        available: expect.any(Boolean)
      });
      
      // Price can be null or number for alternatives
      expect(result.alternatives[0].price === null || typeof result.alternatives[0].price === 'number').toBe(true);
    });
  });

  describe('MCP Tool Interface', () => {
    test('should provide correct tool definition', () => {
      const toolDefinition = checkDomainTool.getDefinition();

      expect(toolDefinition).toEqual({
        name: 'check_domain',
        description: 'Check domain availability and get pricing information',
        inputSchema: {
          type: 'object',
          properties: {
            domain: {
              type: 'string',
              description: 'Domain name to check (e.g., example.com)'
            },
            checkAlternatives: {
              type: 'boolean',
              description: 'Include alternative TLD suggestions',
              default: false
            }
          },
          required: ['domain']
        }
      });
    });

    test('should validate input parameters', async () => {
      // Missing required parameter
      await expect(checkDomainTool.execute({}))
        .rejects.toThrow('Domain name is required');

      // Invalid parameter type
      await expect(checkDomainTool.execute({ domain: 123 }))
        .rejects.toThrow('Domain name must be a string');
    });
  });

  describe('Integration Scenarios', () => {
    test('should handle typical user workflow', async () => {
      // User checks available domain
      const availableResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{ '$': { name: 'newdomain.com' }, '_': '210' }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(availableResponse);

      const result1 = await checkDomainTool.execute({ domain: 'newdomain.com' });
      expect(result1.available).toBe(true);

      // User checks taken domain
      const takenResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{ '$': { name: 'google.com' }, '_': '211' }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(takenResponse);

      const result2 = await checkDomainTool.execute({ domain: 'google.com' });
      expect(result2.available).toBe(false);
    });

    test('should handle batch checking with alternatives', async () => {
      const batchResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['5'],
          'Command': ['Check'],
          'DomainCount': ['5'],
          'Domain': [
            { '$': { name: 'mybusiness.com' }, '_': '211' },
            { '$': { name: 'mybusiness.net' }, '_': '210' },
            { '$': { name: 'mybusiness.org' }, '_': '210' },
            { '$': { name: 'mybusiness.info' }, '_': '210' },
            { '$': { name: 'mybusiness.biz' }, '_': '211' }
          ]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(batchResponse);

      const result = await checkDomainTool.execute({ 
        domain: 'mybusiness.com',
        checkAlternatives: true 
      });

      expect(result.available).toBe(false);
      expect(result.alternatives).toHaveLength(4);
      expect(result.alternatives.filter(alt => alt.available)).toHaveLength(3);
    });
  });
});