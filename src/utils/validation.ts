// ABOUTME: Domain validation utilities for RFC compliance and TLD validation
// ABOUTME: Provides domain name validation, normalization, and parsing functions

// Supported TLDs list (commonly supported by Enom)
const SUPPORTED_TLDS = new Set([
  'com', 'net', 'org', 'info', 'biz', 'name', 'us', 'tv', 'cc', 'ws', 'me',
  'co', 'io', 'mobi', 'pro', 'tel', 'travel', 'jobs', 'cat', 'asia'
]);

// Export as array for easier consumption
export const SUPPORTED_TLD_LIST = Array.from(SUPPORTED_TLDS);

export interface DomainParts {
  domain: string;
  tld: string;
  subdomain: string | null;
}

export function validateDomainName(domain: string): boolean {
  if (!domain || typeof domain !== 'string') {
    return false;
  }

  // Must be lowercase for validation
  const original = domain;
  domain = domain.toLowerCase().trim();

  // Reject if it contains uppercase (not normalized)
  if (original !== domain) {
    return false;
  }

  // Check overall length (RFC 1035: max 253 characters)
  if (domain.length === 0 || domain.length > 253) {
    return false;
  }

  // Must contain at least one dot
  if (!domain.includes('.')) {
    return false;
  }

  // Cannot start or end with dot
  if (domain.startsWith('.') || domain.endsWith('.')) {
    return false;
  }

  // Cannot contain consecutive dots
  if (domain.includes('..')) {
    return false;
  }

  // Cannot contain consecutive hyphens
  if (domain.includes('--')) {
    return false;
  }

  // Cannot contain spaces or underscores
  if (domain.includes(' ') || domain.includes('_')) {
    return false;
  }

  // Check for IP address format (not allowed)
  const ipPattern = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  if (ipPattern.test(domain)) {
    return false;
  }

  // Split into labels
  const labels = domain.split('.');
  
  // Must have at least 2 labels
  if (labels.length < 2) {
    return false;
  }

  // Check each label
  for (const label of labels) {
    // Label cannot be empty
    if (label.length === 0) {
      return false;
    }
    
    // Label cannot be longer than 63 characters (RFC 1035)
    if (label.length > 63) {
      return false;
    }
    
    // Label cannot start or end with hyphen
    if (label.startsWith('-') || label.endsWith('-')) {
      return false;
    }

    // Label must contain only valid characters
    if (!/^[a-z0-9-]+$/.test(label)) {
      return false;
    }
  }

  // TLD must be at least 2 characters
  const tld = labels[labels.length - 1];
  if (tld.length < 2 || tld.length > 10) {
    return false;
  }

  // TLD cannot contain numbers or hyphens
  if (!/^[a-z]+$/.test(tld)) {
    return false;
  }

  return true;
}

export function validateTLD(tld: string): boolean {
  if (!tld || typeof tld !== 'string') {
    return false;
  }
  
  return SUPPORTED_TLDS.has(tld.toLowerCase());
}

export function isSupportedTLD(tld: string): boolean {
  return validateTLD(tld);
}

export function normalizeDomainName(domain: string): string {
  if (!domain || typeof domain !== 'string') {
    return '';
  }
  
  return domain.toLowerCase().trim();
}

export function getDomainParts(domain: string): DomainParts {
  if (!domain || typeof domain !== 'string') {
    return {
      domain: '',
      tld: '',
      subdomain: null
    };
  }

  const normalized = normalizeDomainName(domain);
  const parts = normalized.split('.');

  if (parts.length < 2) {
    return {
      domain: parts[0] || '',
      tld: '',
      subdomain: null
    };
  }

  const tld = parts[parts.length - 1];
  const domainName = parts[parts.length - 2];
  const subdomain = parts.length > 2 ? parts.slice(0, -2).join('.') : null;

  return {
    domain: domainName,
    tld: tld,
    subdomain: subdomain
  };
}