// ABOUTME: Main entry point for the Enom MCP server application
// ABOUTME: Initializes and starts the MCP server with proper error handling

import { McpServer } from './server';
import { Config } from './config';

async function main() {
  try {
    const config = new Config();
    const server = new McpServer();
    
    // Handle graceful shutdown
    const shutdown = async () => {
      console.error('Shutting down server...');
      await server.close();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    console.error('Starting Enom MCP Server...');
    await server.start();
    console.error('Server started successfully');

    // Server will now handle stdio communication
    // The process stays alive through the stdio transport

  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Only run if this is the main module
if (require.main === module) {
  main().catch(console.error);
}

export { main };