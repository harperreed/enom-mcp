// ABOUTME: DNS record validation utilities for DNS management operations
// ABOUTME: Handles validation of DNS record types, IP addresses, domain names, and TTL values

export interface DnsRecord {
  name: string;
  type: string;
  value: string;
  ttl?: number;
  priority?: number;
  old_value?: string;
}

export interface BatchDnsRecord extends DnsRecord {
  action: string;
}

export interface ManageDnsRequest {
  domain: string;
  action: string;
  record?: DnsRecord;
  records?: BatchDnsRecord[];
}

// Supported DNS record types
const VALID_DNS_RECORD_TYPES = new Set([
  'A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'PTR', 'SRV', 'SOA'
]);

// Valid actions for DNS management
const VALID_DNS_ACTIONS = new Set([
  'create', 'read', 'update', 'delete', 'batch'
]);

// TTL constraints
const MIN_TTL = 300; // 5 minutes
const MAX_TTL = 86400; // 24 hours
const DEFAULT_TTL = 3600; // 1 hour

// Record types that require priority
const PRIORITY_RECORD_TYPES = new Set(['MX', 'SRV']);

export function validateDnsRequest(request: ManageDnsRequest): string[] {
  const errors: string[] = [];

  // Validate action
  if (!request.action) {
    errors.push('Action is required');
  } else if (!VALID_DNS_ACTIONS.has(request.action)) {
    errors.push('Invalid action. Must be one of: create, read, update, delete, batch');
  }

  // Validate domain (already validated by caller, but included for completeness)
  if (!request.domain) {
    errors.push('Domain name is required');
  }

  // Action-specific validation
  switch (request.action) {
    case 'create':
    case 'update':
    case 'delete':
      if (!request.record) {
        errors.push(`Record information is required for ${request.action} action`);
      } else {
        errors.push(...validateDnsRecord(request.record, request.action));
      }
      break;
    case 'batch':
      if (!request.records || !Array.isArray(request.records) || request.records.length === 0) {
        errors.push('Records array is required for batch action');
      } else {
        for (let i = 0; i < request.records.length; i++) {
          const recordErrors = validateBatchDnsRecord(request.records[i]);
          errors.push(...recordErrors.map(err => `Record ${i + 1}: ${err}`));
        }
      }
      break;
    case 'read':
      // Read can optionally have record for filtering
      if (request.record) {
        errors.push(...validateDnsRecord(request.record, 'read'));
      }
      break;
  }

  return errors;
}

export function validateDnsRecord(record: DnsRecord, action: string, existingRecords?: DnsRecord[]): string[] {
  const errors: string[] = [];

  // Basic field validation
  if (!record.type) {
    errors.push('DNS record type is required');
  } else if (!VALID_DNS_RECORD_TYPES.has(record.type.toUpperCase())) {
    errors.push('Invalid DNS record type. Supported types: ' + Array.from(VALID_DNS_RECORD_TYPES).join(', '));
  }

  if (action !== 'read') {
    if (!record.name && record.name !== '') {
      errors.push('DNS record name is required');
    }

    if (!record.value) {
      errors.push('DNS record value is required');
    }
  }

  // Type-specific validation
  if (record.type && record.value) {
    const typeValidationErrors = validateRecordTypeValue(record.type.toUpperCase(), record.value);
    errors.push(...typeValidationErrors);
  }

  // Priority validation
  if (record.type && PRIORITY_RECORD_TYPES.has(record.type.toUpperCase())) {
    if (action !== 'read' && (record.priority === undefined || record.priority === null)) {
      errors.push(`${record.type} record requires priority`);
    } else if (record.priority !== undefined && (typeof record.priority !== 'number' || record.priority < 0 || record.priority > 65535)) {
      errors.push('Priority must be a number between 0 and 65535');
    }
  }

  // TTL validation
  if (record.ttl !== undefined) {
    if (typeof record.ttl !== 'number' || !Number.isInteger(record.ttl)) {
      errors.push('TTL must be an integer');
    } else if (record.ttl < MIN_TTL || record.ttl > MAX_TTL) {
      errors.push(`TTL must be between ${MIN_TTL} and ${MAX_TTL} seconds`);
    }
  }

  // Update-specific validation
  if (action === 'update' && !record.old_value) {
    errors.push('Old value is required for update action');
  }

  // CNAME conflict validation (RFC 1034)
  if (record.type && record.name && action !== 'read' && existingRecords) {
    const normalizedName = record.name.toLowerCase();
    const recordType = record.type.toUpperCase();
    
    if (recordType === 'CNAME') {
      // CNAME records cannot coexist with other record types at the same name
      const conflictingRecords = existingRecords.filter(existing => 
        existing.name.toLowerCase() === normalizedName && 
        existing.type.toUpperCase() !== 'CNAME'
      );
      
      if (conflictingRecords.length > 0) {
        errors.push(`CNAME record cannot coexist with other record types at name '${record.name}'`);
      }
    } else {
      // Other record types cannot coexist with CNAME at the same name
      const conflictingCNAME = existingRecords.find(existing => 
        existing.name.toLowerCase() === normalizedName && 
        existing.type.toUpperCase() === 'CNAME'
      );
      
      if (conflictingCNAME) {
        errors.push(`Cannot add ${recordType} record at name '${record.name}' - CNAME record already exists`);
      }
    }
  }

  return errors;
}

export function validateBatchDnsRecord(record: BatchDnsRecord): string[] {
  const errors: string[] = [];

  if (!record.action) {
    errors.push('Action is required for batch record');
  } else if (!['create', 'update', 'delete'].includes(record.action)) {
    errors.push('Invalid batch action. Must be one of: create, update, delete');
  }

  // Validate as regular DNS record
  errors.push(...validateDnsRecord(record, record.action));

  return errors;
}

export function validateRecordTypeValue(type: string, value: string): string[] {
  const errors: string[] = [];

  switch (type.toUpperCase()) {
    case 'A':
      if (!isValidIPv4(value)) {
        errors.push('Invalid IPv4 address for A record');
      }
      break;
    case 'AAAA':
      if (!isValidIPv6(value)) {
        errors.push('Invalid IPv6 address for AAAA record');
      }
      break;
    case 'CNAME':
    case 'NS':
    case 'PTR':
      if (!isValidDomainName(value)) {
        errors.push(`Invalid domain name for ${type} record`);
      }
      break;
    case 'MX':
      if (!isValidDomainName(value)) {
        errors.push('Invalid domain name for MX record');
      }
      break;
    case 'TXT':
      // TXT records are quite flexible, just check for basic constraints
      if (value.length > 255) {
        errors.push('TXT record value must be 255 characters or less');
      }
      break;
    case 'SRV':
      // SRV records have format: weight port target (priority is handled separately)
      const srvParts = value.trim().split(/\s+/);
      if (srvParts.length !== 3) {
        errors.push('SRV record must have format: weight port target');
      } else {
        const [weight, port, target] = srvParts;
        
        // Validate weight (0-65535)
        const weightNum = parseInt(weight, 10);
        if (isNaN(weightNum) || weightNum < 0 || weightNum > 65535) {
          errors.push('SRV weight must be a number between 0 and 65535');
        }
        
        // Validate port (0-65535)
        const portNum = parseInt(port, 10);
        if (isNaN(portNum) || portNum < 0 || portNum > 65535) {
          errors.push('SRV port must be a number between 0 and 65535');
        }
        
        // Validate target domain
        if (!isValidDomainName(target)) {
          errors.push('Invalid target domain name for SRV record');
        }
      }
      break;
    case 'SOA':
      // SOA records are complex, basic validation for now
      if (!value.includes(' ')) {
        errors.push('SOA record requires multiple space-separated values');
      }
      break;
  }

  return errors;
}

export function isValidIPv4(ip: string): boolean {
  const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  return ipv4Regex.test(ip);
}

export function isValidIPv6(ip: string): boolean {
  // Use a more comprehensive IPv6 validation regex
  // This regex handles all IPv6 formats including compressed notation and embedded IPv4
  const ipv6Regex = /^(([0-9a-fA-F]{1,4}:){7,7}[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,7}:|([0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|([0-9a-fA-F]{1,4}:){1,5}(:[0-9a-fA-F]{1,4}){1,2}|([0-9a-fA-F]{1,4}:){1,4}(:[0-9a-fA-F]{1,4}){1,3}|([0-9a-fA-F]{1,4}:){1,3}(:[0-9a-fA-F]{1,4}){1,4}|([0-9a-fA-F]{1,4}:){1,2}(:[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:((:[0-9a-fA-F]{1,4}){1,6})|:((:[0-9a-fA-F]{1,4}){1,7}|:)|fe80:(:[0-9a-fA-F]{0,4}){0,4}%[0-9a-zA-Z]{1,}|::(ffff(:0{1,4}){0,1}:){0,1}((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])|([0-9a-fA-F]{1,4}:){1,4}:((25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9])\.){3,3}(25[0-5]|(2[0-4]|1{0,1}[0-9]){0,1}[0-9]))$/i;
  
  return ipv6Regex.test(ip);
}

export function isValidDomainName(domain: string): boolean {
  if (!domain || domain.length > 253) {
    return false;
  }
  
  // Remove trailing dot if present
  const cleanDomain = domain.endsWith('.') ? domain.slice(0, -1) : domain;
  
  // Basic domain name validation
  const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
  return domainRegex.test(cleanDomain);
}

export function normalizeDnsRecord(record: DnsRecord): DnsRecord {
  const normalized: DnsRecord = {
    name: record.name ? record.name.trim() : '@',
    type: record.type ? record.type.toUpperCase() : '',
    value: record.value ? record.value.trim() : '',
    ttl: record.ttl || DEFAULT_TTL
  };

  if (record.priority !== undefined) {
    normalized.priority = record.priority;
  }

  if (record.old_value !== undefined) {
    normalized.old_value = record.old_value.trim();
  }

  return normalized;
}

export function buildEnomDnsRequest(domain: string, action: string, record: DnsRecord): Record<string, any> {
  const normalized = normalizeDnsRecord(record);
  
  const request: Record<string, any> = {
    Domain: domain,
    Action: mapActionToEnom(action),
    Name: normalized.name,
    Type: normalized.type,
    Address: normalized.value
  };

  if (normalized.ttl && action !== 'delete') {
    request.TTL = normalized.ttl;
  }

  if (normalized.priority !== undefined) {
    request.Priority = normalized.priority;
  }

  if (action === 'update' && normalized.old_value) {
    request.OldAddress = normalized.old_value;
  }

  return request;
}

export function mapActionToEnom(action: string): string {
  switch (action.toLowerCase()) {
    case 'create':
      return 'ADD';
    case 'update':
      return 'MODIFY';
    case 'delete':
      return 'DELETE';
    case 'read':
      return 'GET';
    default:
      throw new Error(`Unknown action: ${action}`);
  }
}