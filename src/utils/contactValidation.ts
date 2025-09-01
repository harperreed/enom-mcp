// ABOUTME: Contact information validation utilities for domain registration
// ABOUTME: Handles email, phone, address, and country code validation

export interface ContactInfo {
  first_name: string;
  last_name: string;
  organization?: string;
  email: string;
  address: string;
  address2?: string;
  city: string;
  state?: string;
  postal_code: string;
  country: string;
  phone: string;
}

// ISO 3166-1 alpha-2 country codes supported by Enom
const VALID_COUNTRY_CODES = new Set([
  'US', 'CA', 'GB', 'AU', 'DE', 'FR', 'IT', 'ES', 'NL', 'BE',
  'CH', 'AT', 'SE', 'NO', 'DK', 'FI', 'IE', 'PT', 'GR', 'LU',
  'IS', 'LI', 'MT', 'CY', 'EE', 'LV', 'LT', 'PL', 'CZ', 'SK',
  'HU', 'SI', 'HR', 'BG', 'RO', 'JP', 'KR', 'SG', 'HK', 'TW',
  'IN', 'CN', 'TH', 'MY', 'PH', 'ID', 'VN', 'BR', 'MX', 'AR',
  'CL', 'CO', 'PE', 'VE', 'UY', 'PY', 'BO', 'EC', 'GY', 'SR',
  'FK', 'GF', 'ZA', 'EG', 'MA', 'TN', 'DZ', 'LY', 'SD', 'ET',
  'KE', 'UG', 'TZ', 'RW', 'BI', 'DJ', 'SO', 'ER', 'CF', 'TD',
  'CM', 'GQ', 'GA', 'ST', 'GW', 'SN', 'GM', 'GN', 'SL', 'LR',
  'CI', 'GH', 'TG', 'BJ', 'NE', 'BF', 'ML', 'MR', 'CV', 'MW',
  'ZM', 'ZW', 'BW', 'SZ', 'LS', 'MZ', 'MG', 'MU', 'SC', 'KM',
  'YT', 'RE', 'NA', 'AO', 'CD', 'CG', 'CM'
]);

export function validateContactInfo(contact: any): string[] {
  const errors: string[] = [];

  if (!contact || typeof contact !== 'object') {
    errors.push('Contact information must be an object');
    return errors;
  }

  // Required fields validation
  if (!contact.first_name || typeof contact.first_name !== 'string' || contact.first_name.trim() === '') {
    errors.push('First name is required');
  }

  if (!contact.last_name || typeof contact.last_name !== 'string' || contact.last_name.trim() === '') {
    errors.push('Last name is required');
  }

  if (!contact.email || typeof contact.email !== 'string' || contact.email.trim() === '') {
    errors.push('Email is required');
  } else if (!validateEmail(contact.email)) {
    errors.push('Invalid email format');
  }

  if (!contact.address || typeof contact.address !== 'string' || contact.address.trim() === '') {
    errors.push('Address is required');
  } else if (!validateAddressSecurity(contact.address)) {
    errors.push('Invalid address - contains potentially malicious content');
  }

  if (!contact.city || typeof contact.city !== 'string' || contact.city.trim() === '') {
    errors.push('City is required');
  }

  if (!contact.postal_code || typeof contact.postal_code !== 'string' || contact.postal_code.trim() === '') {
    errors.push('Postal code is required');
  } else if (contact.country && !validatePostalCode(contact.postal_code, contact.country)) {
    errors.push('Invalid postal code format for the specified country');
  }

  if (!contact.country || typeof contact.country !== 'string' || contact.country.trim() === '') {
    errors.push('Country is required');
  } else if (!validateCountryCode(contact.country)) {
    errors.push('Invalid country code');
  }

  if (!contact.phone || typeof contact.phone !== 'string' || contact.phone.trim() === '') {
    errors.push('Phone number is required');
  } else if (!validatePhoneNumber(contact.phone)) {
    errors.push('Invalid phone number format');
  }

  // Optional fields validation
  if (contact.organization !== undefined) {
    if (typeof contact.organization !== 'string' || contact.organization.length > 255) {
      errors.push('Organization name must be a string with max 255 characters');
    } else if (!validateAddressSecurity(contact.organization)) {
      errors.push('Invalid organization name - contains potentially malicious content');
    }
  }

  if (contact.address2 !== undefined && (typeof contact.address2 !== 'string' || contact.address2.length > 255)) {
    errors.push('Address line 2 must be a string with max 255 characters');
  }

  if (contact.state !== undefined && (typeof contact.state !== 'string' || contact.state.length > 50)) {
    errors.push('State must be a string with max 50 characters');
  }

  // Length validation for required fields
  if (contact.first_name && contact.first_name.length > 100) {
    errors.push('First name must be 100 characters or less');
  }

  if (contact.last_name && contact.last_name.length > 100) {
    errors.push('Last name must be 100 characters or less');
  }

  if (contact.email && contact.email.length > 255) {
    errors.push('Email must be 255 characters or less');
  }

  if (contact.address && contact.address.length > 255) {
    errors.push('Address must be 255 characters or less');
  }

  if (contact.city && contact.city.length > 100) {
    errors.push('City must be 100 characters or less');
  }

  if (contact.postal_code && contact.postal_code.length > 20) {
    errors.push('Postal code must be 20 characters or less');
  }

  if (contact.phone && contact.phone.length > 20) {
    errors.push('Phone number must be 20 characters or less');
  }

  return errors;
}

export function validateEmail(email: string): boolean {
  if (!email || typeof email !== 'string') {
    return false;
  }

  email = email.trim();

  // Length checks
  if (email.length > 254) return false; // RFC 5321 limit
  
  // Must contain exactly one @
  const atCount = (email.match(/@/g) || []).length;
  if (atCount !== 1) return false;

  const [localPart, domainPart] = email.split('@');
  
  // Local part validation
  if (!localPart || localPart.length === 0 || localPart.length > 64) return false;
  if (localPart.includes('..')) return false; // No consecutive dots
  if (localPart.startsWith('.') || localPart.endsWith('.')) return false;
  
  // Domain part validation  
  if (!domainPart || domainPart.length === 0 || domainPart.length > 253) return false;
  if (domainPart.includes('..')) return false; // No consecutive dots
  if (domainPart.startsWith('.') || domainPart.endsWith('.')) return false;
  if (domainPart.includes(' ')) return false; // No spaces
  
  // Must have at least one dot in domain and valid TLD
  const domainLabels = domainPart.split('.');
  if (domainLabels.length < 2) return false;
  
  const tld = domainLabels[domainLabels.length - 1];
  if (tld.length < 2 || tld.length > 63) return false;
  
  // Check if domain looks like IP address (not allowed)
  const ipPattern = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
  if (ipPattern.test(domainPart)) return false;

  // Basic format check
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

export function validatePhoneNumber(phone: string): boolean {
  if (!phone || typeof phone !== 'string') {
    return false;
  }

  phone = phone.trim();

  // Must start with +
  if (!phone.startsWith('+')) return false;

  // Must be in format +[country code].[number] - check before cleaning
  const parts = phone.split('.');
  if (parts.length !== 2) return false;
  
  const [countryWithPlus, nationalNumber] = parts;
  const countryCode = countryWithPlus.substring(1); // Remove +
  
  // Country code validation (1-3 digits)
  if (!countryCode || !/^\d{1,3}$/.test(countryCode)) return false;
  
  // National number validation (digits only, 4-15 digits)
  if (!nationalNumber || !/^\d{4,15}$/.test(nationalNumber)) return false;
  
  // Total length check
  if (phone.length < 8 || phone.length > 20) return false;
  
  return true;
}

export function validateCountryCode(country: string): boolean {
  if (!country || typeof country !== 'string') {
    return false;
  }

  return VALID_COUNTRY_CODES.has(country.toUpperCase());
}

export function normalizeContactInfo(contact: ContactInfo): ContactInfo {
  return {
    first_name: contact.first_name.trim(),
    last_name: contact.last_name.trim(),
    organization: contact.organization?.trim() || '',
    email: contact.email.trim().toLowerCase(),
    address: contact.address.trim(),
    address2: contact.address2?.trim() || '',
    city: contact.city.trim(),
    state: contact.state?.trim() || '',
    postal_code: contact.postal_code.trim(),
    country: contact.country.toUpperCase(),
    phone: contact.phone.replace(/[\s\.\-\(\)]/g, '') // Remove formatting
  };
}

export function validateNameservers(nameservers: string[]): string[] {
  const errors: string[] = [];

  if (!Array.isArray(nameservers)) {
    errors.push('Nameservers must be an array');
    return errors;
  }

  if (nameservers.length < 2) {
    errors.push('At least 2 nameservers are required');
  }

  if (nameservers.length > 12) {
    errors.push('Maximum 12 nameservers allowed');
  }

  const normalizedNs: string[] = [];
  
  for (const ns of nameservers) {
    if (typeof ns !== 'string' || ns.trim() === '') {
      errors.push('All nameservers must be non-empty strings');
      continue;
    }

    const trimmedNs = ns.trim();

    // Check for IP addresses (IPv4 and IPv6)
    const ipv4Regex = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
    const ipv6Regex = /^[0-9a-fA-F:]+$/;
    
    if (ipv4Regex.test(trimmedNs) || ipv6Regex.test(trimmedNs)) {
      errors.push(`Invalid nameserver format: ${ns} (IP addresses not allowed)`);
      continue;
    }

    // Check for invalid characters and format
    if (trimmedNs.includes('_') || 
        trimmedNs.includes(' ') ||
        trimmedNs.includes('@') ||
        trimmedNs.includes('#') ||
        trimmedNs.includes('/') ||
        trimmedNs.includes('..') ||
        trimmedNs.startsWith('.') ||
        trimmedNs.endsWith('.')) {
      errors.push(`Invalid nameserver format: ${ns}`);
      continue;
    }

    // Basic domain name validation for nameserver
    const nsRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    if (!nsRegex.test(trimmedNs)) {
      errors.push(`Invalid nameserver format: ${ns}`);
      continue;
    }

    // Normalize to lowercase for duplicate checking
    const normalizedName = trimmedNs.toLowerCase();
    if (normalizedNs.includes(normalizedName)) {
      errors.push(`Duplicate nameserver: ${ns}`);
    } else {
      normalizedNs.push(normalizedName);
    }
  }

  return errors;
}

export function validateRegistrationPeriod(years: number): string[] {
  const errors: string[] = [];

  if (typeof years !== 'number' || !Number.isInteger(years)) {
    errors.push('Registration period must be a whole number');
    return errors;
  }

  if (years < 1 || years > 10) {
    errors.push('Registration period must be between 1 and 10 years');
  }

  return errors;
}

export function validateAddressSecurity(text: string): boolean {
  if (!text || typeof text !== 'string') {
    return false;
  }

  // Check for potential security threats
  const maliciousPatterns = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript:/gi,
    /on\w+\s*=/gi,
    /\$\{.*\}/gi,
    /DROP\s+TABLE/gi,
    /INSERT\s+INTO/gi,
    /DELETE\s+FROM/gi,
    /SELECT\s+\*/gi,
    /\.\.\/.*passwd/gi,
    /\.\.\/.*etc/gi,
  ];

  for (const pattern of maliciousPatterns) {
    if (pattern.test(text)) {
      return false;
    }
  }

  return true;
}

export function validatePostalCode(postalCode: string, countryCode: string): boolean {
  if (!postalCode || !countryCode) {
    return false;
  }

  const postal = postalCode.trim();
  const country = countryCode.toUpperCase();

  const patterns: Record<string, RegExp> = {
    'US': /^\d{5}(-\d{4})?$/, // 12345 or 12345-6789
    'CA': /^[A-Z]\d[A-Z]\s?\d[A-Z]\d$/, // K1A 0A9 or K1A0A9
    'GB': /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/i, // SW1A 1AA
    'DE': /^\d{5}$/, // 10115
    'FR': /^\d{5}$/, // 75001
    'AU': /^\d{4}$/, // 2000
    'JP': /^\d{3}-\d{4}$/, // 100-0001
    'NL': /^\d{4}\s?[A-Z]{2}$/i, // 1234 AB
    'IT': /^\d{5}$/, // 00100
    'ES': /^\d{5}$/, // 28001
  };

  const pattern = patterns[country];
  if (!pattern) {
    // For countries without specific patterns, just check basic format
    return /^[A-Z0-9\s-]{3,10}$/i.test(postal);
  }

  return pattern.test(postal);
}