// ABOUTME: Test suite for the basic MCP server functionality
// ABOUTME: Tests server initialization, startup, and graceful shutdown

import { McpServer } from '../src/server';
import { Config } from '../src/config';
import { EnomClient } from '../src/api/client';

// Mock dependencies
jest.mock('../src/api/client');
jest.mock('@modelcontextprotocol/sdk/server/stdio');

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

  test('should register tools correctly', async () => {
    server = new McpServer();
    await server.start();
    
    // Test tool registration
    const tools = server.getRegisteredTools();
    expect(tools).toBeDefined();
    expect(tools).toHaveLength(7);
    
    // Check for check_domain tool
    const checkDomainTool = tools.find(tool => tool.name === 'check_domain');
    expect(checkDomainTool).toMatchObject({
      name: 'check_domain',
      description: 'Check domain availability and get pricing information'
    });
    
    // Check for get_domain_info tool
    const domainInfoTool = tools.find(tool => tool.name === 'get_domain_info');
    expect(domainInfoTool).toMatchObject({
      name: 'get_domain_info',
      description: 'Get detailed information about a domain including status, dates, and configuration'
    });
    
    // Check for register_domain tool
    const registerDomainTool = tools.find(tool => tool.name === 'register_domain');
    expect(registerDomainTool).toMatchObject({
      name: 'register_domain',
      description: 'Register a new domain with complete contact information and configuration'
    });
    
    // Check for list_domains tool
    const listDomainsTool = tools.find(tool => tool.name === 'list_domains');
    expect(listDomainsTool).toMatchObject({
      name: 'list_domains',
      description: 'List domains with pagination and filtering options'
    });
    
    // Check for manage_dns tool
    const manageDnsTool = tools.find(tool => tool.name === 'manage_dns');
    expect(manageDnsTool).toMatchObject({
      name: 'manage_dns',
      description: 'Manage DNS records with CRUD operations for all record types'
    });
    
    // Check for update_nameservers tool
    const updateNameserversTool = tools.find(tool => tool.name === 'update_nameservers');
    expect(updateNameserversTool).toMatchObject({
      name: 'update_nameservers',
      description: 'Update nameservers for a domain with validation and rollback support'
    });

    // Check for renew_domain tool
    const renewDomainTool = tools.find(tool => tool.name === 'renew_domain');
    expect(renewDomainTool).toMatchObject({
      name: 'renew_domain',
      description: 'Renew a domain registration with pricing confirmation and auto-renewal management'
    });
  });

  test('should exit gracefully', async () => {
    server = new McpServer();
    await server.start();
    
    await expect(server.close()).resolves.not.toThrow();
  });
});