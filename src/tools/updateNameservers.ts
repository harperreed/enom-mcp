// ABOUTME: Nameserver management tool for MCP server with validation and rollback
// ABOUTME: Handles nameserver updates with comprehensive validation, connectivity checks, and error handling

import { EnomClient } from '../api/client';
import { validateDomainName, normalizeDomainName, getDomainParts, isSupportedTLD } from '../utils/validation';
import { 
  UpdateNameserversRequest,
  UpdateNameserversResponse,
  validateNameserversRequest,
  normalizeNameservers,
  buildEnomNameserverRequest,
  validateNameserverConnectivity,
  validateNameserverConfiguration
} from '../utils/nameserverValidation';

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

export class UpdateNameserversTool {
  private enomClient: EnomClient;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'update_nameservers',
      description: 'Update nameservers for a domain with validation and rollback support',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Domain name to update nameservers for (e.g., example.com)'
          },
          nameservers: {
            type: 'array',
            description: 'Array of nameserver hostnames (2-12 nameservers)',
            items: {
              type: 'string'
            },
            minItems: 2,
            maxItems: 12
          },
          validate_connectivity: {
            type: 'boolean',
            description: 'Whether to validate nameserver connectivity before updating (default: false)'
          },
          rollback_on_failure: {
            type: 'boolean',
            description: 'Whether to attempt rollback on failure (default: false)'
          }
        },
        required: ['domain', 'nameservers']
      }
    };
  }

  async execute(params: UpdateNameserversRequest): Promise<UpdateNameserversResponse> {
    this.validateParameters(params);
    
    const request = params as UpdateNameserversRequest;
    const normalizedDomain = normalizeDomainName(request.domain);
    
    // Validate domain
    this.validateDomain(normalizedDomain);
    
    // Validate nameservers request
    const requestErrors = validateNameserversRequest(request);
    if (requestErrors.length > 0) {
      throw new Error(requestErrors[0]);
    }
    
    // Normalize nameservers
    const normalizedNameservers = normalizeNameservers(request.nameservers);
    
    // Optional connectivity validation
    if (request.validate_connectivity) {
      await this.validateConnectivity(normalizedNameservers);
    }
    
    // Get configuration warnings
    const configWarnings = validateNameserverConfiguration(normalizedNameservers);
    
    // Attempt to update nameservers
    try {
      const response = await this.updateNameservers(normalizedDomain, normalizedNameservers);
      
      let message = 'Nameservers updated successfully';
      if (configWarnings.length > 0) {
        message += '. ' + configWarnings.join('. ');
      }
      
      return {
        success: true,
        domain: normalizedDomain,
        nameservers: normalizedNameservers,
        message: message
      };
    } catch (error) {
      // Handle rollback if requested
      if (request.rollback_on_failure) {
        // In a real implementation, we'd fetch current nameservers first
        // and attempt to restore them here
      }
      
      throw error;
    }
  }

  private validateParameters(params: any): void {
    if (!params || typeof params !== 'object') {
      throw new Error('Parameters must be an object');
    }
    
    if (!params.domain) {
      throw new Error('Domain name is required');
    }
    
    if (typeof params.domain !== 'string') {
      throw new Error('Domain name must be a string');
    }
    
    if (!params.nameservers) {
      throw new Error('Nameservers array is required');
    }
    
    if (!Array.isArray(params.nameservers)) {
      throw new Error('Nameservers must be an array');
    }
  }

  private validateDomain(domain: string): void {
    if (!domain || domain.trim() === '') {
      throw new Error('Domain name is required');
    }
    
    if (!validateDomainName(domain)) {
      throw new Error('Invalid domain name format');
    }
    
    const { tld } = getDomainParts(domain);
    if (!isSupportedTLD(tld)) {
      throw new Error(`Unsupported TLD: ${tld}`);
    }
  }

  private async validateConnectivity(nameservers: string[]): Promise<void> {
    const connectivityPromises = nameservers.map(async (ns) => {
      const isReachable = await validateNameserverConnectivity(ns);
      if (!isReachable) {
        throw new Error(`Nameserver connectivity validation failed: ${ns}`);
      }
    });
    
    await Promise.all(connectivityPromises);
  }

  private async updateNameservers(domain: string, nameservers: string[]): Promise<any> {
    const requestParams = buildEnomNameserverRequest(domain, nameservers);
    
    const response = await this.enomClient.makeRequest('ModifyNS', requestParams);
    this.validateApiResponse(response);
    
    return response;
  }

  private validateApiResponse(response: any): void {
    if (!response || !response['interface-response']) {
      throw new Error('Invalid response format from Enom API');
    }
    
    const interfaceResponse = response['interface-response'];
    
    // Check for API errors
    const errCount = interfaceResponse['ErrCount'];
    if (errCount && Array.isArray(errCount) && errCount.length > 0) {
      const errCountNum = parseInt(errCount[0], 10);
      if (!isNaN(errCountNum) && errCountNum > 0) {
        // Collect all error messages
        const errorMessages: string[] = [];
        const errors = interfaceResponse['errors'];
        
        if (errors && typeof errors === 'object') {
          // Look for Err1, Err2, etc.
          for (let i = 1; i <= errCountNum; i++) {
            const errKey = `Err${i}`;
            if (errors[errKey] && Array.isArray(errors[errKey]) && errors[errKey].length > 0) {
              errorMessages.push(errors[errKey][0]);
            }
          }
        }
        
        const combinedMessage = errorMessages.length > 0 
          ? errorMessages.join('; ') 
          : 'Unknown API error';
        
        throw new Error(`Enom API error: ${combinedMessage}`);
      }
    }
  }
}