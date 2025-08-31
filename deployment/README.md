# Enom MCP Server Local Setup Guide

This directory contains setup configurations for local development and usage of the Enom MCP Server.

## About MCP Servers

MCP (Model Context Protocol) servers are designed to run locally and communicate with AI assistants like Claude via stdio (standard input/output). They are not web services and don't require complex deployment infrastructure.

## Quick Start

1. **Run the setup script**:
   ```bash
   ./local-setup.sh
   ```

2. **Configure your environment**:
   ```bash
   # Edit .env with your Enom credentials
   nano ../.env
   ```

3. **Start the server**:
   ```bash
   cd ..
   npm start
   ```

## Development Setup

### Prerequisites
- Node.js 18+ 
- npm
- Valid Enom reseller account credentials

### Environment Configuration

Copy `.env.example` to `.env` and configure:

```bash
# Required: Your Enom reseller credentials
ENOM_UID=your_enom_username
ENOM_PW=your_enom_password

# API endpoint (test environment for development)
ENOM_API_URL=https://resellertest.enom.com/interface.asp

# Logging level for development
LOG_LEVEL=debug
NODE_ENV=development
```

### Running the Server

**Production mode:**
```bash
npm run build
npm start
```

**Development mode (with TypeScript compilation):**
```bash
npm run dev
```

**Running tests:**
```bash
npm test
npm run test:coverage
npm run test:watch
```

## Docker Setup (Optional)

For containerized development or consistent environments:

```bash
# Build container
docker build -t enom-mcp .

# Run with environment file
docker run --env-file .env enom-mcp
```

The included `docker-compose.yml` provides:
- **Production container** for deployment
- **Development container** with live reload
- **Test container** for running tests
- **Optional Redis** for caching
- **Optional Prometheus** for monitoring

```bash
# Run production container
docker-compose up enom-mcp

# Run development container with live reload
docker-compose --profile dev up enom-mcp-dev

# Run tests in container
docker-compose --profile test up enom-mcp-test
```

## Using with Claude

Once the MCP server is running, it can be configured to work with Claude or other AI assistants that support the Model Context Protocol.

### Example Usage

The server provides these tools:
- `check_domain` - Check domain availability
- `get_domain_info` - Get domain information
- `register_domain` - Register a new domain
- `list_domains` - List your domains
- `manage_dns` - Manage DNS records
- `update_nameservers` - Update domain nameservers
- `renew_domain` - Renew domain registration

### Logging and Monitoring

The server includes:
- **Structured logging** with configurable levels
- **Performance monitoring** for request timing
- **Security logging** for suspicious activity
- **Request/response tracking** with unique IDs

Logs are output to stdout/stderr in development and can be captured by your container runtime or process manager.

## Troubleshooting

### Common Issues

**Server won't start:**
```bash
# Check environment configuration
cat .env

# Check logs
npm run dev

# Verify credentials with Enom
curl "https://resellertest.enom.com/interface.asp?command=Check&Domain=test.com&UID=your_uid&PW=your_pw&ResponseType=XML"
```

**Tests failing:**
```bash
# Ensure test environment is set up
npm run test

# Check individual test output
npm run test -- --verbose
```

**Build issues:**
```bash
# Clean and rebuild
rm -rf dist node_modules
npm install
npm run build
```

## Development Tips

1. **Use test environment** during development (`resellertest.enom.com`)
2. **Enable debug logging** (`LOG_LEVEL=debug`)
3. **Run tests frequently** (`npm run test:watch`)
4. **Use development mode** for live reload (`npm run dev`)
5. **Monitor performance** with built-in metrics

## Production Considerations

For production usage:
1. Use production Enom API endpoint
2. Set `NODE_ENV=production`
3. Use `LOG_LEVEL=info` or `warn`
4. Ensure proper secret management for credentials
5. Monitor logs for security events
6. Set up log rotation if running long-term

## Security Notes

- Never commit actual credentials to version control
- Use test environment for development and testing
- Monitor security logs for suspicious activity
- Keep dependencies updated for security patches
- Use environment variables for all configuration