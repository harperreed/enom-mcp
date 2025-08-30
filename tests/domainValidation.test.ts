// ABOUTME: Test suite for domain validation utilities
// ABOUTME: Tests RFC compliance, TLD validation, and domain formatting

import { 
  validateDomainName,
  validateTLD,
  normalizeDomainName,
  getDomainParts,
  isSupportedTLD,
  SUPPORTED_TLD_LIST
} from '../src/utils/validation';

describe('Domain Validation Utilities', () => {
  describe('Domain Name Validation', () => {
    test('should validate correct domain names', () => {
      const validDomains = [
        'example.com',
        'subdomain.example.com',
        'test-domain.org',
        'domain123.net',
        'a.co',
        'very-long-domain-name-that-is-still-valid.com'
      ];

      validDomains.forEach(domain => {
        expect(validateDomainName(domain)).toBe(true);
      });
    });

    test('should reject invalid domain names', () => {
      const invalidDomains = [
        '',
        'domain',
        '.com',
        'domain.',
        'domain..com',
        '-domain.com',
        'domain-.com',
        'domain.c',
        'domain.toolongextension',
        'domain with spaces.com',
        'domain_with_underscores.com',
        'DOMAIN.COM', // should be lowercase
        '123.456.789.012' // IP addresses not allowed
      ];

      invalidDomains.forEach(domain => {
        expect(validateDomainName(domain)).toBe(false);
      });
    });

    test('should enforce RFC compliance rules', () => {
      // Domain too long (over 253 characters)
      const longDomain = 'a'.repeat(250) + '.com';
      expect(validateDomainName(longDomain)).toBe(false);

      // Label too long (over 63 characters)
      const longLabel = 'a'.repeat(64) + '.com';
      expect(validateDomainName(longLabel)).toBe(false);

      // Empty label
      expect(validateDomainName('example..com')).toBe(false);
    });
  });

  describe('TLD Validation', () => {
    test('should validate supported TLDs', () => {
      // Test all supported TLDs from the actual list
      SUPPORTED_TLD_LIST.forEach(tld => {
        expect(validateTLD(tld)).toBe(true);
        expect(isSupportedTLD(tld)).toBe(true);
      });
      
      // Verify we're testing the expected number of TLDs
      expect(SUPPORTED_TLD_LIST.length).toBe(20);
      
      // Verify key TLDs are included
      expect(SUPPORTED_TLD_LIST).toContain('com');
      expect(SUPPORTED_TLD_LIST).toContain('io');
      expect(SUPPORTED_TLD_LIST).toContain('co');
      expect(SUPPORTED_TLD_LIST).toContain('us');
    });

    test('should reject unsupported TLDs', () => {
      const unsupportedTLDs = ['xyz', 'club', 'shop', 'app'];
      
      unsupportedTLDs.forEach(tld => {
        expect(validateTLD(tld)).toBe(false);
        expect(isSupportedTLD(tld)).toBe(false);
      });
    });

    test('should handle case insensitive TLD validation', () => {
      expect(validateTLD('COM')).toBe(true);
      expect(validateTLD('Com')).toBe(true);
      expect(validateTLD('CoM')).toBe(true);
    });
  });

  describe('Domain Normalization', () => {
    test('should normalize domain names to lowercase', () => {
      expect(normalizeDomainName('EXAMPLE.COM')).toBe('example.com');
      expect(normalizeDomainName('Test-Domain.ORG')).toBe('test-domain.org');
      expect(normalizeDomainName('MixedCase.Net')).toBe('mixedcase.net');
    });

    test('should trim whitespace', () => {
      expect(normalizeDomainName('  example.com  ')).toBe('example.com');
      expect(normalizeDomainName('\texample.com\n')).toBe('example.com');
    });

    test('should handle empty or invalid input', () => {
      expect(normalizeDomainName('')).toBe('');
      expect(normalizeDomainName('   ')).toBe('');
    });
  });

  describe('Domain Parts Extraction', () => {
    test('should extract domain and TLD correctly', () => {
      const result = getDomainParts('example.com');
      expect(result).toEqual({
        domain: 'example',
        tld: 'com',
        subdomain: null
      });
    });

    test('should handle subdomains', () => {
      const result = getDomainParts('www.example.com');
      expect(result).toEqual({
        domain: 'example',
        tld: 'com',
        subdomain: 'www'
      });
    });

    test('should handle multiple subdomains', () => {
      const result = getDomainParts('mail.subdomain.example.com');
      expect(result).toEqual({
        domain: 'example',
        tld: 'com',
        subdomain: 'mail.subdomain'
      });
    });

    test('should handle edge cases', () => {
      expect(getDomainParts('')).toEqual({
        domain: '',
        tld: '',
        subdomain: null
      });

      expect(getDomainParts('single')).toEqual({
        domain: 'single',
        tld: '',
        subdomain: null
      });
    });
  });
});