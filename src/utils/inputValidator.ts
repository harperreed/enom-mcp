// ABOUTME: Enhanced input validation and sanitization system with security measures
// ABOUTME: Centralized validation that integrates with standardized error handling and logging

import { ValidationErrors, BusinessLogicErrors, sanitizeInput } from './errors';
import { validateDomainName, normalizeDomainName } from './validation';
import { validateContactInfo, normalizeContactInfo, validateNameservers, validateRegistrationPeriod, ContactInfo } from './contactValidation';
import { logger } from './logger';

export interface ValidationContext {
  tool: string;
  operation: string;
  clientId?: string;
  requestId?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  sanitized?: any;
  warnings: string[];
}

export class InputValidator {
  private static readonly MAX_STRING_LENGTH = 10000;
  private static readonly MAX_ARRAY_SIZE = 100;
  private static readonly MAX_OBJECT_DEPTH = 5;
  private static readonly SUSPICIOUS_PATTERNS = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript:/gi,
    /on\w+\s*=/gi,
    /vbscript:/gi,
    /data:text\/html/gi,
    /\\x[0-9a-fA-F]{2}/g,
    /[\x00-\x1F\x7F-\x9F]/g
  ];

  static validateAndSanitize(input: any, context: ValidationContext): ValidationResult {
    const result: ValidationResult = {
      valid: true,
      errors: [],
      warnings: []
    };

    try {
      // Basic security checks
      const securityResult = this.performSecurityChecks(input, context);
      result.errors.push(...securityResult.errors);
      result.warnings.push(...securityResult.warnings);

      if (securityResult.errors.length > 0) {
        result.valid = false;
        return result;
      }

      // Sanitize input
      result.sanitized = this.deepSanitizeInput(input, 0);

      // Validate based on context
      const validationResult = this.validateByContext(result.sanitized, context);
      result.errors.push(...validationResult.errors);
      result.warnings.push(...validationResult.warnings);

      if (validationResult.errors.length > 0) {
        result.valid = false;
      }

      // Log validation results
      this.logValidationResults(result, context);

      return result;

    } catch (error) {
      logger.errorFromException(error instanceof Error ? error : new Error(String(error)), {
        tool: context.tool,
        requestId: context.requestId,
        data: { operation: context.operation }
      });

      result.valid = false;
      result.errors.push('Internal validation error occurred');
      return result;
    }
  }

  private static performSecurityChecks(input: any, context: ValidationContext): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check for excessively deep object nesting
    if (this.getObjectDepth(input) > this.MAX_OBJECT_DEPTH) {
      errors.push('Input structure too deeply nested (possible DoS attempt)');
      logger.logSecurity('deep_nesting_detected', 'medium', {
        tool: context.tool,
        operation: context.operation,
        depth: this.getObjectDepth(input)
      });
    }

    // Check for excessively large inputs
    const inputSize = this.estimateInputSize(input);
    if (inputSize > this.MAX_STRING_LENGTH) {
      errors.push('Input too large (possible DoS attempt)');
      logger.logSecurity('large_input_detected', 'medium', {
        tool: context.tool,
        operation: context.operation,
        size: inputSize
      });
    }

    // Check for suspicious patterns
    const suspiciousContent = this.detectSuspiciousContent(input);
    if (suspiciousContent.length > 0) {
      errors.push('Input contains potentially malicious content');
      logger.logSecurity('malicious_content_detected', 'high', {
        tool: context.tool,
        operation: context.operation,
        patterns: suspiciousContent
      });
    }

    return { errors, warnings };
  }

  private static deepSanitizeInput(input: any, depth: number): any {
    if (depth > this.MAX_OBJECT_DEPTH) {
      return null;
    }

    if (input === null || input === undefined) {
      return input;
    }

    if (typeof input === 'string') {
      return sanitizeInput(input, this.MAX_STRING_LENGTH);
    }

    if (typeof input === 'number') {
      return isFinite(input) ? input : 0;
    }

    if (typeof input === 'boolean') {
      return input;
    }

    if (Array.isArray(input)) {
      if (input.length > this.MAX_ARRAY_SIZE) {
        return input.slice(0, this.MAX_ARRAY_SIZE).map(item => this.deepSanitizeInput(item, depth + 1));
      }
      return input.map(item => this.deepSanitizeInput(item, depth + 1));
    }

    if (typeof input === 'object') {
      const sanitized: Record<string, any> = {};
      let keyCount = 0;
      
      for (const [key, value] of Object.entries(input)) {
        if (keyCount >= this.MAX_ARRAY_SIZE) break;
        
        const sanitizedKey = sanitizeInput(key, 100);
        if (sanitizedKey) {
          sanitized[sanitizedKey] = this.deepSanitizeInput(value, depth + 1);
          keyCount++;
        }
      }
      
      return sanitized;
    }

    return null;
  }

  private static validateByContext(input: any, context: ValidationContext): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      switch (context.tool) {
        case 'check_domain':
          return this.validateCheckDomainInput(input);
        case 'get_domain_info':
          return this.validateDomainInfoInput(input);
        case 'register_domain':
          return this.validateRegisterDomainInput(input);
        case 'list_domains':
          return this.validateListDomainsInput(input);
        case 'manage_dns':
          return this.validateManageDnsInput(input);
        case 'update_nameservers':
          return this.validateUpdateNameserversInput(input);
        case 'renew_domain':
          return this.validateRenewDomainInput(input);
        default:
          warnings.push(`Unknown tool: ${context.tool}`);
      }
    } catch (error) {
      errors.push('Validation failed for tool-specific input');
    }

    return { errors, warnings };
  }

  private static validateCheckDomainInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
      return { errors, warnings };
    }

    if (typeof input.domain !== 'string') {
      errors.push(ValidationErrors.invalidParameters('Domain must be a string').message);
      return { errors, warnings };
    }

    const normalizedDomain = normalizeDomainName(input.domain);
    if (!validateDomainName(normalizedDomain)) {
      errors.push(ValidationErrors.invalidDomain(input.domain).message);
    }

    if (input.checkAlternatives !== undefined && typeof input.checkAlternatives !== 'boolean') {
      warnings.push('checkAlternatives should be a boolean, treating as false');
    }

    return { errors, warnings };
  }

  private static validateDomainInfoInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
      return { errors, warnings };
    }

    if (typeof input.domain !== 'string') {
      errors.push(ValidationErrors.invalidParameters('Domain must be a string').message);
      return { errors, warnings };
    }

    const normalizedDomain = normalizeDomainName(input.domain);
    if (!validateDomainName(normalizedDomain)) {
      errors.push(ValidationErrors.invalidDomain(input.domain).message);
    }

    return { errors, warnings };
  }

  private static validateRegisterDomainInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    // Validate domain
    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
    } else {
      const normalizedDomain = normalizeDomainName(input.domain);
      if (!validateDomainName(normalizedDomain)) {
        errors.push(ValidationErrors.invalidDomain(input.domain).message);
      }
    }

    // Validate registrant contact info
    if (!input.registrant) {
      errors.push(ValidationErrors.missingRequiredField('registrant').message);
    } else {
      const contactErrors = validateContactInfo(input.registrant);
      errors.push(...contactErrors);
    }

    // Validate optional parameters
    if (input.years !== undefined) {
      const yearErrors = validateRegistrationPeriod(input.years);
      errors.push(...yearErrors);
    }

    if (input.nameservers !== undefined) {
      const nsErrors = validateNameservers(input.nameservers);
      errors.push(...nsErrors);
    }

    return { errors, warnings };
  }

  private static validateListDomainsInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (input.page !== undefined) {
      if (typeof input.page !== 'number' || !Number.isInteger(input.page) || input.page < 1) {
        errors.push(ValidationErrors.invalidParameters('Page must be a positive integer').message);
      }
    }

    if (input.per_page !== undefined) {
      if (typeof input.per_page !== 'number' || !Number.isInteger(input.per_page) || input.per_page < 1 || input.per_page > 100) {
        errors.push(ValidationErrors.invalidParameters('Per page must be between 1 and 100').message);
      }
    }

    if (input.status !== undefined) {
      const validStatuses = ['active', 'expired', 'pending', 'suspended'];
      if (typeof input.status !== 'string' || !validStatuses.includes(input.status)) {
        errors.push(ValidationErrors.invalidParameters(`Status must be one of: ${validStatuses.join(', ')}`).message);
      }
    }

    return { errors, warnings };
  }

  private static validateManageDnsInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
    } else {
      const normalizedDomain = normalizeDomainName(input.domain);
      if (!validateDomainName(normalizedDomain)) {
        errors.push(ValidationErrors.invalidDomain(input.domain).message);
      }
    }

    if (!input.action) {
      errors.push(ValidationErrors.missingRequiredField('action').message);
    } else {
      const validActions = ['list', 'add', 'update', 'delete'];
      if (!validActions.includes(input.action)) {
        errors.push(ValidationErrors.invalidParameters(`Action must be one of: ${validActions.join(', ')}`).message);
      }
    }

    return { errors, warnings };
  }

  private static validateUpdateNameserversInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
    } else {
      const normalizedDomain = normalizeDomainName(input.domain);
      if (!validateDomainName(normalizedDomain)) {
        errors.push(ValidationErrors.invalidDomain(input.domain).message);
      }
    }

    if (!input.nameservers) {
      errors.push(ValidationErrors.missingRequiredField('nameservers').message);
    } else {
      const nsErrors = validateNameservers(input.nameservers);
      errors.push(...nsErrors);
    }

    return { errors, warnings };
  }

  private static validateRenewDomainInput(input: any): { errors: string[]; warnings: string[] } {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!input || typeof input !== 'object') {
      errors.push(ValidationErrors.invalidParameters('Parameters must be an object').message);
      return { errors, warnings };
    }

    if (!input.domain) {
      errors.push(ValidationErrors.missingRequiredField('domain').message);
    } else {
      const normalizedDomain = normalizeDomainName(input.domain);
      if (!validateDomainName(normalizedDomain)) {
        errors.push(ValidationErrors.invalidDomain(input.domain).message);
      }
    }

    if (input.period !== undefined) {
      const periodErrors = validateRegistrationPeriod(input.period);
      errors.push(...periodErrors);
    }

    return { errors, warnings };
  }

  private static getObjectDepth(obj: any, depth: number = 0, visited: WeakMap<object, number> = new WeakMap(), currentPath: object[] = []): number {
    if (depth > 10) return depth; // Prevent stack overflow
    
    if (obj === null || typeof obj !== 'object') {
      return depth;
    }

    // Check for circular references in current path
    if (currentPath.includes(obj)) {
      return depth; // Don't recurse into circular references in current path
    }
    
    // Check if we've seen this object before (shared reference, not circular)
    if (visited.has(obj)) {
      // We've processed this object before, return the cached depth calculation
      // This prevents infinite recursion on shared objects
      const cachedDepth = visited.get(obj)!;
      return Math.max(depth, cachedDepth);
    }
    
    currentPath.push(obj);
    let maxDepth = depth;

    if (Array.isArray(obj)) {
      for (const item of obj) {
        const itemDepth = this.getObjectDepth(item, depth + 1, visited, currentPath);
        maxDepth = Math.max(maxDepth, itemDepth);
      }
    } else {
      for (const value of Object.values(obj)) {
        const valueDepth = this.getObjectDepth(value, depth + 1, visited, currentPath);
        maxDepth = Math.max(maxDepth, valueDepth);
      }
    }

    // Cache the calculated depth for this object
    visited.set(obj, maxDepth);
    
    // Remove from current path
    currentPath.pop();
    return maxDepth;
  }

  private static estimateInputSize(input: any): number {
    if (input === null || input === undefined) return 0;
    if (typeof input === 'string') return input.length;
    if (typeof input === 'number' || typeof input === 'boolean') return 8;
    
    try {
      return JSON.stringify(input).length;
    } catch {
      return 0;
    }
  }

  private static detectSuspiciousContent(input: any): string[] {
    const suspiciousPatterns: string[] = [];
    const inputString = JSON.stringify(input).toLowerCase();

    for (const pattern of this.SUSPICIOUS_PATTERNS) {
      if (pattern.test && pattern.test(inputString)) {
        suspiciousPatterns.push(pattern.toString());
      }
    }

    return suspiciousPatterns;
  }

  private static logValidationResults(result: ValidationResult, context: ValidationContext): void {
    if (result.errors.length > 0) {
      logger.warn(`Input validation failed: ${context.tool}.${context.operation}`, {
        tool: context.tool,
        requestId: context.requestId,
        data: {
          operation: context.operation,
          errorCount: result.errors.length,
          warningCount: result.warnings.length,
          errors: result.errors.slice(0, 3) // Log first 3 errors to avoid spam
        }
      });
    } else if (result.warnings.length > 0) {
      logger.info(`Input validation warnings: ${context.tool}.${context.operation}`, {
        tool: context.tool,
        requestId: context.requestId,
        data: {
          operation: context.operation,
          warningCount: result.warnings.length,
          warnings: result.warnings.slice(0, 3)
        }
      });
    } else {
      logger.debug(`Input validation passed: ${context.tool}.${context.operation}`, {
        tool: context.tool,
        requestId: context.requestId,
        data: { operation: context.operation }
      });
    }
  }
}

// Helper function for easy validation in tools
export function validateToolInput(input: any, toolName: string, operation: string = 'execute', requestId?: string): ValidationResult {
  return InputValidator.validateAndSanitize(input, {
    tool: toolName,
    operation,
    requestId
  });
}