// ABOUTME: Core MCP server implementation using the MCP SDK
// ABOUTME: Handles server initialization, tool registration, and protocol communication

import { Server } from '@modelcontextprotocol/sdk/server';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { Config } from './config';
import { EnomClient } from './api/client';
import { CheckDomainTool } from './tools/checkDomain';
import { DomainInfoTool } from './tools/domainInfo';
import { RegisterDomainTool } from './tools/registerDomain';
import { ListDomainsTool } from './tools/listDomains';
import { ManageDnsTool } from './tools/manageDns';
import { UpdateNameserversTool } from './tools/updateNameservers';
import { RenewDomainTool } from './tools/renewDomain';

export class McpServer {
  private server: Server;
  private transport: StdioServerTransport | null = null;
  private config: Config;
  private enomClient: EnomClient;
  private checkDomainTool: CheckDomainTool;
  private domainInfoTool: DomainInfoTool;
  private registerDomainTool: RegisterDomainTool;
  private listDomainsTool: ListDomainsTool;
  private manageDnsTool: ManageDnsTool;
  private updateNameserversTool: UpdateNameserversTool;
  private renewDomainTool: RenewDomainTool;
  private serverRunning: boolean = false;

  constructor(config?: Config) {
    this.config = config || new Config();
    this.enomClient = new EnomClient(this.config);
    this.checkDomainTool = new CheckDomainTool(this.enomClient);
    this.domainInfoTool = new DomainInfoTool(this.enomClient);
    this.registerDomainTool = new RegisterDomainTool(this.enomClient);
    this.listDomainsTool = new ListDomainsTool(this.enomClient);
    this.manageDnsTool = new ManageDnsTool(this.enomClient);
    this.updateNameserversTool = new UpdateNameserversTool(this.enomClient);
    this.renewDomainTool = new RenewDomainTool(this.enomClient);
    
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

    this.setupToolHandlers();
  }

  private setupToolHandlers(): void {
    // Handle tool listing requests
    this.server.setRequestHandler(ListToolsRequestSchema, async () => {
      return {
        tools: [
          this.checkDomainTool.getDefinition(),
          this.domainInfoTool.getDefinition(),
          this.registerDomainTool.getDefinition(),
          this.listDomainsTool.getDefinition(),
          this.manageDnsTool.getDefinition(),
          this.updateNameserversTool.getDefinition(),
          this.renewDomainTool.getDefinition()
        ]
      };
    });

    // Handle tool execution requests
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;

      switch (name) {
        case 'check_domain':
          const checkResult = await this.checkDomainTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(checkResult, null, 2)
            }]
          };

        case 'get_domain_info':
          const infoResult = await this.domainInfoTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(infoResult, null, 2)
            }]
          };

        case 'register_domain':
          const registerResult = await this.registerDomainTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(registerResult, null, 2)
            }]
          };

        case 'list_domains':
          const listResult = await this.listDomainsTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(listResult, null, 2)
            }]
          };

        case 'manage_dns':
          const dnsResult = await this.manageDnsTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(dnsResult, null, 2)
            }]
          };

        case 'update_nameservers':
          const nameserversResult = await this.updateNameserversTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(nameserversResult, null, 2)
            }]
          };

        case 'renew_domain':
          const renewResult = await this.renewDomainTool.execute(args || {});
          return {
            content: [{
              type: 'text',
              text: JSON.stringify(renewResult, null, 2)
            }]
          };

        default:
          throw new Error(`Tool not found: ${name}`);
      }
    });
  }

  async start(): Promise<void> {
    if (this.serverRunning) {
      throw new Error('Server is already running');
    }

    this.transport = new StdioServerTransport();
    await this.server.connect(this.transport);
    this.serverRunning = true;
  }

  async close(): Promise<void> {
    if (this.transport) {
      await this.transport.close();
      this.transport = null;
    }
    this.serverRunning = false;
  }

  isRunning(): boolean {
    return this.serverRunning;
  }

  getConfig(): Config {
    return this.config;
  }

  // Methods for testing
  getRegisteredTools(): Array<{ name: string; description: string; inputSchema: any }> {
    return [
      this.checkDomainTool.getDefinition(),
      this.domainInfoTool.getDefinition(),
      this.registerDomainTool.getDefinition(),
      this.listDomainsTool.getDefinition(),
      this.manageDnsTool.getDefinition(),
      this.updateNameserversTool.getDefinition(),
      this.renewDomainTool.getDefinition()
    ];
  }

  async handleListTools(): Promise<{ tools: Array<{ name: string; description: string }> }> {
    return {
      tools: [
        this.checkDomainTool.getDefinition(),
        this.domainInfoTool.getDefinition(),
        this.registerDomainTool.getDefinition(),
        this.listDomainsTool.getDefinition(),
        this.manageDnsTool.getDefinition(),
        this.updateNameserversTool.getDefinition(),
        this.renewDomainTool.getDefinition()
      ]
    };
  }

  async handleCallTool(name: string, args: any): Promise<{ content: Array<{ type: string; text: string }> }> {
    switch (name) {
      case 'check_domain':
        const checkResult = await this.checkDomainTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(checkResult, null, 2)
          }]
        };

      case 'get_domain_info':
        const infoResult = await this.domainInfoTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(infoResult, null, 2)
          }]
        };

      case 'register_domain':
        const registerResult = await this.registerDomainTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(registerResult, null, 2)
          }]
        };

      case 'list_domains':
        const listResult = await this.listDomainsTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(listResult, null, 2)
          }]
        };

      case 'manage_dns':
        const dnsResult = await this.manageDnsTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(dnsResult, null, 2)
          }]
        };

      case 'update_nameservers':
        const nameserversResult = await this.updateNameserversTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(nameserversResult, null, 2)
          }]
        };

      case 'renew_domain':
        const renewResult = await this.renewDomainTool.execute(args || {});
        return {
          content: [{
            type: 'text',
            text: JSON.stringify(renewResult, null, 2)
          }]
        };

      default:
        throw new Error(`Tool not found: ${name}`);
    }
  }
}