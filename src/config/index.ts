// ABOUTME: Configuration management for the MCP server
// ABOUTME: Handles environment variables and basic settings

export class Config {
  constructor() {
    // Basic initialization
  }

  getLogLevel(): string {
    return process.env.LOG_LEVEL || 'info';
  }
}