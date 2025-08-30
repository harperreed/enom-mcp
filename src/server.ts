// ABOUTME: Core MCP server implementation using the MCP SDK
// ABOUTME: Handles server initialization, startup, and protocol communication

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

export class McpServer {
  private server: Server;
  private transport: StdioServerTransport | null = null;

  constructor() {
    this.server = new Server(
      {
        name: 'enom-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      }
    );
  }

  async start(): Promise<void> {
    // Basic server start - minimal implementation
    return Promise.resolve();
  }

  getCapabilities(): any {
    return {
      tools: {},
    };
  }

  async close(): Promise<void> {
    // Graceful shutdown
    if (this.transport) {
      this.transport.close();
    }
    return Promise.resolve();
  }
}