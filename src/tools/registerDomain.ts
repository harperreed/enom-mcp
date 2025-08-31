// ABOUTME: Domain registration tool for MCP server with comprehensive validation  
// ABOUTME: Handles contact validation, registration parameters, and Enom API integration

import { EnomClient } from '../api/client';
import { validateDomainName, normalizeDomainName, getDomainParts, isSupportedTLD } from '../utils/validation';
import { validateContactInfo, validateNameservers, validateRegistrationPeriod, normalizeContactInfo, ContactInfo } from '../utils/contactValidation';

export interface RegisterDomainRequest {
  domain: string;
  registrant: ContactInfo;
  years?: number;
  nameservers?: string[];
  privacy?: boolean;
  auto_renew?: boolean;
}

export interface RegisterDomainResponse {
  success: boolean;
  domain: string;
  order_id: string;
  expiration_date: string;
  nameservers: string[];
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

export class RegisterDomainTool {
  private enomClient: EnomClient;

  constructor(enomClient: EnomClient) {
    this.enomClient = enomClient;
  }

  getDefinition(): ToolDefinition {
    return {
      name: 'register_domain',
      description: 'Register a new domain with complete contact information and configuration',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Domain name to register (e.g., example.com)'
          },
          registrant: {
            type: 'object',
            description: 'Registrant contact information',
            properties: {
              first_name: { type: 'string', description: 'First name' },
              last_name: { type: 'string', description: 'Last name' },
              organization: { type: 'string', description: 'Organization (optional)' },
              email: { type: 'string', description: 'Email address' },
              address: { type: 'string', description: 'Street address' },
              address2: { type: 'string', description: 'Address line 2 (optional)' },
              city: { type: 'string', description: 'City' },
              state: { type: 'string', description: 'State/Province (optional)' },
              postal_code: { type: 'string', description: 'Postal/ZIP code' },
              country: { type: 'string', description: 'ISO 3166-1 alpha-2 country code' },
              phone: { type: 'string', description: 'Phone number in international format' }
            },
            required: ['first_name', 'last_name', 'email', 'address', 'city', 'postal_code', 'country', 'phone']
          },
          years: {
            type: 'integer',
            description: 'Registration period in years (1-10, default: 1)',
            minimum: 1,
            maximum: 10
          },
          nameservers: {
            type: 'array',
            description: 'Custom nameservers (2-12 servers, optional)',
            items: { type: 'string' },
            minItems: 2,
            maxItems: 12
          },
          privacy: {
            type: 'boolean',
            description: 'Enable WHOIS privacy protection (default: false)'
          },
          auto_renew: {
            type: 'boolean',
            description: 'Enable automatic renewal (default: false)'
          }
        },
        required: ['domain', 'registrant']
      }
    };
  }

  async execute(params: any): Promise<RegisterDomainResponse> {
    this.validateParameters(params);
    
    const { domain: inputDomain, registrant, years = 1, nameservers, privacy = false, auto_renew = false } = params as RegisterDomainRequest;
    const normalizedDomain = normalizeDomainName(inputDomain);
    
    // Validate domain
    this.validateDomain(normalizedDomain);
    
    // Validate contact information
    this.validateRegistrant(registrant);
    
    // Validate optional parameters
    if (years !== undefined) {
      const yearErrors = validateRegistrationPeriod(years);
      if (yearErrors.length > 0) {
        throw new Error(yearErrors[0]);
      }
    }
    
    if (nameservers !== undefined) {
      const nsErrors = validateNameservers(nameservers);
      if (nsErrors.length > 0) {
        throw new Error(nsErrors[0]);
      }
    }
    
    // Check domain availability first
    await this.checkDomainAvailability(normalizedDomain);
    
    // Normalize contact information
    const normalizedContact = normalizeContactInfo(registrant);
    
    // Register the domain
    const registrationResult = await this.registerDomain(
      normalizedDomain, 
      normalizedContact, 
      years, 
      nameservers, 
      privacy, 
      auto_renew
    );
    
    return registrationResult;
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
    
    if (!params.registrant) {
      throw new Error('Registrant information is required');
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

  private validateRegistrant(registrant: any): void {
    const errors = validateContactInfo(registrant);
    if (errors.length > 0) {
      throw new Error(errors[0]);
    }
  }

  private async checkDomainAvailability(domain: string): Promise<void> {
    const response = await this.enomClient.makeRequest('Check', {
      Domain: domain
    });
    
    if (!response || !response['interface-response']) {
      throw new Error('Invalid response from domain availability check');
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
    
    // Check domain availability
    const commandResponse = interfaceResponse['CommandResponse'];
    if (!commandResponse || !Array.isArray(commandResponse) || commandResponse.length === 0) {
      throw new Error('No availability information returned');
    }
    
    const domainData = commandResponse[0]['Domain'];
    if (!domainData || !Array.isArray(domainData) || domainData.length === 0) {
      throw new Error('No domain data in availability check');
    }
    
    const rrpCode = domainData[0]['RRPCode'];
    if (!rrpCode || !Array.isArray(rrpCode) || rrpCode.length === 0) {
      throw new Error('No RRP code in availability check');
    }
    
    const code = rrpCode[0];
    if (code !== '210') { // 210 = available, 211 = taken
      throw new Error(`Domain ${domain} is not available`);
    }
  }

  private async registerDomain(
    domain: string, 
    contact: ContactInfo, 
    years: number, 
    nameservers?: string[], 
    privacy?: boolean, 
    autoRenew?: boolean
  ): Promise<RegisterDomainResponse> {
    
    const registrationParams: Record<string, any> = {
      Domain: domain,
      NumYears: years,
      
      // Registrant contact
      RegistrantFirstName: contact.first_name,
      RegistrantLastName: contact.last_name,
      RegistrantOrganizationName: contact.organization || '',
      RegistrantAddress1: contact.address,
      RegistrantAddress2: contact.address2 || '',
      RegistrantCity: contact.city,
      RegistrantStateProvince: contact.state || '',
      RegistrantPostalCode: contact.postal_code,
      RegistrantCountry: contact.country,
      RegistrantEmailAddress: contact.email,
      RegistrantPhone: contact.phone,
      
      // Admin contact (same as registrant for simplicity)
      AdminFirstName: contact.first_name,
      AdminLastName: contact.last_name,
      AdminOrganizationName: contact.organization || '',
      AdminAddress1: contact.address,
      AdminAddress2: contact.address2 || '',
      AdminCity: contact.city,
      AdminStateProvince: contact.state || '',
      AdminPostalCode: contact.postal_code,
      AdminCountry: contact.country,
      AdminEmailAddress: contact.email,
      AdminPhone: contact.phone,
      
      // Tech contact (same as registrant for simplicity)
      TechFirstName: contact.first_name,
      TechLastName: contact.last_name,
      TechOrganizationName: contact.organization || '',
      TechAddress1: contact.address,
      TechAddress2: contact.address2 || '',
      TechCity: contact.city,
      TechStateProvince: contact.state || '',
      TechPostalCode: contact.postal_code,
      TechCountry: contact.country,
      TechEmailAddress: contact.email,
      TechPhone: contact.phone,
      
      // Billing contact (same as registrant for simplicity)
      BillingFirstName: contact.first_name,
      BillingLastName: contact.last_name,
      BillingOrganizationName: contact.organization || '',
      BillingAddress1: contact.address,
      BillingAddress2: contact.address2 || '',
      BillingCity: contact.city,
      BillingStateProvince: contact.state || '',
      BillingPostalCode: contact.postal_code,
      BillingCountry: contact.country,
      BillingEmailAddress: contact.email,
      BillingPhone: contact.phone,
      
      // Options
      IDProtect: privacy ? 'Y' : 'N',
      Renew: autoRenew ? 'Y' : 'N'
    };
    
    // Add nameservers if provided
    if (nameservers && nameservers.length > 0) {
      nameservers.forEach((ns, index) => {
        registrationParams[`NS${index + 1}`] = ns;
      });
    }
    
    const response = await this.enomClient.makeRequest('Purchase', registrationParams);
    
    return this.parseRegistrationResponse(response, domain, nameservers);
  }

  private parseRegistrationResponse(response: any, expectedDomain: string, nameservers?: string[]): RegisterDomainResponse {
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
    
    // Parse registration result
    const registerDomain = interfaceResponse['RegisterDomain'];
    if (!registerDomain || !Array.isArray(registerDomain) || registerDomain.length === 0) {
      throw new Error('No registration information returned from API');
    }
    
    const registrationData = registerDomain[0];
    
    const domain = this.extractFieldValue(registrationData, 'domain');
    const orderId = this.extractFieldValue(registrationData, 'orderid');
    const expirationDate = this.extractFieldValue(registrationData, 'expiration');
    const success = this.extractFieldValue(registrationData, 'success');
    
    if (success !== 'true') {
      throw new Error('Domain registration failed');
    }
    
    return {
      success: true,
      domain: domain || expectedDomain,
      order_id: orderId || '',
      expiration_date: this.parseDate(expirationDate),
      nameservers: nameservers || [],
      message: 'Domain registered successfully'
    };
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

  private parseDate(dateString: string | null): string {
    if (!dateString || dateString.trim() === '') {
      // Return a default expiration date if none provided
      const defaultDate = new Date();
      defaultDate.setFullYear(defaultDate.getFullYear() + 1);
      return defaultDate.toISOString();
    }
    
    try {
      let normalizedDate = dateString.trim();
      normalizedDate = normalizedDate.replace(/\s+/g, ' ');
      
      if (normalizedDate.match(/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}$/)) {
        normalizedDate = normalizedDate.replace(' ', 'T') + '.000Z';
      }
      
      const date = new Date(normalizedDate);
      if (isNaN(date.getTime())) {
        // Return default if parsing fails
        const defaultDate = new Date();
        defaultDate.setFullYear(defaultDate.getFullYear() + 1);
        return defaultDate.toISOString();
      }
      
      return date.toISOString();
    } catch (error) {
      // Return default if parsing fails
      const defaultDate = new Date();
      defaultDate.setFullYear(defaultDate.getFullYear() + 1);
      return defaultDate.toISOString();
    }
  }
}