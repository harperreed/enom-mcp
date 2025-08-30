# Enom MCP Server Specification

## 1. Overview

### Purpose
Create an MCP (Model Context Protocol) server that provides a standardized interface for AI assistants to interact with the Enom domain registrar API, enabling domain management operations through natural language interactions.

### Scope
The MCP server will expose Enom's core domain management capabilities as tools that can be called by AI assistants, with proper authentication, error handling, and response formatting.

## 2. Technical Architecture

### Technology Stack
- **Language**: TypeScript/Node.js (recommended) or Python
- **MCP SDK**: Official MCP SDK for chosen language
- **HTTP Client**: Axios (Node.js) or Requests (Python)
- **Environment Management**: dotenv for configuration
- **Logging**: Winston (Node.js) or Python logging module

### Server Type
- **Transport**: stdio (standard input/output)
- **Protocol**: JSON-RPC 2.0 (as per MCP specification)

## 3. Configuration

### Environment Variables
```env
ENOM_API_URL=https://resellertest.enom.com/interface.asp  # Test environment
# ENOM_API_URL=https://reseller.enom.com/interface.asp    # Production
ENOM_UID=your_username
ENOM_PW=your_password
ENOM_RESPONSETYPE=XML
MCP_SERVER_NAME=enom-mcp
LOG_LEVEL=info
```

### Configuration File Structure
```json
{
  "name": "enom-mcp",
  "version": "1.0.0",
  "description": "MCP server for Enom domain management",
  "timeout": 30000,
  "rateLimit": {
    "maxRequests": 100,
    "windowMs": 60000
  }
}
```

## 4. Core Tools Implementation

### 4.1 Domain Search/Check Availability
**Tool Name**: `check_domain`
**Description**: Check if a domain name is available for registration
**Parameters**:
- `domain` (string, required): Domain name to check (e.g., "example.com")
- `tlds` (array, optional): Additional TLDs to check (e.g., ["net", "org"])

**Returns**:
```json
{
  "available": boolean,
  "domain": string,
  "price": number,
  "premium": boolean,
  "alternatives": [
    {
      "domain": string,
      "available": boolean,
      "price": number
    }
  ]
}
```

### 4.2 Register Domain
**Tool Name**: `register_domain`
**Description**: Register a new domain name
**Parameters**:
- `domain` (string, required): Domain to register
- `years` (integer, required): Registration period (1-10)
- `auto_renew` (boolean, optional): Enable auto-renewal
- `privacy` (boolean, optional): Enable WHOIS privacy
- `nameservers` (array, optional): Custom nameservers
- `registrant` (object, required): Contact information
  - `first_name` (string)
  - `last_name` (string)
  - `email` (string)
  - `phone` (string)
  - `address` (string)
  - `city` (string)
  - `state` (string)
  - `postal_code` (string)
  - `country` (string)

**Returns**:
```json
{
  "success": boolean,
  "domain": string,
  "order_id": string,
  "expiration_date": string,
  "nameservers": array,
  "message": string
}
```

### 4.3 Get Domain Info
**Tool Name**: `get_domain_info`
**Description**: Retrieve detailed information about a domain
**Parameters**:
- `domain` (string, required): Domain name

**Returns**:
```json
{
  "domain": string,
  "status": string,
  "created_date": string,
  "expiration_date": string,
  "auto_renew": boolean,
  "locked": boolean,
  "privacy": boolean,
  "nameservers": array,
  "registrant": object,
  "dns_records": array
}
```

### 4.4 Update Nameservers
**Tool Name**: `update_nameservers`
**Description**: Update domain nameservers
**Parameters**:
- `domain` (string, required): Domain name
- `nameservers` (array, required): Array of nameserver hostnames

**Returns**:
```json
{
  "success": boolean,
  "domain": string,
  "nameservers": array,
  "message": string
}
```

### 4.5 Manage DNS Records
**Tool Name**: `manage_dns`
**Description**: Add, update, or delete DNS records
**Parameters**:
- `domain` (string, required): Domain name
- `action` (string, required): "add", "update", or "delete"
- `record` (object, required):
  - `type` (string): A, AAAA, CNAME, MX, TXT, etc.
  - `name` (string): Subdomain or @ for root
  - `value` (string): Record value
  - `ttl` (integer, optional): Time to live
  - `priority` (integer, optional): For MX records

**Returns**:
```json
{
  "success": boolean,
  "action": string,
  "record": object,
  "message": string
}
```

### 4.6 Renew Domain
**Tool Name**: `renew_domain`
**Description**: Renew a domain registration
**Parameters**:
- `domain` (string, required): Domain to renew
- `years` (integer, required): Renewal period (1-10)

**Returns**:
```json
{
  "success": boolean,
  "domain": string,
  "new_expiration_date": string,
  "order_id": string,
  "message": string
}
```

### 4.7 List Domains
**Tool Name**: `list_domains`
**Description**: List all domains in the account
**Parameters**:
- `page` (integer, optional): Page number for pagination
- `per_page` (integer, optional): Results per page (max 100)
- `filter` (object, optional):
  - `status` (string): active, expired, pending
  - `expiring_days` (integer): Domains expiring within X days

**Returns**:
```json
{
  "domains": [
    {
      "domain": string,
      "status": string,
      "expiration_date": string,
      "auto_renew": boolean
    }
  ],
  "total": integer,
  "page": integer,
  "pages": integer
}
```

## 5. Error Handling

### Error Response Format
```json
{
  "error": {
    "code": string,
    "message": string,
    "details": object
  }
}
```

### Error Codes
- `AUTH_FAILED`: Authentication failure
- `DOMAIN_NOT_FOUND`: Domain doesn't exist
- `DOMAIN_NOT_AVAILABLE`: Domain is already registered
- `INVALID_PARAMS`: Invalid parameters provided
- `API_ERROR`: Enom API error
- `RATE_LIMIT`: Rate limit exceeded
- `TIMEOUT`: Request timeout

## 6. Security Requirements

### Authentication
- Store Enom credentials securely using environment variables
- Never log or expose credentials in responses
- Implement credential validation on server startup

### Input Validation
- Validate domain name format (RFC compliance)
- Sanitize all user inputs
- Validate TLDs against Enom's supported list
- Validate email addresses and phone numbers

### Rate Limiting
- Implement per-tool rate limiting
- Global rate limit of 100 requests per minute
- Return appropriate error messages when limits exceeded

## 7. Implementation Guidelines

### Project Structure
```
enom-mcp/
├── src/
│   ├── index.ts           # Main server entry point
│   ├── server.ts          # MCP server setup
│   ├── tools/             # Tool implementations
│   │   ├── domain.ts
│   │   ├── dns.ts
│   │   └── account.ts
│   ├── api/               # Enom API client
│   │   ├── client.ts
│   │   └── types.ts
│   ├── utils/             # Utilities
│   │   ├── validation.ts
│   │   └── formatting.ts
│   └── config/            # Configuration
│       └── index.ts
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

### API Client Implementation
```typescript
// Example structure for Enom API client
class EnomClient {
  constructor(config: EnomConfig)
  
  async makeRequest(command: string, params: object): Promise<any>
  
  // Domain operations
  async checkDomain(domain: string): Promise<DomainAvailability>
  async registerDomain(params: RegisterParams): Promise<RegisterResult>
  async getDomainInfo(domain: string): Promise<DomainInfo>
  
  // DNS operations
  async getDNSRecords(domain: string): Promise<DNSRecord[]>
  async setDNSRecord(params: DNSParams): Promise<boolean>
  
  // Helper methods
  private parseXMLResponse(xml: string): object
  private handleError(error: any): never
}
```

## 8. Testing Requirements

### Unit Tests
- Test each tool function independently
- Mock Enom API responses
- Test error handling scenarios
- Validate input sanitization

### Integration Tests
- Test actual Enom API integration (using test environment)
- Test MCP protocol compliance
- Test rate limiting behavior

### Test Coverage
- Minimum 80% code coverage
- All error paths must be tested
- All tools must have integration tests

## 9. Documentation Requirements

### README Contents
- Installation instructions
- Configuration guide
- Tool usage examples
- Troubleshooting guide
- API limitations and known issues

### Code Documentation
- JSDoc/TypeDoc comments for all public methods
- Inline comments for complex logic
- Type definitions for all parameters and returns

## 10. Deployment Considerations

### Package Distribution
- Publish to npm registry as `@your-org/enom-mcp`
- Include compiled JavaScript (if TypeScript)
- Bundle type definitions

### MCP Registration
Create MCP configuration file for easy integration:
```json
{
  "mcpServers": {
    "enom": {
      "command": "node",
      "args": ["path/to/enom-mcp/dist/index.js"],
      "env": {
        "ENOM_UID": "${ENOM_UID}",
        "ENOM_PW": "${ENOM_PW}"
      }
    }
  }
}
```

## 11. Future Enhancements (Phase 2)

- Domain transfer operations
- Bulk domain operations
- Domain auction/marketplace integration
- Advanced DNS management (DNSSEC)
- Billing and invoice management
- Reseller account management
- Webhook support for domain events
- Caching layer for frequently accessed data

## 12. Success Criteria

- All core tools functioning with <2s response time
- 99% uptime when Enom API is available
- Comprehensive error messages for debugging
- Clean integration with MCP clients
- Passing all automated tests

## 13. Timeline Estimate

- **Week 1**: Setup, authentication, and basic domain check
- **Week 2**: Domain registration and info retrieval
- **Week 3**: DNS management tools
- **Week 4**: Testing, documentation, and deployment prep

## 14. Resources

- [Enom API Documentation](https://www.enom.com/api/docs/)
- [MCP Specification](https://modelcontextprotocol.io/docs)
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)

---

**Note**: This specification assumes familiarity with MCP protocol basics. The developer should review the official MCP documentation before implementation.
