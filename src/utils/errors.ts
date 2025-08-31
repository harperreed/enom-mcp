// ABOUTME: Standardized error handling utilities for consistent error messages across all tools
// ABOUTME: Provides error codes, sanitized messages, and structured error responses

export enum ErrorCode {
  // Validation Errors (4xx)
  INVALID_DOMAIN = 'INVALID_DOMAIN',
  INVALID_EMAIL = 'INVALID_EMAIL', 
  INVALID_PHONE = 'INVALID_PHONE',
  INVALID_PARAMETERS = 'INVALID_PARAMETERS',
  MISSING_REQUIRED_FIELD = 'MISSING_REQUIRED_FIELD',
  INVALID_PERIOD = 'INVALID_PERIOD',
  INVALID_DNS_RECORD = 'INVALID_DNS_RECORD',
  INVALID_NAMESERVER = 'INVALID_NAMESERVER',
  
  // Business Logic Errors (4xx)
  DOMAIN_NOT_AVAILABLE = 'DOMAIN_NOT_AVAILABLE',
  DOMAIN_NOT_FOUND = 'DOMAIN_NOT_FOUND',
  DOMAIN_ALREADY_REGISTERED = 'DOMAIN_ALREADY_REGISTERED',
  RENEWAL_NOT_ELIGIBLE = 'RENEWAL_NOT_ELIGIBLE',
  INSUFFICIENT_FUNDS = 'INSUFFICIENT_FUNDS',
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  
  // API/System Errors (5xx)
  API_ERROR = 'API_ERROR',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  QUEUE_FULL = 'QUEUE_FULL',
  TIMEOUT = 'TIMEOUT',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  INTERNAL_ERROR = 'INTERNAL_ERROR'
}

export interface StandardError {
  code: ErrorCode;
  message: string;
  details?: Record<string, any>;
  timestamp: string;
  tool?: string;
}

export class EnomMcpError extends Error {
  public readonly code: ErrorCode;
  public readonly details?: Record<string, any>;
  public readonly timestamp: string;
  public readonly tool?: string;

  constructor(code: ErrorCode, message: string, details?: Record<string, any>, tool?: string) {
    super(message);
    this.name = 'EnomMcpError';
    this.code = code;
    this.details = details;
    this.timestamp = new Date().toISOString();
    this.tool = tool;
  }

  toJSON(): StandardError {
    return {
      code: this.code,
      message: this.message,
      details: this.details,
      timestamp: this.timestamp,
      tool: this.tool
    };
  }
}

// Sanitize user input to prevent injection and information leakage
export function sanitizeInput(input: string, maxLength: number = 255): string {
  if (typeof input !== 'string') {
    return '';
  }

  return input
    .replace(/[<>\"'&]/g, '') // Remove potentially dangerous characters
    .replace(/[\x00-\x1F\x7F-\x9F]/g, '') // Remove control characters
    .trim()
    .substring(0, maxLength);
}

// Factory functions for common errors
export const ValidationErrors = {
  invalidDomain: (domain: string, tool?: string) => new EnomMcpError(
    ErrorCode.INVALID_DOMAIN,
    `Invalid domain name: ${sanitizeInput(domain, 50)}. Domain must be a valid format (e.g., example.com).`,
    { domain: sanitizeInput(domain, 50) },
    tool
  ),

  invalidEmail: (email: string, tool?: string) => new EnomMcpError(
    ErrorCode.INVALID_EMAIL,
    `Invalid email address: ${sanitizeInput(email, 50)}. Please provide a valid email format.`,
    { email: sanitizeInput(email, 50) },
    tool
  ),

  invalidPhone: (phone: string, tool?: string) => new EnomMcpError(
    ErrorCode.INVALID_PHONE,
    `Invalid phone number: ${sanitizeInput(phone, 20)}. Please provide a valid international format.`,
    { phone: sanitizeInput(phone, 20) },
    tool
  ),

  missingRequiredField: (field: string, tool?: string) => new EnomMcpError(
    ErrorCode.MISSING_REQUIRED_FIELD,
    `Missing required field: ${sanitizeInput(field, 30)}. This field is required for the operation.`,
    { field: sanitizeInput(field, 30) },
    tool
  ),

  invalidPeriod: (period: number, min: number, max: number, tool?: string) => new EnomMcpError(
    ErrorCode.INVALID_PERIOD,
    `Invalid period: ${period}. Period must be between ${min} and ${max} years.`,
    { period, min, max },
    tool
  ),

  invalidParameters: (message: string, tool?: string) => new EnomMcpError(
    ErrorCode.INVALID_PARAMETERS,
    `Invalid parameters: ${sanitizeInput(message, 100)}`,
    undefined,
    tool
  )
};

export const BusinessLogicErrors = {
  domainNotAvailable: (domain: string, tool?: string) => new EnomMcpError(
    ErrorCode.DOMAIN_NOT_AVAILABLE,
    `Domain ${sanitizeInput(domain, 50)} is not available for registration.`,
    { domain: sanitizeInput(domain, 50) },
    tool
  ),

  domainNotFound: (domain: string, tool?: string) => new EnomMcpError(
    ErrorCode.DOMAIN_NOT_FOUND,
    `Domain ${sanitizeInput(domain, 50)} was not found or you do not have permission to access it.`,
    { domain: sanitizeInput(domain, 50) },
    tool
  ),

  domainAlreadyRegistered: (domain: string, tool?: string) => new EnomMcpError(
    ErrorCode.DOMAIN_ALREADY_REGISTERED,
    `Domain ${sanitizeInput(domain, 50)} is already registered.`,
    { domain: sanitizeInput(domain, 50) },
    tool
  ),

  renewalNotEligible: (domain: string, reason: string, tool?: string) => new EnomMcpError(
    ErrorCode.RENEWAL_NOT_ELIGIBLE,
    `Domain ${sanitizeInput(domain, 50)} is not eligible for renewal: ${sanitizeInput(reason, 100)}`,
    { domain: sanitizeInput(domain, 50), reason: sanitizeInput(reason, 100) },
    tool
  ),

  permissionDenied: (operation: string, tool?: string) => new EnomMcpError(
    ErrorCode.PERMISSION_DENIED,
    `Permission denied for operation: ${sanitizeInput(operation, 50)}. Check your account permissions.`,
    { operation: sanitizeInput(operation, 50) },
    tool
  )
};

export const SystemErrors = {
  apiError: (message: string, tool?: string) => new EnomMcpError(
    ErrorCode.API_ERROR,
    `API error: ${sanitizeInput(message, 100)}. Please try again later.`,
    undefined,
    tool
  ),

  rateLimitExceeded: (retryAfter?: number, tool?: string) => new EnomMcpError(
    ErrorCode.RATE_LIMIT_EXCEEDED,
    `Rate limit exceeded. ${retryAfter ? `Please retry after ${retryAfter} seconds.` : 'Please try again later.'}`,
    { retryAfter },
    tool
  ),

  queueFull: (tool?: string) => new EnomMcpError(
    ErrorCode.QUEUE_FULL,
    'Request queue is full. Please try again later.',
    undefined,
    tool
  ),

  timeout: (operation: string, tool?: string) => new EnomMcpError(
    ErrorCode.TIMEOUT,
    `Operation timed out: ${sanitizeInput(operation, 50)}. Please try again.`,
    { operation: sanitizeInput(operation, 50) },
    tool
  ),

  serviceUnavailable: (service: string, tool?: string) => new EnomMcpError(
    ErrorCode.SERVICE_UNAVAILABLE,
    `Service temporarily unavailable: ${sanitizeInput(service, 50)}. Please try again later.`,
    { service: sanitizeInput(service, 50) },
    tool
  ),

  internalError: (tool?: string) => new EnomMcpError(
    ErrorCode.INTERNAL_ERROR,
    'An internal error occurred. Please contact support if the problem persists.',
    undefined,
    tool
  )
};

// Helper to convert any error to a standardized format
export function standardizeError(error: any, tool?: string): EnomMcpError {
  if (error instanceof EnomMcpError) {
    return error;
  }

  // Handle known error patterns
  if (error?.message?.includes('rate limit')) {
    return SystemErrors.rateLimitExceeded(undefined, tool);
  }

  if (error?.message?.includes('timeout')) {
    return SystemErrors.timeout('request', tool);
  }

  if (error?.message?.includes('Queue')) {
    return SystemErrors.queueFull(tool);
  }

  // Generic internal error for unknown errors
  return SystemErrors.internalError(tool);
}

// Logging helper that safely logs errors without exposing sensitive data
export function logError(error: EnomMcpError, context?: Record<string, any>): void {
  const logData = {
    code: error.code,
    message: error.message,
    tool: error.tool,
    timestamp: error.timestamp,
    context: context ? sanitizeLogContext(context) : undefined
  };

  console.error('MCP Error:', JSON.stringify(logData, null, 2));
}

function sanitizeLogContext(context: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {};
  
  for (const [key, value] of Object.entries(context)) {
    // Don't log sensitive fields
    if (key.toLowerCase().includes('password') || 
        key.toLowerCase().includes('token') ||
        key.toLowerCase().includes('secret')) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      sanitized[key] = sanitizeInput(value, 100);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}