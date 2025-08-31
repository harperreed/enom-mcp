// ABOUTME: DNS record management tool for MCP server with CRUD operations
// ABOUTME: Handles DNS record creation, reading, updating, and deletion with comprehensive validation

import { EnomClient } from '../api/client';
import { validateDomainName, normalizeDomainName, getDomainParts, isSupportedTLD } from '../utils/validation';
import { extractFieldValue } from '../utils/xmlParsing';
import { 
  ManageDnsRequest,
  DnsRecord,
  BatchDnsRecord,
  validateDnsRequest,
  buildEnomDnsRequest,
  normalizeDnsRecord
} from '../utils/dnsValidation';

export interface ManageDnsResponse {
  success: boolean;
  action: string;
  record: DnsRecord | DnsRecord[] | BatchOperationResult[];
  message: string;
}

export interface BatchOperationResult {
  success: boolean;
  action: string;
  record: DnsRecord;
  message: string;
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

export class ManageDnsTool {
  private enomClient: EnomClient;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'manage_dns',
      description: 'Manage DNS records with CRUD operations for all record types',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Domain name to manage DNS records for (e.g., example.com)'
          },
          action: {
            type: 'string',
            description: 'Action to perform on DNS records',
            enum: ['create', 'read', 'update', 'delete', 'batch']
          },
          record: {
            type: 'object',
            description: 'DNS record information for single operations',
            properties: {
              name: {
                type: 'string',
                description: 'Record name (e.g., @, www, mail)'
              },
              type: {
                type: 'string',
                description: 'DNS record type',
                enum: ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'PTR', 'SRV', 'SOA']
              },
              value: {
                type: 'string',
                description: 'Record value (IP address, domain name, etc.)'
              },
              ttl: {
                type: 'integer',
                description: 'TTL in seconds (300-86400, default: 3600)',
                minimum: 300,
                maximum: 86400
              },
              priority: {
                type: 'integer',
                description: 'Priority for MX/SRV records (0-65535)',
                minimum: 0,
                maximum: 65535
              },
              old_value: {
                type: 'string',
                description: 'Previous value for update operations'
              }
            },
            required: ['type']
          },
          records: {
            type: 'array',
            description: 'Array of DNS records for batch operations',
            items: {
              type: 'object',
              properties: {
                action: {
                  type: 'string',
                  enum: ['create', 'update', 'delete']
                },
                name: { type: 'string' },
                type: { type: 'string' },
                value: { type: 'string' },
                ttl: { type: 'integer' },
                priority: { type: 'integer' },
                old_value: { type: 'string' }
              },
              required: ['action', 'type']
            }
          }
        },
        required: ['domain', 'action']
      }
    };
  }

  async execute(params: ManageDnsRequest): Promise<ManageDnsResponse> {
    this.validateParameters(params);
    
    const request = params as ManageDnsRequest;
    const normalizedDomain = normalizeDomainName(request.domain);
    
    // Validate domain
    this.validateDomain(normalizedDomain);
    
    // Validate DNS request
    const requestErrors = validateDnsRequest(request);
    if (requestErrors.length > 0) {
      throw new Error(requestErrors[0]);
    }
    
    // Execute the appropriate action
    switch (request.action) {
      case 'create':
        return await this.createDnsRecord(normalizedDomain, request.record!);
      case 'read':
        return await this.readDnsRecords(normalizedDomain, request.record);
      case 'update':
        return await this.updateDnsRecord(normalizedDomain, request.record!);
      case 'delete':
        return await this.deleteDnsRecord(normalizedDomain, request.record!);
      case 'batch':
        return await this.batchDnsOperations(normalizedDomain, request.records!);
      default:
        throw new Error(`Unsupported action: ${request.action}`);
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
    
    if (!params.action) {
      throw new Error('Action is required');
    }
    
    if (typeof params.action !== 'string') {
      throw new Error('Action must be a string');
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

  private async createDnsRecord(domain: string, record: DnsRecord): Promise<ManageDnsResponse> {
    const normalizedRecord = normalizeDnsRecord(record);
    const requestParams = buildEnomDnsRequest(domain, 'create', normalizedRecord);
    
    const response = await this.enomClient.makeRequest('SetDNS', requestParams);
    this.validateApiResponse(response);
    
    return {
      success: true,
      action: 'create',
      record: normalizedRecord,
      message: 'DNS record created successfully'
    };
  }

  private async readDnsRecords(domain: string, filter?: DnsRecord): Promise<ManageDnsResponse> {
    const requestParams: Record<string, any> = {
      Domain: domain,
      Action: 'GET'
    };
    
    if (filter && filter.type) {
      requestParams.Type = filter.type.toUpperCase();
    }
    
    const response = await this.enomClient.makeRequest('GetDNS', requestParams);
    
    // For read operations, we can be more lenient with malformed responses
    let records: DnsRecord[] = [];
    if (response && response['interface-response']) {
      this.validateApiResponse(response);
      records = this.parseReadResponse(response);
    }
    
    return {
      success: true,
      action: 'read',
      record: records,
      message: `Retrieved ${records.length} DNS records`
    };
  }

  private async updateDnsRecord(domain: string, record: DnsRecord): Promise<ManageDnsResponse> {
    const normalizedRecord = normalizeDnsRecord(record);
    const requestParams = buildEnomDnsRequest(domain, 'update', normalizedRecord);
    
    const response = await this.enomClient.makeRequest('SetDNS', requestParams);
    this.validateApiResponse(response);
    
    return {
      success: true,
      action: 'update',
      record: normalizedRecord,
      message: 'DNS record updated successfully'
    };
  }

  private async deleteDnsRecord(domain: string, record: DnsRecord): Promise<ManageDnsResponse> {
    const normalizedRecord = normalizeDnsRecord(record);
    const requestParams = buildEnomDnsRequest(domain, 'delete', normalizedRecord);
    
    const response = await this.enomClient.makeRequest('SetDNS', requestParams);
    this.validateApiResponse(response);
    
    return {
      success: true,
      action: 'delete',
      record: normalizedRecord,
      message: 'DNS record deleted successfully'
    };
  }

  private async batchDnsOperations(domain: string, records: BatchDnsRecord[]): Promise<ManageDnsResponse> {
    const results: BatchOperationResult[] = [];
    
    for (const record of records) {
      try {
        let result: ManageDnsResponse;
        
        switch (record.action) {
          case 'create':
            result = await this.createDnsRecord(domain, record);
            break;
          case 'update':
            result = await this.updateDnsRecord(domain, record);
            break;
          case 'delete':
            result = await this.deleteDnsRecord(domain, record);
            break;
          default:
            throw new Error(`Invalid batch action: ${record.action}`);
        }
        
        // Extract the actual DNS record from the result
        let dnsRecord: DnsRecord;
        if (Array.isArray(result.record)) {
          // If it's an array, take the first element
          dnsRecord = result.record[0] as DnsRecord;
        } else {
          // If it's not an array, use it directly
          dnsRecord = result.record as DnsRecord;
        }
        
        results.push({
          success: result.success,
          action: result.action,
          record: dnsRecord,
          message: result.message
        });
      } catch (error) {
        results.push({
          success: false,
          action: record.action,
          record: record,
          message: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }
    
    const successCount = results.filter(r => r.success).length;
    const totalCount = results.length;
    
    return {
      success: successCount === totalCount,
      action: 'batch',
      record: results,
      message: `Batch operation completed: ${successCount}/${totalCount} successful`
    };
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

  private parseReadResponse(response: any): DnsRecord[] {
    const records: DnsRecord[] = [];
    
    if (!response || !response['interface-response']) {
      return records;
    }
    
    const interfaceResponse = response['interface-response'];
    const getDnsData = interfaceResponse['GetDNS'];
    
    if (!getDnsData || !Array.isArray(getDnsData) || getDnsData.length === 0) {
      return records;
    }
    
    const dnsData = getDnsData[0];
    if (!dnsData || typeof dnsData !== 'object') {
      return records;
    }
    
    const recordsArray = dnsData['records'];
    
    if (recordsArray && Array.isArray(recordsArray)) {
      for (const recordEntry of recordsArray) {
        if (!recordEntry || typeof recordEntry !== 'object') continue;
        
        const name = extractFieldValue(recordEntry, 'name');
        const type = extractFieldValue(recordEntry, 'type');
        const address = extractFieldValue(recordEntry, 'address');
        const ttlStr = extractFieldValue(recordEntry, 'ttl');
        const priorityStr = extractFieldValue(recordEntry, 'priority');
        
        if (name && type && address) {
          const record: DnsRecord = {
            name: name,
            type: type,
            value: address,
            ttl: 3600 // Default TTL
          };
          
          // Parse TTL
          if (ttlStr && ttlStr.trim() !== '') {
            const parsedTtl = parseInt(ttlStr.trim(), 10);
            if (!isNaN(parsedTtl) && parsedTtl > 0) {
              record.ttl = parsedTtl;
            }
          }
          
          // Parse priority for MX/SRV records
          if (priorityStr && priorityStr.trim() !== '') {
            const parsedPriority = parseInt(priorityStr.trim(), 10);
            if (!isNaN(parsedPriority) && parsedPriority >= 0) {
              record.priority = parsedPriority;
            }
          }
          
          records.push(record);
        }
      }
    }
    
    return records;
  }
}