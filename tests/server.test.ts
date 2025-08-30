// ABOUTME: Test suite for the basic MCP server functionality
// ABOUTME: Tests server initialization, startup, and graceful shutdown

import { McpServer } from '../src/server';

describe('MCP Server', () => {
  let server: McpServer;

  afterEach(async () => {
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