// ABOUTME: Domain availability checking tool for MCP server
// ABOUTME: Handles domain validation, API integration, and response formatting per specification

import { EnomClient } from '../api/client';
import { validateDomainName, normalizeDomainName, getDomainParts, isSupportedTLD, SUPPORTED_TLD_LIST } from '../utils/validation';
import { SystemErrors } from '../utils/errors';

export interface CheckDomainRequest {
  domain: string;
  checkAlternatives?: boolean;
}

export interface CheckDomainResponse {
  available: boolean;
  domain: string;
  price: number | null;
  alternatives: DomainAlternative[];
}

export interface DomainAlternative {
  domain: string;
  available: boolean;
  price: number | null;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, any>;
    required: string[];
  };
}

export class CheckDomainTool {
  private enomClient: EnomClient;
  private supportedTLDs = SUPPORTED_TLD_LIST;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'check_domain',
      description: 'Check domain availability and get pricing information',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Domain name to check (e.g., example.com)'
          },
          checkAlternatives: {
            type: 'boolean',
            description: 'Include alternative TLD suggestions',
            default: false
          }
        },
        required: ['domain']
      }
    };
  }

  async execute(params: any): Promise<CheckDomainResponse> {
    this.validateParameters(params);
    
    const { domain: inputDomain, checkAlternatives = false } = params as CheckDomainRequest;
    const normalizedDomain = normalizeDomainName(inputDomain);
    
    this.validateDomain(normalizedDomain);
    
    // Prepare domains to check
    const domainsToCheck = [normalizedDomain];
    
    if (checkAlternatives) {
      const alternatives = this.generateAlternativeDomains(normalizedDomain);
      domainsToCheck.push(...alternatives);
    }
    
    // Make API request
    const response = await this.enomClient.makeRequest('Check', {
      Domain: domainsToCheck.join(',')
    });
    
    // Parse and validate response
    const parsedResponse = this.parseApiResponse(response);
    
    // Find the primary domain result
    const primaryResult = parsedResponse.find(result => result.domain === normalizedDomain);
    if (!primaryResult) {
      throw new Error('No domain data returned from API');
    }
    
    // Build alternatives list
    const alternatives: DomainAlternative[] = parsedResponse
      .filter(result => result.domain !== normalizedDomain)
      .map(result => ({
        domain: result.domain,
        available: result.available,
        price: result.price
      }));
    
    return {
      available: primaryResult.available,
      domain: primaryResult.domain,
      price: primaryResult.price,
      alternatives
    };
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

  private generateAlternativeDomains(domain: string): string[] {
    const { domain: domainName } = getDomainParts(domain);
    const alternatives: string[] = [];
    
    for (const tld of this.supportedTLDs) {
      const alternativeDomain = `${domainName}.${tld}`;
      if (alternativeDomain !== domain) {
        alternatives.push(alternativeDomain);
      }
    }
    
    return alternatives;
  }

  private parseApiResponse(response: any): Array<{ domain: string; available: boolean; price: number | null }> {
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
        throw SystemErrors.apiError(errorMessage, 'check_domain');
      }
    }
    
    // Validate response structure
    if (!interfaceResponse['Domain'] || !Array.isArray(interfaceResponse['Domain'])) {
      throw new Error('No domain data returned from API');
    }
    
    const domains = interfaceResponse['Domain'];
    if (domains.length === 0) {
      throw new Error('No domain data returned from API');
    }
    
    return domains.map(domainData => {
      // Validate domainData is an object
      if (!domainData || typeof domainData !== 'object') {
        throw new Error('Invalid domain data format in API response');
      }
      
      const domainName = domainData['$']?.name;
      const status = domainData['_'];
      const priceStr = domainData['price'];
      
      if (!domainName || !status) {
        throw new Error('Invalid domain data format in API response');
      }
      
      // Status codes: 210 = available, 211 = taken, others may indicate errors or special states
      const available = status === '210';
      
      // Parse price if present
      let price: number | null = null;
      if (priceStr && Array.isArray(priceStr) && priceStr.length > 0) {
        const parsedPrice = parseFloat(priceStr[0]);
        if (!isNaN(parsedPrice)) {
          price = parsedPrice;
        }
      }
      
      return {
        domain: domainName,
        available,
        price
      };
    });
  }
}