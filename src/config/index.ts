// ABOUTME: Comprehensive configuration management with schema validation
// ABOUTME: Handles environment variables, validation, and type safety using Zod

import { z } from 'zod';

// Schema for rate limiting configuration
const RateLimitSchema = z.object({
  maxRequests: z.number().positive('Rate limit max requests must be positive'),
  windowMs: z.number().positive('Rate limit window must be positive'),
});

// Main configuration schema
const ConfigSchema = z.object({
  ENOM_API_URL: z
    .string()
    .url('Invalid ENOM_API_URL format')
    .default('https://resellertest.enom.com/interface.asp'),
  ENOM_UID: z
    .string()
    .min(3, 'ENOM_UID must be at least 3 characters'),
  ENOM_PW: z
    .string()
    .min(6, 'ENOM_PW must be at least 6 characters'),
  ENOM_RESPONSETYPE: z
    .enum(['XML'], { 
      errorMap: () => ({ message: 'Invalid ENOM_RESPONSETYPE' }) 
    })
    .default('XML'),
  LOG_LEVEL: z
    .enum(['error', 'warn', 'info', 'debug'], {
      errorMap: () => ({ message: 'Invalid LOG_LEVEL' })
    })
    .default('info'),
  MCP_SERVER_NAME: z.string().default('enom-mcp'),
  RATE_LIMIT_MAX_REQUESTS: z
    .string()
    .default('100')
    .transform((val) => parseInt(val, 10))
    .pipe(z.number().positive('Rate limit max requests must be positive')),
  RATE_LIMIT_WINDOW_MS: z
    .string()
    .default('60000')
    .transform((val) => parseInt(val, 10))
    .pipe(z.number().positive('Rate limit window must be positive')),
});

type ConfigType = z.infer<typeof ConfigSchema>;
type RateLimitType = z.infer<typeof RateLimitSchema>;

export class Config {
  private config: ConfigType;

  constructor() {
    try {
      // Check for required fields first
      if (process.env.ENOM_UID === undefined) {
        throw new Error('ENOM_UID is required');
      }
      if (process.env.ENOM_PW === undefined) {
        throw new Error('ENOM_PW is required');
      }

      // Check for empty strings
      if (process.env.ENOM_UID === '') {
        throw new Error('ENOM_UID cannot be empty');
      }
      if (process.env.ENOM_PW === '') {
        throw new Error('ENOM_PW cannot be empty');
      }

      // Parse and validate environment variables
      this.config = ConfigSchema.parse({
        ENOM_API_URL: process.env.ENOM_API_URL,
        ENOM_UID: process.env.ENOM_UID,
        ENOM_PW: process.env.ENOM_PW,
        ENOM_RESPONSETYPE: process.env.ENOM_RESPONSETYPE,
        LOG_LEVEL: process.env.LOG_LEVEL,
        MCP_SERVER_NAME: process.env.MCP_SERVER_NAME,
        RATE_LIMIT_MAX_REQUESTS: process.env.RATE_LIMIT_MAX_REQUESTS || '100',
        RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS || '60000',
      });

      // Additional validation for rate limits
      const rateLimits = {
        maxRequests: this.config.RATE_LIMIT_MAX_REQUESTS,
        windowMs: this.config.RATE_LIMIT_WINDOW_MS,
      };
      
      RateLimitSchema.parse(rateLimits);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const firstError = error.errors[0];
        throw new Error(firstError.message);
      }
      throw error;
    }
  }

  getEnomApiUrl(): string {
    return this.config.ENOM_API_URL;
  }

  getEnomUserId(): string {
    return this.config.ENOM_UID;
  }

  getEnomPassword(): string {
    return this.config.ENOM_PW;
  }

  getEnomResponseType(): string {
    return this.config.ENOM_RESPONSETYPE;
  }

  getLogLevel(): string {
    return this.config.LOG_LEVEL;
  }

  getServerName(): string {
    return this.config.MCP_SERVER_NAME;
  }

  getRateLimits(): RateLimitType {
    return {
      maxRequests: this.config.RATE_LIMIT_MAX_REQUESTS,
      windowMs: this.config.RATE_LIMIT_WINDOW_MS,
    };
  }

  isProduction(): boolean {
    return this.config.ENOM_API_URL.includes('reseller.enom.com');
  }
}