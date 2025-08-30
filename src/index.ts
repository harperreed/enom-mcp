// ABOUTME: Main entry point for the Enom MCP server application
// ABOUTME: Initializes and starts the MCP server with proper error handling

import { McpServer } from './server';
import { Config } from './config';

async function main() {
  let server: McpServer | null = null;
  
  try {
    // Initialize configuration first with clear error handling
    console.error('Loading configuration...');
    const config = new Config();
    
    console.error('Initializing MCP server...');
    server = new McpServer(config);
    
    // Handle graceful shutdown
    const shutdown = async () => {
      console.error('Shutting down server...');
      if (server) {
        await server.close();
      }
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    process.on('uncaughtException', (error) => {
      console.error('Uncaught exception:', error);
      shutdown();
    });

    console.error(`Starting Enom MCP Server (${config.getServerName()})...`);
    console.error(`Environment: ${config.isProduction() ? 'Production' : 'Test'}`);
    console.error(`API URL: ${config.getEnomApiUrl()}`);
    console.error(`Log Level: ${config.getLogLevel()}`);
    
    await server.start();
    console.error('Server started successfully and listening on stdio');

    // Server will now handle stdio communication
    // The process stays alive through the stdio transport

  } catch (error) {
    if (error instanceof Error) {
      console.error('Failed to start server:', error.message);
    } else {
      console.error('Failed to start server:', error);
    }
    
    if (server) {
      try {
        await server.close();
      } catch (closeError) {
        console.error('Error during cleanup:', closeError);
      }
    }
    
    process.exit(1);
  }
}

// Only run if this is the main module
if (require.main === module) {
  main().catch(console.error);
}

export { main };