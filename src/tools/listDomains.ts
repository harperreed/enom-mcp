// ABOUTME: Domain listing tool for MCP server with pagination and filtering
// ABOUTME: Handles domain listing with status filters, expiration filters, and pagination

import { EnomClient } from '../api/client';
import { 
  ListingOptions, 
  DomainListItem, 
  PaginationInfo,
  validateListingParameters,
  normalizeListingOptions,
  buildEnomListRequest,
  calculatePagination,
  mapEnomStatusToStandard,
  parseDomainDate,
  parseBoolean
} from '../utils/listingValidation';

export interface ListDomainsRequest extends ListingOptions {}

export interface ListDomainsResponse extends PaginationInfo {
  domains: DomainListItem[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required?: string[];
  };
}

export class ListDomainsTool {
  private enomClient: EnomClient;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'list_domains',
      description: 'List domains with pagination and filtering options',
      inputSchema: {
        type: 'object',
        properties: {
          page: {
            type: 'integer',
            description: 'Page number (default: 1)',
            minimum: 1
          },
          per_page: {
            type: 'integer',
            description: 'Domains per page (default: 20, max: 100)',
            minimum: 1,
            maximum: 100
          },
          status: {
            type: 'string',
            description: 'Filter by domain status',
            enum: ['active', 'expired', 'pending']
          },
          expiring_days: {
            type: 'integer',
            description: 'Filter domains expiring within specified days',
            minimum: 1
          }
        }
      }
    };
  }

  async execute(params: any = {}): Promise<ListDomainsResponse> {
    this.validateParameters(params);
    
    const options = params as ListDomainsRequest;
    const normalizedOptions = normalizeListingOptions(options);
    
    // Build Enom API request parameters
    const requestParams = buildEnomListRequest(normalizedOptions);
    
    // Make API request
    const response = await this.enomClient.makeRequest('GetDomains', requestParams);
    
    // Parse and validate response
    const listResult = this.parseApiResponse(response);
    
    // Calculate pagination info
    const pagination = calculatePagination(
      normalizedOptions.page, 
      normalizedOptions.per_page, 
      listResult.total
    );
    
    return {
      domains: listResult.domains,
      total: pagination.total,
      page: pagination.page,
      pages: pagination.pages
    };
  }

  private validateParameters(params: any): void {
    if (!params) {
      return; // Empty params are allowed (use defaults)
    }
    
    if (typeof params !== 'object') {
      throw new Error('Parameters must be an object');
    }
    
    const errors = validateListingParameters(params);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
  }

  private parseApiResponse(response: any): { domains: DomainListItem[]; total: number } {
    if (!response || !response['interface-response']) {
      throw new Error('Invalid response format from Enom API');
    }
    
    const interfaceResponse = response['interface-response'];
    
    // Check for API errors
    const errCount = interfaceResponse['ErrCount'];
    if (errCount && Array.isArray(errCount) && errCount.length > 0) {
      const errCountNum = parseInt(errCount[0], 10);
      if (!isNaN(errCountNum) && errCountNum > 0) {
        const errorMessage = interfaceResponse['errors'] && interfaceResponse['errors']['Err1'] 
          ? interfaceResponse['errors']['Err1'][0] 
          : 'Unknown API error';
        throw new Error(`Enom API error: ${errorMessage}`);
      }
    }
    
    // Validate response structure
    if (!interfaceResponse['GetDomains'] || !Array.isArray(interfaceResponse['GetDomains'])) {
      throw new Error('No domain information returned from API');
    }
    
    const getDomainsList = interfaceResponse['GetDomains'];
    if (getDomainsList.length === 0) {
      return { domains: [], total: 0 };
    }
    
    const domainData = getDomainsList[0];
    
    // Extract total count
    const totalCount = this.extractFieldValue(domainData, 'Count');
    const total = totalCount ? parseInt(totalCount, 10) : 0;
    
    // Extract domains array
    const domainsArray = domainData['Domain'];
    const domains: DomainListItem[] = [];
    
    if (domainsArray && Array.isArray(domainsArray)) {
      for (const domainEntry of domainsArray) {
        if (!domainEntry || typeof domainEntry !== 'object') continue;
        
        const domain = this.extractFieldValue(domainEntry, 'Domain');
        const status = this.extractFieldValue(domainEntry, 'Status');
        const expiration = this.extractFieldValue(domainEntry, 'Expiration');
        const autoRenew = this.extractFieldValue(domainEntry, 'AutoRenew');
        
        if (domain) {
          domains.push({
            domain: domain,
            status: mapEnomStatusToStandard(status || ''),
            expiration_date: parseDomainDate(expiration),
            auto_renew: parseBoolean(autoRenew)
          });
        }
      }
    }
    
    return { domains, total };
  }

  private extractFieldValue(data: any, fieldName: string): string | null {
    const field = data[fieldName];
    if (field && Array.isArray(field) && field.length > 0) {
      const value = field[0];
      if (typeof value === 'string') {
        return value;
      }
      if (typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
      }
    }
    return null;
  }
}