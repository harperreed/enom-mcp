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
import { PerformanceMonitor } from './production/performanceMonitor';
import { RateLimiter } from './production/rateLimiter';
import { RequestQueue } from './production/requestQueue';
import { HealthChecker } from './production/healthChecker';
import { validateToolInput } from './utils/inputValidator';
import { EnomMcpError, standardizeError, ErrorCode } from './utils/errors';
import { logger } from './utils/logger';
import { ResponseFormatter } from './utils/responseFormatter';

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
  
  // Production features
  private performanceMonitor: PerformanceMonitor;
  private rateLimiter: RateLimiter;
  private requestQueue: RequestQueue;
  private healthChecker: HealthChecker;

  constructor(config?: Config) {
    this.config = config || new Config();
    this.enomClient = new EnomClient(this.config);
    
    // Initialize production features with error handling
    try {
      this.performanceMonitor = new PerformanceMonitor();
      
      this.rateLimiter = new RateLimiter({
        globalLimit: 100, // 100 requests per minute
        perToolLimits: {
          'check_domain': 50,
          'get_domain_info': 30,
          'register_domain': 10,
          'list_domains': 20,
          'manage_dns': 25,
          'update_nameservers': 15,
          'renew_domain': 10
        },
        windowSizeMs: 60000 // 1 minute window
      }, this.performanceMonitor);
      
      this.requestQueue = new RequestQueue({
        maxQueueSize: 1000,
        maxConcurrent: 50,
        processingDelayMs: 10,
        priorityLevels: {
          'check_domain': 1,
          'get_domain_info': 1,
          'register_domain': 5,
          'list_domains': 1,
          'manage_dns': 3,
          'update_nameservers': 3,
          'renew_domain': 4
        },
        overflowStrategy: 'reject'
      }, this.performanceMonitor);
      
      this.healthChecker = new HealthChecker(
        this.performanceMonitor,
        this.enomClient,
        this.config
      );
    } catch (error) {
      console.error('Failed to initialize production features:', error);
      throw new Error(`Production features initialization failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    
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

    // Handle tool execution requests with production features
    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const clientId = 'mcp-client'; // In a real scenario, this would be extracted from request context
      
      // Execute with rate limiting, queuing, and performance monitoring
      return await this.executeToolWithProductionFeatures(name, args || {}, clientId);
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
    // Clean shutdown of production features
    await this.requestQueue.stop();
    this.rateLimiter.destroy();
    this.performanceMonitor.destroy();
    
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
    const clientId = 'test-client';
    return await this.executeToolWithProductionFeatures(name, args || {}, clientId);
  }

  private async executeToolWithProductionFeatures(name: string, args: any, clientId: string): Promise<{ content: Array<{ type: string; text: string }> }> {
    // Check rate limits
    const rateLimitResult = await this.rateLimiter.checkLimit(clientId, name);
    if (!rateLimitResult.allowed) {
      throw new Error(`Rate limit exceeded: ${rateLimitResult.reason}. Retry after ${rateLimitResult.retryAfter} seconds.`);
    }

    // Queue the request with appropriate priority
    const priority = this.requestQueue.getToolPriority(name);
    
    return await this.requestQueue.enqueue({
      id: `${name}-${Date.now()}-${Math.random()}`,
      toolName: name,
      execute: async () => {
        const requestId = this.performanceMonitor.startRequest(name);
        
        try {
          const result = await this.executeToolDirectly(name, args);
          this.performanceMonitor.endRequest(requestId, true);
          return result;
        } catch (error) {
          this.performanceMonitor.endRequest(requestId, false);
          this.performanceMonitor.recordError(name, 'execution_error', error instanceof Error ? error.message : String(error));
          throw error;
        }
      },
      priority,
      timestamp: Date.now()
    });
  }

  private async executeToolDirectly(name: string, args: any): Promise<{ content: Array<{ type: string; text: string }> }> {
    // Enhanced input validation and sanitization
    const requestId = `${name}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const startTime = Date.now();
    
    logger.logRequest(name, 'execute', args, requestId);
    
    const validationResult = validateToolInput(args, name, 'execute', requestId);
    if (!validationResult.valid) {
      const error = new EnomMcpError(
        ErrorCode.INVALID_PARAMETERS,
        validationResult.errors[0] || 'Invalid input parameters',
        { errors: validationResult.errors, warnings: validationResult.warnings },
        name
      );
      logger.errorFromException(error, { tool: name, requestId });
      return ResponseFormatter.error(error, 'INVALID_PARAMETERS', name, 'execute', requestId);
    }
    
    // Use sanitized input
    const sanitizedArgs = validationResult.sanitized || args;
    
    logger.debug('Input validation passed, executing tool', {
      tool: name,
      requestId,
      data: { warningCount: validationResult.warnings.length }
    });

    try {
    switch (name) {
      case 'check_domain':
        const checkResult = await this.checkDomainTool.execute(sanitizedArgs);
        return ResponseFormatter.success(checkResult, name, 'execute', requestId, startTime);

      case 'get_domain_info':
        const infoResult = await this.domainInfoTool.execute(sanitizedArgs);
        return ResponseFormatter.success(infoResult, name, 'execute', requestId, startTime);

      case 'register_domain':
        const registerResult = await this.registerDomainTool.execute(sanitizedArgs);
        return ResponseFormatter.success(registerResult, name, 'execute', requestId, startTime);

      case 'list_domains':
        const listResult = await this.listDomainsTool.execute(sanitizedArgs);
        return ResponseFormatter.success(listResult, name, 'execute', requestId, startTime);

      case 'manage_dns':
        const dnsResult = await this.manageDnsTool.execute(sanitizedArgs);
        return ResponseFormatter.success(dnsResult, name, 'execute', requestId, startTime);

      case 'update_nameservers':
        const nameserversResult = await this.updateNameserversTool.execute(sanitizedArgs);
        return ResponseFormatter.success(nameserversResult, name, 'execute', requestId, startTime);

      case 'renew_domain':
        const renewResult = await this.renewDomainTool.execute(sanitizedArgs);
        return ResponseFormatter.success(renewResult, name, 'execute', requestId, startTime);

      default:
        const unknownToolError = new EnomMcpError(
          ErrorCode.INVALID_PARAMETERS,
          `Tool not found: ${name}`,
          { availableTools: ['check_domain', 'get_domain_info', 'register_domain', 'list_domains', 'manage_dns', 'update_nameservers', 'renew_domain'] },
          name
        );
        logger.errorFromException(unknownToolError, { tool: name, requestId });
        return ResponseFormatter.error(unknownToolError, 'TOOL_NOT_FOUND', name, 'execute', requestId);
    }
    } catch (error) {
      const standardizedError = standardizeError(error, name);
      logger.errorFromException(standardizedError, { tool: name, requestId });
      return ResponseFormatter.error(standardizedError, standardizedError.code || 'INTERNAL_ERROR', name, 'execute', requestId);
    }
  }

  // Production feature accessors for monitoring
  getPerformanceMonitor(): PerformanceMonitor {
    return this.performanceMonitor;
  }

  getRateLimiter(): RateLimiter {
    return this.rateLimiter;
  }

  getRequestQueue(): RequestQueue {
    return this.requestQueue;
  }

  getHealthChecker(): HealthChecker {
    return this.healthChecker;
  }
}