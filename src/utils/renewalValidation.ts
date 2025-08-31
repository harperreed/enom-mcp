// ABOUTME: Domain renewal validation utilities for renewal periods and pricing
// ABOUTME: Handles renewal parameter validation, pricing confirmation, and auto-renewal settings

import { validateEnomApiResponse, parseEnomApiErrors } from './renewalValidationShared';

export interface RenewDomainRequest {
  domain: string;
  years: number;
  auto_renew?: boolean;
  confirm_pricing?: boolean;
}

export interface RenewDomainResponse {
  success: boolean;
  domain: string;
  new_expiration_date: string;
  order_id: string;
  message: string;
}

export interface PricingInfo {
  subtotal: string;
  order_id: string;
  order_date: string;
  grace_period_fee?: string;
}

// Renewal constraints
const MIN_RENEWAL_YEARS = 1;
const MAX_RENEWAL_YEARS = 10;
const GRACE_PERIOD_DAYS = 30;
const REDEMPTION_PERIOD_DAYS = 30;

export function validateRenewalRequest(request: RenewDomainRequest): string[] {
  const errors: string[] = [];

  // Validate domain existence and type first
  if (request.domain === undefined || request.domain === null) {
    errors.push('Domain name is required');
    return errors; // Early return if no domain
  }

  if (typeof request.domain !== 'string') {
    errors.push('Domain name must be a string');
    return errors; // Early return if wrong type
  }

  if (!request.domain.trim()) {
    errors.push('Domain name is required');
  }

  // Validate years
  if (request.years === undefined || request.years === null) {
    errors.push('Renewal years is required');
    return errors; // Early return if no years
  }

  if (typeof request.years !== 'number') {
    errors.push('Renewal years must be a number');
    return errors;
  }

  // Check if years is a whole number
  if (!Number.isInteger(request.years)) {
    errors.push('Renewal years must be a whole number');
  }

  // Check years range
  if (request.years < MIN_RENEWAL_YEARS || request.years > MAX_RENEWAL_YEARS) {
    errors.push(`Renewal years must be between ${MIN_RENEWAL_YEARS} and ${MAX_RENEWAL_YEARS}`);
  }

  // Validate auto_renew if provided
  if (request.auto_renew !== undefined && typeof request.auto_renew !== 'boolean') {
    errors.push('Auto-renewal setting must be true or false');
  }

  // Validate confirm_pricing if provided
  if (request.confirm_pricing !== undefined && typeof request.confirm_pricing !== 'boolean') {
    errors.push('Pricing confirmation setting must be true or false');
  }

  return errors;
}

export function validateRenewalPeriod(years: number): boolean {
  return Number.isInteger(years) && 
         years >= MIN_RENEWAL_YEARS && 
         years <= MAX_RENEWAL_YEARS;
}

export function buildEnomPricingRequest(domain: string, years: number): Record<string, any> {
  return {
    Domain: domain,
    ProductType: 'renewal',
    Years: years
  };
}

export function buildEnomRenewalRequest(domain: string, years: number): Record<string, any> {
  return {
    Domain: domain,
    Years: years
  };
}

export function buildEnomAutoRenewalRequest(domain: string, enable: boolean): Record<string, any> {
  return {
    Domain: domain,
    RenewalMode: enable ? 'auto' : 'manual'
  };
}

export function parsePricingResponse(response: any): PricingInfo {
  // Use shared validation to check for API errors
  validateEnomApiResponse(response, 'pricing lookup');

  const interfaceResponse = response['interface-response'];
  
  // Extract pricing data
  const orderDetail = interfaceResponse['OrderDetail'];
  if (!orderDetail || !Array.isArray(orderDetail) || orderDetail.length === 0) {
    throw new Error('No pricing data returned from API');
  }

  const order = orderDetail[0];
  
  if (!order['SubTotal'] || !Array.isArray(order['SubTotal']) || order['SubTotal'].length === 0) {
    throw new Error('No pricing information found in response');
  }

  if (!order['OrderID'] || !Array.isArray(order['OrderID']) || order['OrderID'].length === 0) {
    throw new Error('No order ID found in response');
  }

  const pricingInfo: PricingInfo = {
    subtotal: order['SubTotal'][0],
    order_id: order['OrderID'][0],
    order_date: order['OrderDate'] && Array.isArray(order['OrderDate']) ? order['OrderDate'][0] : ''
  };

  // Check for grace period fee
  if (order['GracePeriodFee'] && Array.isArray(order['GracePeriodFee']) && order['GracePeriodFee'].length > 0) {
    pricingInfo.grace_period_fee = order['GracePeriodFee'][0];
  }

  return pricingInfo;
}

export function parseRenewalResponse(response: any): { order_id: string; expiration_date?: string } {
  // Use shared validation to check for API errors
  validateEnomApiResponse(response, 'domain renewal');

  const interfaceResponse = response['interface-response'];

  // Extract order ID
  const orderId = interfaceResponse['OrderID'];
  if (!orderId || !Array.isArray(orderId) || orderId.length === 0) {
    throw new Error('No order ID found in renewal response');
  }

  // Validate order ID is a valid string
  if (typeof orderId[0] !== 'string' || !orderId[0].trim()) {
    throw new Error('Invalid order ID format in renewal response');
  }

  const result = {
    order_id: orderId[0],
    expiration_date: undefined as string | undefined
  };

  // Try to extract new expiration date
  const domainResult = interfaceResponse['DomainResult'];
  if (domainResult && Array.isArray(domainResult) && domainResult.length > 0) {
    const domain = domainResult[0];
    if (domain['ExpDate'] && Array.isArray(domain['ExpDate']) && domain['ExpDate'].length > 0) {
      result.expiration_date = domain['ExpDate'][0];
    }
  }

  return result;
}

export function validateApiResponse(response: any): void {
  // Use shared validation function
  validateEnomApiResponse(response);
}

export function formatPricingMessage(pricing: PricingInfo, years: number): string {
  let message = `Renewal will cost $${pricing.subtotal} for ${years} year${years === 1 ? '' : 's'}`;
  
  if (pricing.grace_period_fee) {
    message += ` (includes grace period fee of $${pricing.grace_period_fee})`;
  }
  
  message += '. Set confirm_pricing: true to proceed';
  
  return message;
}

export function formatSuccessMessage(domain: string, years: number, isExpired: boolean = false): string {
  if (isExpired) {
    return `Expired domain renewed successfully for ${years} year${years === 1 ? '' : 's'}`;
  } else {
    return `Domain renewed successfully for ${years} year${years === 1 ? '' : 's'}`;
  }
}

export function formatAutoRenewalMessage(enabled: boolean): string {
  return enabled ? 'Auto-renewal enabled' : 'Auto-renewal disabled';
}

export function calculateNewExpirationDate(currentExpiration: Date, years: number): Date {
  const newExpiration = new Date(currentExpiration);
  newExpiration.setFullYear(newExpiration.getFullYear() + years);
  return newExpiration;
}

export function isInGracePeriod(expirationDate: Date): boolean {
  const now = new Date();
  const gracePeriodEnd = new Date(expirationDate);
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + GRACE_PERIOD_DAYS);
  
  return now > expirationDate && now <= gracePeriodEnd;
}

export function isInRedemptionPeriod(expirationDate: Date): boolean {
  const now = new Date();
  const gracePeriodEnd = new Date(expirationDate);
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + GRACE_PERIOD_DAYS);
  
  const redemptionEnd = new Date(gracePeriodEnd);
  redemptionEnd.setDate(redemptionEnd.getDate() + REDEMPTION_PERIOD_DAYS);
  
  return now > gracePeriodEnd && now <= redemptionEnd;
}