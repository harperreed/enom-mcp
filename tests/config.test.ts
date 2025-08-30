// ABOUTME: Comprehensive test suite for configuration management
// ABOUTME: Tests environment parsing, validation, and error handling

import { Config } from '../src/config';

describe('Configuration System', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };
    // Clear relevant env vars
    delete process.env.ENOM_API_URL;
    delete process.env.ENOM_UID;
    delete process.env.ENOM_PW;
    delete process.env.ENOM_RESPONSETYPE;
    delete process.env.LOG_LEVEL;
    delete process.env.MCP_SERVER_NAME;
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('Environment Variable Parsing', () => {
    test('should parse valid environment variables correctly', () => {
      process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_RESPONSETYPE = 'XML';
      process.env.LOG_LEVEL = 'debug';

      const config = new Config();
      
      expect(config.getEnomApiUrl()).toBe('https://resellertest.enom.com/interface.asp');
      expect(config.getEnomUserId()).toBe('testuser');
      expect(config.getEnomPassword()).toBe('testpass');
      expect(config.getEnomResponseType()).toBe('XML');
      expect(config.getLogLevel()).toBe('debug');
    });

    test('should apply default values when environment variables are missing', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';

      const config = new Config();
      
      expect(config.getLogLevel()).toBe('info');
      expect(config.getEnomResponseType()).toBe('XML');
      expect(config.getServerName()).toBe('enom-mcp');
    });
  });

  describe('Required Variables Validation', () => {
    test('should throw error when ENOM_UID is missing', () => {
      process.env.ENOM_PW = 'testpass';
      
      expect(() => new Config()).toThrow('ENOM_UID is required');
    });

    test('should throw error when ENOM_PW is missing', () => {
      process.env.ENOM_UID = 'testuser';
      
      expect(() => new Config()).toThrow('ENOM_PW is required');
    });

    test('should throw error when both credentials are missing', () => {
      expect(() => new Config()).toThrow('ENOM_UID is required');
    });
  });

  describe('Configuration Validation', () => {
    test('should reject invalid API URL format', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_API_URL = 'not-a-valid-url';

      expect(() => new Config()).toThrow('Invalid ENOM_API_URL format');
    });

    test('should reject invalid log level', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.LOG_LEVEL = 'invalid-level';

      expect(() => new Config()).toThrow('Invalid LOG_LEVEL');
    });

    test('should reject invalid response type', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_RESPONSETYPE = 'JSON';

      expect(() => new Config()).toThrow('Invalid ENOM_RESPONSETYPE');
    });
  });

  describe('Credential Format Validation', () => {
    test('should reject empty username', () => {
      process.env.ENOM_UID = '';
      process.env.ENOM_PW = 'testpass';

      expect(() => new Config()).toThrow('ENOM_UID cannot be empty');
    });

    test('should reject empty password', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = '';

      expect(() => new Config()).toThrow('ENOM_PW cannot be empty');
    });

    test('should reject username that is too short', () => {
      process.env.ENOM_UID = 'ab';
      process.env.ENOM_PW = 'testpass';

      expect(() => new Config()).toThrow('ENOM_UID must be at least 3 characters');
    });

    test('should reject password that is too short', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = '123';

      expect(() => new Config()).toThrow('ENOM_PW must be at least 6 characters');
    });
  });

  describe('Rate Limiting Configuration', () => {
    test('should provide default rate limiting settings', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';

      const config = new Config();
      const rateLimits = config.getRateLimits();
      
      expect(rateLimits.maxRequests).toBe(100);
      expect(rateLimits.windowMs).toBe(60000);
    });

    test('should parse custom rate limiting from environment', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.RATE_LIMIT_MAX_REQUESTS = '50';
      process.env.RATE_LIMIT_WINDOW_MS = '30000';

      const config = new Config();
      const rateLimits = config.getRateLimits();
      
      expect(rateLimits.maxRequests).toBe(50);
      expect(rateLimits.windowMs).toBe(30000);
    });

    test('should reject invalid rate limit values', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.RATE_LIMIT_MAX_REQUESTS = '-1';

      expect(() => new Config()).toThrow('Rate limit max requests must be positive');
    });
  });

  describe('Configuration Methods', () => {
    test('should provide all configuration getters', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';

      const config = new Config();

      expect(typeof config.getEnomApiUrl).toBe('function');
      expect(typeof config.getEnomUserId).toBe('function');
      expect(typeof config.getEnomPassword).toBe('function');
      expect(typeof config.getEnomResponseType).toBe('function');
      expect(typeof config.getLogLevel).toBe('function');
      expect(typeof config.getServerName).toBe('function');
      expect(typeof config.getRateLimits).toBe('function');
      expect(typeof config.isProduction).toBe('function');
    });

    test('should detect production environment correctly', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_API_URL = 'https://reseller.enom.com/interface.asp';

      const config = new Config();
      expect(config.isProduction()).toBe(true);
    });

    test('should detect test environment correctly', () => {
      process.env.ENOM_UID = 'testuser';
      process.env.ENOM_PW = 'testpass';
      process.env.ENOM_API_URL = 'https://resellertest.enom.com/interface.asp';

      const config = new Config();
      expect(config.isProduction()).toBe(false);
    });
  });
});