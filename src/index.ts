// ABOUTME: Main entry point for the Enom MCP server application
// ABOUTME: Initializes and starts the MCP server with proper error handling

import { McpServer } from './server';
import { Config } from './config';

async function main() {
  try {
    const config = new Config();
    const server = new McpServer();
    
    console.log('Starting Enom MCP Server...');
    await server.start();
    console.log('Server started successfully');

    // Handle graceful shutdown
    process.on('SIGINT', async () => {
      console.log('Shutting down server...');
      await server.close();
      process.exit(0);
    });

    process.on('SIGTERM', async () => {
      console.log('Shutting down server...');
      await server.close();
      process.exit(0);
    });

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