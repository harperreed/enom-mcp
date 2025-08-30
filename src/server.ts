// ABOUTME: Core MCP server implementation using the MCP SDK
// ABOUTME: Handles server initialization, startup, and protocol communication

import { Server } from '@modelcontextprotocol/sdk/server/index';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio';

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
    this.transport = new StdioServerTransport();
    await this.server.connect(this.transport);
  }

  getCapabilities(): any {
    return {
      tools: {},
    };
  }

  async close(): Promise<void> {
    // Graceful shutdown
    if (this.transport) {
      await this.transport.close();
    }
  }
}