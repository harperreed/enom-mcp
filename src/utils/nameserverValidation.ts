// ABOUTME: Nameserver validation utilities for nameserver management operations
// ABOUTME: Handles validation of nameserver formats, connectivity, and configuration constraints

export interface UpdateNameserversRequest {
  domain: string;
  nameservers: string[];
  validate_connectivity?: boolean;
  rollback_on_failure?: boolean;
}

export interface UpdateNameserversResponse {
  success: boolean;
  domain: string;
  nameservers: string[];
  message: string;
}

// Nameserver constraints
const MIN_NAMESERVERS = 2;
const MAX_NAMESERVERS = 12;
const MAX_NAMESERVER_LENGTH = 253;

export function validateNameserversRequest(request: UpdateNameserversRequest): string[] {
  const errors: string[] = [];

  // Validate domain
  if (!request.domain) {
    errors.push('Domain name is required');
    return errors; // Early return if no domain
  }

  if (typeof request.domain !== 'string') {
    errors.push('Domain name must be a string');
  }

  // Validate nameservers array
  if (!request.nameservers) {
    errors.push('Nameservers array is required');
    return errors; // Early return if no nameservers
  }

  if (!Array.isArray(request.nameservers)) {
    errors.push('Nameservers must be an array');
    return errors;
  }

  // Check nameserver count
  if (request.nameservers.length < MIN_NAMESERVERS || request.nameservers.length > MAX_NAMESERVERS) {
    errors.push(`Must provide between ${MIN_NAMESERVERS} and ${MAX_NAMESERVERS} nameservers`);
  }

  // Validate each nameserver
  const seenNameservers = new Set<string>();
  for (let i = 0; i < request.nameservers.length; i++) {
    const ns = request.nameservers[i];
    
    // Check if nameserver is valid
    const nsErrors = validateNameserver(ns, i + 1);
    errors.push(...nsErrors);

    // Check for duplicates (normalize to lowercase for comparison)
    if (typeof ns === 'string') {
      const normalized = ns.toLowerCase().trim();
      if (seenNameservers.has(normalized)) {
        errors.push(`Duplicate nameserver found: ${ns}`);
      }
      seenNameservers.add(normalized);
    }
  }

  return errors;
}

export function validateNameserver(nameserver: any, position?: number): string[] {
  const errors: string[] = [];
  const prefix = position ? `Nameserver ${position}` : 'Nameserver';

  // Basic type check
  if (!nameserver || typeof nameserver !== 'string') {
    errors.push(`${prefix} must be a non-empty string`);
    return errors;
  }

  const ns = nameserver.trim();
  
  // Check length
  if (ns.length === 0) {
    errors.push(`${prefix} cannot be empty`);
    return errors;
  }

  if (ns.length > MAX_NAMESERVER_LENGTH) {
    errors.push(`${prefix} exceeds maximum length of ${MAX_NAMESERVER_LENGTH} characters`);
  }

  // Basic format validation
  if (!isValidNameserverFormat(ns)) {
    errors.push(`Invalid nameserver format: ${nameserver}`);
  }

  return errors;
}

export function isValidNameserverFormat(nameserver: string): boolean {
  // Nameservers should be valid domain names, not IP addresses
  
  // Check for IP addresses (not allowed)
  const ipv4Regex = /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
  if (ipv4Regex.test(nameserver)) {
    return false;
  }

  // Basic domain name validation
  if (!nameserver || nameserver.length > MAX_NAMESERVER_LENGTH) {
    return false;
  }

  // Remove trailing dot if present
  const cleanNS = nameserver.endsWith('.') ? nameserver.slice(0, -1) : nameserver;
  
  // Must have at least one dot (to be a FQDN)
  if (!cleanNS.includes('.')) {
    return false;
  }

  // Basic domain format validation
  const domainRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?))*$/;
  if (!domainRegex.test(cleanNS)) {
    return false;
  }

  // Additional checks
  if (cleanNS.includes('..') || cleanNS.startsWith('-') || cleanNS.endsWith('-')) {
    return false;
  }

  return true;
}

export function normalizeNameservers(nameservers: string[]): string[] {
  return nameservers.map(ns => {
    if (typeof ns !== 'string') {
      throw new Error('All nameservers must be strings');
    }
    
    let normalized = ns.trim().toLowerCase();
    
    // Remove trailing dot if present
    if (normalized.endsWith('.')) {
      normalized = normalized.slice(0, -1);
    }
    
    return normalized;
  });
}

export function buildEnomNameserverRequest(domain: string, nameservers: string[]): Record<string, any> {
  // Note: Using Domain parameter directly - other tools use SLD/TLD separation
  // ModifyNS command may work differently than other Enom commands
  const request: Record<string, any> = {
    Domain: domain
  };

  // Add nameservers (Enom expects NS1, NS2, NS3, etc.)
  for (let i = 0; i < nameservers.length && i < MAX_NAMESERVERS; i++) {
    request[`NS${i + 1}`] = nameservers[i];
  }

  return request;
}

// Optional: DNS resolution testing for connectivity validation
export async function validateNameserverConnectivity(nameserver: string): Promise<boolean> {
  // This is a placeholder - in a real implementation, you'd want to:
  // 1. Perform DNS lookups to verify the nameserver responds
  // 2. Check if it's authoritative for common queries
  // 3. Validate response times
  
  // For now, we'll just do basic format validation
  return isValidNameserverFormat(nameserver);
}

export function validateNameserverConfiguration(nameservers: string[]): string[] {
  const errors: string[] = [];
  
  // Check for nameservers from the same provider (potential single point of failure)
  const domains = nameservers.map(ns => {
    const parts = ns.split('.');
    return parts.length >= 2 ? parts.slice(-2).join('.') : ns;
  });
  
  const uniqueDomains = new Set(domains);
  if (uniqueDomains.size === 1 && nameservers.length > 1) {
    errors.push('Warning: All nameservers appear to be from the same provider, which may create a single point of failure');
  }
  
  return errors;
}