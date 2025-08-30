// ABOUTME: Test suite for Enom API client functionality
// ABOUTME: Tests HTTP requests, XML parsing, authentication, rate limiting, and error handling

import { EnomClient } from '../src/api/client';
import { Config } from '../src/config';
import axios from 'axios';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('EnomClient', () => {
  let client: EnomClient;
  let config: Config;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';

    config = new Config();
    client = new EnomClient(config);
    
    // Clear axios mocks
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Authentication', () => {
    test('should add authentication parameters to all requests', async () => {
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount><ResponseCount>1</ResponseCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      await client.makeRequest('Check', { Domain: 'example.com' });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://resellertest.enom.com/interface.asp',
        expect.objectContaining({
          UID: 'testuser',
          PW: 'testpass',
          ResponseType: 'XML',
          Command: 'Check',
          Domain: 'example.com'
        }),
        expect.objectContaining({
          timeout: expect.any(Number),
          headers: expect.any(Object)
        })
      );
    });

    test('should use configuration values for authentication', async () => {
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      await client.makeRequest('Check', {});

      const call = mockedAxios.post.mock.calls[0];
      expect(call[1]).toMatchObject({
        UID: config.getEnomUserId(),
        PW: config.getEnomPassword(),
        ResponseType: config.getEnomResponseType()
      });
    });
  });

  describe('XML Response Parsing', () => {
    test('should parse XML response to JavaScript object', () => {
      const xmlResponse = '<interface-response><ErrCount>0</ErrCount><Domain>example.com</Domain></interface-response>';
      
      const result = client.parseXMLResponse(xmlResponse);
      
      expect(result).toHaveProperty('interface-response');
      expect(result['interface-response']).toHaveProperty('ErrCount', ['0']);
      expect(result['interface-response']).toHaveProperty('Domain', ['example.com']);
    });

    test('should handle complex nested XML structures', () => {
      const xmlResponse = `
        <interface-response>
          <ErrCount>0</ErrCount>
          <Domain>
            <Name>example.com</Name>
            <Available>1</Available>
          </Domain>
        </interface-response>
      `;
      
      const result = client.parseXMLResponse(xmlResponse);
      
      expect(result).toHaveProperty('interface-response');
      expect(result['interface-response']['Domain'][0]).toHaveProperty('Name', ['example.com']);
      expect(result['interface-response']['Domain'][0]).toHaveProperty('Available', ['1']);
    });

    test('should throw error for invalid XML', () => {
      const invalidXML = '<invalid><unclosed>';
      
      expect(() => client.parseXMLResponse(invalidXML)).toThrow('XML parsing failed');
    });
  });

  describe('HTTP Error Handling', () => {
    test('should handle HTTP 404 errors appropriately', async () => {
      const error = {
        response: { status: 404, data: 'Not Found' },
        message: 'Request failed with status code 404'
      };
      mockedAxios.post.mockRejectedValue(error);

      await expect(client.makeRequest('Check', {})).rejects.toThrow('Enom API not found');
    });

    test('should handle HTTP 500 errors appropriately', async () => {
      const error = {
        response: { status: 500, data: 'Internal Server Error' },
        message: 'Request failed with status code 500'
      };
      mockedAxios.post.mockRejectedValue(error);

      await expect(client.makeRequest('Check', {})).rejects.toThrow('Enom API server error');
    });

    test('should handle network errors', async () => {
      const error = { message: 'Network Error', code: 'ECONNREFUSED' };
      mockedAxios.post.mockRejectedValue(error);

      await expect(client.makeRequest('Check', {})).rejects.toThrow('Network error connecting to Enom API');
    });

    test('should handle timeout errors', async () => {
      const error = { message: 'timeout of 5000ms exceeded', code: 'ECONNABORTED' };
      mockedAxios.post.mockRejectedValue(error);

      await expect(client.makeRequest('Check', {})).rejects.toThrow('Enom API request timeout');
    });
  });

  describe('Rate Limiting', () => {
    test('should prevent excessive requests within rate limit window', async () => {
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      // Make requests up to the limit
      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(client.makeRequest('Check', { Domain: `example${i}.com` }));
      }
      
      await Promise.all(promises);
      expect(mockedAxios.post).toHaveBeenCalledTimes(5);

      // The next request should be rate limited
      await expect(client.makeRequest('Check', { Domain: 'blocked.com' }))
        .rejects.toThrow('Rate limit exceeded');
    });

    test('should reset rate limit after window expires', async () => {
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      // Mock timers to control time
      jest.useFakeTimers();

      // Make requests up to limit
      for (let i = 0; i < 5; i++) {
        await client.makeRequest('Check', { Domain: `example${i}.com` });
      }

      // Should be rate limited
      await expect(client.makeRequest('Check', { Domain: 'blocked.com' }))
        .rejects.toThrow('Rate limit exceeded');

      // Fast forward past rate limit window
      jest.advanceTimersByTime(61000); // 61 seconds

      // Should work again
      await client.makeRequest('Check', { Domain: 'allowed.com' });
      expect(mockedAxios.post).toHaveBeenCalledTimes(6);

      jest.useRealTimers();
    });
  });

  describe('Timeout Handling', () => {
    test('should configure request timeout from config', async () => {
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      await client.makeRequest('Check', {});

      expect(mockedAxios.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Object),
        expect.objectContaining({
          timeout: expect.any(Number)
        })
      );
    });
  });

  describe('Retry Logic', () => {
    test('should retry transient failures up to max retries', async () => {
      const networkError = { message: 'Network Error', code: 'ECONNRESET' };
      const successResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };

      mockedAxios.post
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockResolvedValueOnce(successResponse);

      const result = await client.makeRequest('Check', {});

      expect(mockedAxios.post).toHaveBeenCalledTimes(3);
      expect(result).toBeDefined();
    });

    test('should not retry non-transient errors', async () => {
      const authError = {
        response: { status: 401, data: 'Unauthorized' },
        message: 'Request failed with status code 401'
      };
      mockedAxios.post.mockRejectedValue(authError);

      await expect(client.makeRequest('Check', {})).rejects.toThrow();
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    });

    test('should fail after max retries exceeded', async () => {
      const networkError = { message: 'Network Error', code: 'ECONNRESET' };
      mockedAxios.post.mockRejectedValue(networkError);

      await expect(client.makeRequest('Check', {})).rejects.toThrow();
      expect(mockedAxios.post).toHaveBeenCalledTimes(4); // 1 initial + 3 retries
    });
  });

  describe('Request/Response Logging', () => {
    test('should log request details', async () => {
      const consoleSpy = jest.spyOn(console, 'debug').mockImplementation();
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      await client.makeRequest('Check', { Domain: 'example.com' });

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Enom API request:'),
        expect.objectContaining({
          command: 'Check',
          params: { Domain: 'example.com' }
        })
      );

      consoleSpy.mockRestore();
    });

    test('should log response details', async () => {
      const consoleSpy = jest.spyOn(console, 'debug').mockImplementation();
      const mockResponse = { 
        data: '<interface-response><ErrCount>0</ErrCount></interface-response>' 
      };
      mockedAxios.post.mockResolvedValue(mockResponse);

      await client.makeRequest('Check', {});

      expect(consoleSpy).toHaveBeenCalledWith(
        expect.stringContaining('Enom API response:'),
        expect.any(Object)
      );

      consoleSpy.mockRestore();
    });
  });
});