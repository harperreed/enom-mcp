// ABOUTME: Test suite for the basic MCP server functionality
// ABOUTME: Tests server initialization, startup, and graceful shutdown

import { McpServer } from '../src/server';
import { Config } from '../src/config';

describe('MCP Server', () => {
  let server: McpServer;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Set up test environment
    process.env.ENOM_UID = 'testuser';
    process.env.ENOM_PW = 'testpass';
    process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';
  });

  afterEach(async () => {
    // Restore original environment
    process.env = originalEnv;
    
    if (server) {
      await server.close();
    }
  });

  test('should initialize server successfully', () => {
    expect(() => {
      server = new McpServer();
    }).not.toThrow();
  });

  test('should start server without errors', async () => {
    server = new McpServer();
    await expect(server.start()).resolves.not.toThrow();
  });

  test('should respond to MCP protocol handshake', async () => {
    server = new McpServer();
    await server.start();
    
    // Basic MCP protocol test
    const capabilities = server.getCapabilities();
    expect(capabilities).toBeDefined();
    expect(capabilities).toHaveProperty('tools');
  });

  test('should exit gracefully', async () => {
    server = new McpServer();
    await server.start();
    
    await expect(server.close()).resolves.not.toThrow();
  });
});