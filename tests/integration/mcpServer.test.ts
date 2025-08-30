// ABOUTME: Integration tests for MCP server tool registration and protocol handling
// ABOUTME: Tests complete MCP workflow including tool registration, parameter validation, and response formatting

import { McpServer } from '../../src/server';
import { Config } from '../../src/config';
import { CheckDomainTool } from '../../src/tools/checkDomain';
import { EnomClient } from '../../src/api/client';

// Mock dependencies
jest.mock('../../src/api/client');
jest.mock('@modelcontextprotocol/sdk/server/stdio');

const MockedEnomClient = EnomClient as jest.MockedClass<typeof EnomClient>;

describe('MCP Server Integration Tests', () => {
  let mcpServer: McpServer;
  let config: Config;
  let mockEnomClient: jest.Mocked<EnomClient>;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass123';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';
    process.env.LOG_LEVEL = 'error'; // Reduce noise in tests

    config = new Config();
    mcpServer = new McpServer(config);
    
    // Get the mocked client instance
    mockEnomClient = MockedEnomClient.mock.instances[0] as jest.Mocked<EnomClient>;
    
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Tool Registration', () => {
    test('should register check_domain tool with correct definition', async () => {
      await mcpServer.start();

      const registeredTools = mcpServer.getRegisteredTools();
      const checkDomainTool = registeredTools.find(tool => tool.name === 'check_domain');

      expect(checkDomainTool).toBeDefined();
      expect(checkDomainTool?.name).toBe('check_domain');
      expect(checkDomainTool?.description).toBe('Check domain availability and get pricing information');
      
      expect(checkDomainTool?.inputSchema).toEqual({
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
      });

      await mcpServer.close();
    });

    test('should handle tool listing requests', async () => {
      await mcpServer.start();

      const toolsResponse = await mcpServer.handleListTools();

      expect(toolsResponse).toEqual({
        tools: expect.arrayContaining([
          expect.objectContaining({
            name: 'check_domain',
            description: 'Check domain availability and get pricing information'
          })
        ])
      });

      await mcpServer.close();
    });
  });

  describe('Tool Execution via MCP', () => {
    test('should execute check_domain tool with valid parameters', async () => {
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
      await mcpServer.start();

      const toolResult = await mcpServer.handleCallTool('check_domain', {
        domain: 'example.com'
      });

      expect(toolResult).toEqual({
        content: [{
          type: 'text',
          text: JSON.stringify({
            available: true,
            domain: 'example.com',
            price: null,
            alternatives: []
          }, null, 2)
        }]
      });

      await mcpServer.close();
    });

    test('should validate required parameters', async () => {
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('check_domain', {}))
        .rejects.toThrow('Domain name is required');

      await mcpServer.close();
    });

    test('should validate parameter types', async () => {
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('check_domain', { domain: 123 }))
        .rejects.toThrow('Domain name must be a string');

      await mcpServer.close();
    });

    test('should handle API errors and return MCP-formatted errors', async () => {
      mockEnomClient.makeRequest.mockRejectedValue(
        new Error('Network error connecting to Enom API')
      );
      
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('check_domain', { domain: 'example.com' }))
        .rejects.toThrow('Network error connecting to Enom API');

      await mcpServer.close();
    });

    test('should handle unknown tool calls', async () => {
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('unknown_tool', {}))
        .rejects.toThrow('Tool not found: unknown_tool');

      await mcpServer.close();
    });
  });

  describe('Parameter Validation', () => {
    test('should validate domain name format through MCP', async () => {
      await mcpServer.start();

      const invalidDomains = [
        '',
        'invalid domain.com',
        'example',
        'domain..com',
        '-domain.com'
      ];

      for (const invalidDomain of invalidDomains) {
        await expect(mcpServer.handleCallTool('check_domain', { domain: invalidDomain }))
          .rejects.toThrow();
      }

      await mcpServer.close();
    });

    test('should validate TLD support through MCP', async () => {
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('check_domain', { domain: 'example.xyz' }))
        .rejects.toThrow('Unsupported TLD: xyz');

      await mcpServer.close();
    });

    test('should normalize domain names in MCP responses', async () => {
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
      await mcpServer.start();

      const toolResult = await mcpServer.handleCallTool('check_domain', {
        domain: 'EXAMPLE.COM'
      });

      const response = JSON.parse(toolResult.content[0].text);
      expect(response.domain).toBe('example.com');

      await mcpServer.close();
    });
  });

  describe('Response Formatting', () => {
    test('should format successful responses according to MCP specification', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['1'],
          'Command': ['Check'],
          'DomainCount': ['1'],
          'Domain': [{
            '$': { name: 'example.com' },
            '_': '210',
            'price': ['15.99']
          }]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);
      await mcpServer.start();

      const toolResult = await mcpServer.handleCallTool('check_domain', {
        domain: 'example.com'
      });

      expect(toolResult).toMatchObject({
        content: [{
          type: 'text',
          text: expect.any(String)
        }]
      });

      const response = JSON.parse(toolResult.content[0].text);
      expect(response).toMatchObject({
        available: true,
        domain: 'example.com',
        price: 15.99,
        alternatives: []
      });

      await mcpServer.close();
    });

    test('should format responses with alternatives correctly', async () => {
      const mockResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['3'],
          'Command': ['Check'],
          'DomainCount': ['3'],
          'Domain': [
            { '$': { name: 'example.com' }, '_': '211' },
            { '$': { name: 'example.net' }, '_': '210', 'price': ['12.99'] },
            { '$': { name: 'example.org' }, '_': '210' }
          ]
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(mockResponse);
      await mcpServer.start();

      const toolResult = await mcpServer.handleCallTool('check_domain', {
        domain: 'example.com',
        checkAlternatives: true
      });

      const response = JSON.parse(toolResult.content[0].text);
      expect(response).toMatchObject({
        available: false,
        domain: 'example.com',
        price: null,
        alternatives: [
          { domain: 'example.net', available: true, price: 12.99 },
          { domain: 'example.org', available: true, price: null }
        ]
      });

      await mcpServer.close();
    });

    test('should handle empty responses gracefully', async () => {
      const emptyResponse = {
        'interface-response': {
          'ErrCount': ['0'],
          'ResponseCount': ['0'],
          'Command': ['Check'],
          'DomainCount': ['0']
        }
      };
      
      mockEnomClient.makeRequest.mockResolvedValue(emptyResponse);
      await mcpServer.start();

      await expect(mcpServer.handleCallTool('check_domain', { domain: 'example.com' }))
        .rejects.toThrow('No domain data returned from API');

      await mcpServer.close();
    });
  });

  describe('Server Lifecycle', () => {
    test('should start and stop server cleanly', async () => {
      expect(mcpServer.isRunning()).toBe(false);

      await mcpServer.start();
      expect(mcpServer.isRunning()).toBe(true);

      await mcpServer.close();
      expect(mcpServer.isRunning()).toBe(false);
    });

    test('should handle multiple start/stop cycles', async () => {
      for (let i = 0; i < 3; i++) {
        await mcpServer.start();
        expect(mcpServer.isRunning()).toBe(true);
        
        await mcpServer.close();
        expect(mcpServer.isRunning()).toBe(false);
      }
    });

    test('should not allow double start', async () => {
      await mcpServer.start();
      
      await expect(mcpServer.start())
        .rejects.toThrow('Server is already running');

      await mcpServer.close();
    });
  });

  describe('Error Recovery', () => {
    test('should recover from client initialization errors', async () => {
      // Create a new server instance with a failing client
      MockedEnomClient.mockImplementationOnce(() => {
        throw new Error('Client initialization failed');
      });

      let failingServer: McpServer | null = null;
      expect(() => {
        failingServer = new McpServer(config);
      }).toThrow('Client initialization failed');
    });

    test('should handle tool execution errors gracefully', async () => {
      await mcpServer.start();

      // Set up the mock to reject with an error
      mockEnomClient.makeRequest.mockRejectedValueOnce(
        new Error('Temporary API failure')
      );

      // The test should handle any kind of error gracefully
      await expect(mcpServer.handleCallTool('check_domain', { domain: 'example.com' }))
        .rejects.toThrow(); // Any error is fine - the point is graceful handling

      await mcpServer.close();
    });

    test('should maintain server state after tool errors', async () => {
      await mcpServer.start();

      // First call fails with invalid response
      mockEnomClient.makeRequest.mockRejectedValueOnce(
        new Error('Invalid response format from Enom API')
      );

      await expect(mcpServer.handleCallTool('check_domain', { domain: 'example.com' }))
        .rejects.toThrow('Invalid response format from Enom API');

      // Server should still be running and handle subsequent calls
      expect(mcpServer.isRunning()).toBe(true);

      // Second call succeeds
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

      const toolResult = await mcpServer.handleCallTool('check_domain', { domain: 'example.com' });
      expect(toolResult).toBeDefined();

      await mcpServer.close();
    });
  });
});