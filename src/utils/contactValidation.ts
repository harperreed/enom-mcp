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
  }

  if (!contact.city || typeof contact.city !== 'string' || contact.city.trim() === '') {
    errors.push('City is required');
  }

  if (!contact.postal_code || typeof contact.postal_code !== 'string' || contact.postal_code.trim() === '') {
    errors.push('Postal code is required');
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
  if (contact.organization !== undefined && (typeof contact.organization !== 'string' || contact.organization.length > 255)) {
    errors.push('Organization name must be a string with max 255 characters');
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

  // Basic email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email.trim());
}

export function validatePhoneNumber(phone: string): boolean {
  if (!phone || typeof phone !== 'string') {
    return false;
  }

  // Phone number should be in international format starting with +
  // Allow digits, spaces, dots, hyphens, and parentheses
  const phoneRegex = /^\+[1-9]\d{1,14}$/;
  const cleanPhone = phone.replace(/[\s\.\-\(\)]/g, '');
  
  return phoneRegex.test(cleanPhone);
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

  for (const ns of nameservers) {
    if (typeof ns !== 'string' || ns.trim() === '') {
      errors.push('All nameservers must be non-empty strings');
      continue;
    }

    // Basic domain name validation for nameserver
    const nsRegex = /^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(\.[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;
    if (!nsRegex.test(ns.trim())) {
      errors.push(`Invalid nameserver format: ${ns}`);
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