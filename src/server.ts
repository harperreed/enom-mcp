// ABOUTME: Core MCP server implementation using the MCP SDK
// ABOUTME: Handles server initialization, startup, and protocol communication

import { Server } from '@modelcontextprotocol/sdk/server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { Config } from './config';

export class McpServer {
  private server: Server;
  private transport: StdioServerTransport | null = null;
  private config: Config;

  constructor(config?: Config) {
    this.config = config || new Config();
    
    this.server = new Server(
      {
        name: this.config.getServerName(),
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

  getConfig(): Config {
    return this.config;
  }
}