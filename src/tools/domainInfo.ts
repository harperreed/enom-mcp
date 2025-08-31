// ABOUTME: Domain information retrieval tool for MCP server  
// ABOUTME: Handles complex domain data parsing, date formatting, and contact information extraction

import { EnomClient } from '../api/client';
import { validateDomainName, normalizeDomainName, getDomainParts, isSupportedTLD } from '../utils/validation';
import { extractFieldValue } from '../utils/xmlParsing';

export interface DomainInfoRequest {
  domain: string;
}

export interface DomainInfoResponse {
  domain: string;
  status: string;
  created_date: string | null;
  expiration_date: string | null;
  auto_renew: boolean;
  locked: boolean;
  privacy: boolean;
  nameservers: string[];
  registrant: RegistrantInfo;
  dns_records: DnsRecord[];
}

export interface RegistrantInfo {
  first_name: string | null;
  last_name: string | null;
  organization: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
}

export interface DnsRecord {
  name: string;
  type: string;
  value: string;
  ttl: number;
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

export class DomainInfoTool {
  private enomClient: EnomClient;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'get_domain_info',
      description: 'Get detailed information about a domain including status, dates, and configuration',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Domain name to get information for (e.g., example.com)'
          }
        },
        required: ['domain']
      }
    };
  }

  async execute(params: any): Promise<DomainInfoResponse> {
    this.validateParameters(params);
    
    const { domain: inputDomain } = params as DomainInfoRequest;
    const normalizedDomain = normalizeDomainName(inputDomain);
    
    this.validateDomain(normalizedDomain);
    
    // Make API request
    const response = await this.enomClient.makeRequest('GetDomainInfo', {
      Domain: normalizedDomain
    });
    
    // Parse and validate response
    const domainInfo = this.parseApiResponse(response, normalizedDomain);
    
    return domainInfo;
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

  private parseApiResponse(response: any, expectedDomain: string): DomainInfoResponse {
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
    if (!interfaceResponse['GetDomainInfo'] || !Array.isArray(interfaceResponse['GetDomainInfo'])) {
      throw new Error('No domain information returned from API');
    }
    
    const domainInfoList = interfaceResponse['GetDomainInfo'];
    if (domainInfoList.length === 0) {
      throw new Error('No domain information returned from API');
    }
    
    const domainData = domainInfoList[0];
    
    // Validate domainData is an object
    if (!domainData || typeof domainData !== 'object') {
      throw new Error('Invalid domain data format in API response');
    }
    
    const domain = extractFieldValue(domainData, 'domain');
    const status = extractFieldValue(domainData, 'status');
    const registrationDate = extractFieldValue(domainData, 'registration-date');
    const expirationDate = extractFieldValue(domainData, 'expiration-date');
    const autoRenew = extractFieldValue(domainData, 'auto-renew');
    const locked = extractFieldValue(domainData, 'lock');
    const privacy = extractFieldValue(domainData, 'private');
    
    return {
      domain: domain || expectedDomain,
      status: this.normalizeStatus(status),
      created_date: this.parseDate(registrationDate),
      expiration_date: this.parseDate(expirationDate),
      auto_renew: this.parseBoolean(autoRenew),
      locked: this.parseBoolean(locked),
      privacy: this.parseBoolean(privacy),
      nameservers: this.parseNameservers(domainData),
      registrant: this.parseRegistrantInfo(domainData),
      dns_records: this.parseDnsRecords(domainData)
    };
  }

  private normalizeStatus(status: string | null): string {
    if (!status) return 'unknown';
    
    const lowerStatus = status.toLowerCase();
    
    // Map common Enom status codes to standard statuses
    if (lowerStatus.includes('active') || lowerStatus.includes('clienttransferprohibited')) {
      return 'active';
    }
    if (lowerStatus.includes('expired')) {
      return 'expired';
    }
    if (lowerStatus.includes('pending')) {
      return 'pending';
    }
    if (lowerStatus.includes('suspended')) {
      return 'suspended';
    }
    
    return 'unknown';
  }

  private parseDate(dateString: string | null): string | null {
    if (!dateString || dateString.trim() === '') return null;
    
    try {
      // Enom typically returns dates in format: "2020-01-15 10:30:00"
      // Handle multiple spaces and normalize the format
      let normalizedDate = dateString.trim();
      
      // Replace multiple spaces with single space, then convert to ISO format
      normalizedDate = normalizedDate.replace(/\s+/g, ' ');
      
      // Convert "YYYY-MM-DD HH:MM:SS" to "YYYY-MM-DDTHH:MM:SS.000Z"
      if (normalizedDate.match(/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}$/)) {
        normalizedDate = normalizedDate.replace(' ', 'T') + '.000Z';
      }
      
      const date = new Date(normalizedDate);
      
      if (isNaN(date.getTime())) {
        return null;
      }
      
      return date.toISOString();
    } catch (error) {
      return null;
    }
  }

  private parseBoolean(value: string | null): boolean {
    if (!value) return false;
    return value === '1' || value.toLowerCase() === 'true';
  }

  private parseNameservers(domainData: any): string[] {
    const nameservers: string[] = [];
    
    const nsData = domainData['nameservers'];
    if (nsData && nsData['nameserver'] && Array.isArray(nsData['nameserver'])) {
      for (const ns of nsData['nameserver']) {
        if (ns && typeof ns === 'object' && ns['name'] && Array.isArray(ns['name'])) {
          const nsName = ns['name'][0];
          if (nsName && typeof nsName === 'string') {
            nameservers.push(nsName);
          }
        }
      }
    }
    
    return nameservers;
  }

  private parseRegistrantInfo(domainData: any): RegistrantInfo {
    const contacts = domainData['contacts'];
    const registrant = contacts && contacts['registrant'] ? contacts['registrant'] : {};
    
    const firstName = extractFieldValue(registrant, 'fname');
    const lastName = extractFieldValue(registrant, 'lname');
    const organization = extractFieldValue(registrant, 'org');
    const address1 = extractFieldValue(registrant, 'address');
    const address2 = extractFieldValue(registrant, 'address2');
    const city = extractFieldValue(registrant, 'city');
    const state = extractFieldValue(registrant, 'state');
    const postalCode = extractFieldValue(registrant, 'postalcode');
    const country = extractFieldValue(registrant, 'country');
    const phone = extractFieldValue(registrant, 'phone');
    const email = extractFieldValue(registrant, 'email');
    
    // Combine address lines if both exist
    let fullAddress = address1;
    if (address1 && address2) {
      fullAddress = `${address1}, ${address2}`;
    } else if (address2) {
      fullAddress = address2;
    }
    
    return {
      first_name: firstName,
      last_name: lastName,
      organization: organization,
      address: fullAddress,
      city: city,
      state: state,
      postal_code: postalCode,
      country: country,
      phone: phone,
      email: email
    };
  }

  private parseDnsRecords(domainData: any): DnsRecord[] {
    const dnsRecords: DnsRecord[] = [];
    
    const dnsData = domainData['dns-records'];
    if (dnsData && dnsData['record'] && Array.isArray(dnsData['record'])) {
      for (const record of dnsData['record']) {
        if (!record || typeof record !== 'object') continue;
        
        const name = extractFieldValue(record, 'name');
        const type = extractFieldValue(record, 'type');
        const address = extractFieldValue(record, 'address');
        const ttlStr = extractFieldValue(record, 'ttl');
        
        if (name && type && address) {
          let ttl = 300; // Default TTL
          
          if (ttlStr && ttlStr.trim() !== '') {
            const parsedTtl = parseInt(ttlStr.trim(), 10);
            if (!isNaN(parsedTtl) && parsedTtl > 0) {
              ttl = parsedTtl;
            }
          }
          
          dnsRecords.push({
            name: name,
            type: type,
            value: address,
            ttl: ttl
          });
        }
      }
    }
    
    return dnsRecords;
  }
}