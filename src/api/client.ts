// ABOUTME: Enom API client with authentication, rate limiting, and error handling
// ABOUTME: Provides HTTP client wrapper for Enom domain registration API

import axios, { AxiosError, AxiosResponse } from 'axios';
import * as xml2js from 'xml2js';
import { Config } from '../config';

export class EnomClient {
  private config: Config;
  private rateLimitRequests: number[] = [];
  private readonly maxRetries = 3;
  private readonly retryDelay = process.env.NODE_ENV === 'test' ? 10 : 1000; // 10ms for tests, 1s for production

  constructor(config: Config) {
    this.config = config;
  }

  async makeRequest(command: string, params: Record<string, any>): Promise<any> {
    // Check rate limiting
    this.checkRateLimit();

    // Build request parameters
    const requestParams = {
      UID: this.config.getEnomUserId(),
      PW: this.config.getEnomPassword(),
      ResponseType: this.config.getEnomResponseType(),
      Command: command,
      ...params
    };

    // Log request
    console.debug('Enom API request:', { command, params });

    let lastError: Error;
    
    // Retry logic
    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const response: AxiosResponse = await axios.post(
          this.config.getEnomApiUrl(),
          requestParams,
          {
            timeout: 30000, // 30 seconds
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded'
            }
          }
        );

        // Parse XML response first
        const parsed = this.parseXMLResponse(response.data);
        
        // Log parsed response
        console.debug('Enom API response:', parsed);

        return parsed;
        
      } catch (error) {
        lastError = this.handleError(error);
        
        // Check if error is retryable
        if (!this.isRetryableError(error) || attempt === this.maxRetries) {
          throw lastError;
        }
        
        // Wait before retry
        await this.sleep(this.retryDelay * (attempt + 1));
      }
    }

    throw lastError!;
  }

  parseXMLResponse(xml: string): any {
    try {
      let result: any;
      const parser = new xml2js.Parser({
        explicitArray: true,
        mergeAttrs: false,
        explicitCharkey: false,
      });
      
      parser.parseString(xml, (err, parsed) => {
        if (err) {
          throw new Error(`XML parsing failed: ${err.message}`);
        }
        result = parsed;
      });
      
      return result;
    } catch (error) {
      throw new Error(`XML parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  handleError(error: any): Error {
    if (error.response) {
      // HTTP error responses
      const status = error.response.status;
      switch (status) {
        case 404:
          return new Error('Enom API not found');
        case 401:
          return new Error('Enom API authentication failed');
        case 403:
          return new Error('Enom API access forbidden');
        case 500:
          return new Error('Enom API server error');
        case 503:
          return new Error('Enom API service unavailable');
        default:
          return new Error(`Enom API error: HTTP ${status}`);
      }
    } else if (error.code) {
      // Network/connection errors
      switch (error.code) {
        case 'ECONNREFUSED':
        case 'ENOTFOUND':
        case 'ECONNRESET':
          return new Error('Network error connecting to Enom API');
        case 'ECONNABORTED':
          if (error.message.includes('timeout')) {
            return new Error('Enom API request timeout');
          }
          return new Error('Enom API connection aborted');
        default:
          return new Error(`Network error: ${error.code}`);
      }
    }
    
    return new Error(`Enom API error: ${error.message || 'Unknown error'}`);
  }

  private checkRateLimit(): void {
    const now = Date.now();
    const rateLimits = this.config.getRateLimits();
    
    // Use smaller limits for testing
    const maxRequests = process.env.NODE_ENV === 'test' ? 5 : rateLimits.maxRequests;
    const windowMs = process.env.NODE_ENV === 'test' ? 60000 : rateLimits.windowMs;
    
    const windowStart = now - windowMs;
    
    // Remove old requests outside the window
    this.rateLimitRequests = this.rateLimitRequests.filter(time => time > windowStart);
    
    // Check if we're within limits
    if (this.rateLimitRequests.length >= maxRequests) {
      throw new Error('Rate limit exceeded');
    }
    
    // Add current request
    this.rateLimitRequests.push(now);
  }

  private isRetryableError(error: any): boolean {
    // Retry on network errors
    if (error.code && ['ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', 'ECONNABORTED'].includes(error.code)) {
      return true;
    }
    
    // Retry on server errors (5xx)
    if (error.response && error.response.status >= 500) {
      return true;
    }
    
    // Don't retry client errors (4xx) or authentication errors
    return false;
  }

  async getDomainInfo(domain: string): Promise<any> {
    console.debug('Getting domain info:', { domain });
    
    const response = await this.makeRequest('GetDomainInfo', {
      Domain: domain
    });
    
    console.debug('Domain info response:', response);
    
    return response;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}