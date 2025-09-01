# Enom MCP Server 🌐

[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-43853D?style=flat&logo=node.js&logoColor=white)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-Model_Context_Protocol-blue)](https://modelcontextprotocol.io/)
[![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat&logo=docker&logoColor=white)](https://www.docker.com/)

A comprehensive **Model Context Protocol (MCP)** server for **Enom domain management** that enables AI assistants to perform domain operations through natural language interactions. Built with TypeScript/Node.js following test-driven development principles.

## 📋 Summary

This MCP server provides AI assistants with complete domain management capabilities through the Enom registrar API. It supports the full domain lifecycle including registration, DNS management, renewals, and monitoring - all with production-ready features like rate limiting, request queuing, comprehensive logging, and health monitoring.

**Core Features:**
- 🔍 **Domain Availability Checking** - Check if domains are available for registration
- 📋 **Domain Information Retrieval** - Get detailed domain status, dates, and configuration
- ✅ **Domain Registration** - Register domains with complete contact validation
- 📝 **Domain Listing** - List domains with pagination and filtering
- 🌐 **DNS Management** - Full CRUD operations for all DNS record types
- 🔧 **Nameserver Management** - Update and validate nameservers
- 🔄 **Domain Renewal** - Renew domains with pricing confirmation and auto-renewal
- 📊 **Production Features** - Rate limiting, performance monitoring, health checks
- 🔒 **Security** - Input validation, sanitization, and security logging

## 🚀 How to Use

### Prerequisites

- Node.js 18+
- Valid Enom reseller account credentials
- AI assistant that supports MCP (like Claude)

### Quick Setup

1. **Clone and Install**
   ```bash
   git clone https://github.com/harperreed/enom-mcp.git
   cd enom-mcp
   npm install
   ```

2. **Configure Environment**
   ```bash
   cp .env.example .env
   # Edit .env with your Enom credentials
   ```

3. **Build and Run**
   ```bash
   npm run build
   npm start
   ```

### Automated Setup

Use the included setup script for streamlined local development:

```bash
./deployment/local-setup.sh
```

This script will:
- Create `.env` from template if needed
- Install dependencies
- Build the TypeScript project
- Run tests to verify functionality
- Provide next steps guidance

### Docker Setup (Optional)

For containerized development:

```bash
# Production container
docker-compose up enom-mcp

# Development with live reload
docker-compose --profile dev up enom-mcp-dev

# Run tests in container
docker-compose --profile test up enom-mcp-test
```

### Environment Configuration

Required environment variables in `.env`:

```env
# Enom API Credentials (Required)
ENOM_UID=your_enom_username
ENOM_PW=your_enom_password

# API Environment
ENOM_API_URL=https://resellertest.enom.com/interface.asp  # Test
# ENOM_API_URL=https://reseller.enom.com/interface.asp    # Production

# Optional Settings
LOG_LEVEL=info
NODE_ENV=development
RATE_LIMIT_MAX_REQUESTS=100
RATE_LIMIT_WINDOW_MS=60000
```

### Using with Claude

Once running, configure the MCP server in your AI assistant. The server provides these tools:

- `check_domain` - Check domain availability and pricing
- `get_domain_info` - Get detailed domain information
- `register_domain` - Register new domains with contact info
- `list_domains` - List domains with filters and pagination
- `manage_dns` - Create, read, update, delete DNS records
- `update_nameservers` - Update domain nameservers
- `renew_domain` - Renew domain registrations with pricing

### Example Interactions

```
Human: "Check if mycompany.com is available"
Assistant: I'll check domain availability for mycompany.com...
[Uses check_domain tool]
