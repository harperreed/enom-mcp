// ABOUTME: Domain renewal validation utilities for renewal periods and pricing
// ABOUTME: Handles renewal parameter validation, pricing confirmation, and auto-renewal settings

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

export function validateRenewalRequest(request: RenewDomainRequest): string[] {
  const errors: string[] = [];

  // Validate domain
  if (!request.domain) {
    errors.push('Domain name is required');
    return errors; // Early return if no domain
  }

  if (typeof request.domain !== 'string') {
    errors.push('Domain name must be a string');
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
  if (!response || !response['interface-response']) {
    throw new Error('Invalid response format from Enom API');
  }

  const interfaceResponse = response['interface-response'];

  // Check for API errors first
  const errCount = interfaceResponse['ErrCount'];
  if (errCount && Array.isArray(errCount) && errCount.length > 0) {
    const errCountNum = parseInt(errCount[0], 10);
    if (!isNaN(errCountNum) && errCountNum > 0) {
      // Collect all error messages
      const errorMessages: string[] = [];
      const errors = interfaceResponse['errors'];
      
      if (errors && typeof errors === 'object') {
        for (let i = 1; i <= errCountNum; i++) {
          const errKey = `Err${i}`;
          if (errors[errKey] && Array.isArray(errors[errKey]) && errors[errKey].length > 0) {
            errorMessages.push(errors[errKey][0]);
          }
        }
      }
      
      const combinedMessage = errorMessages.length > 0 
        ? errorMessages.join('; ') 
        : 'Unknown API error';
      
      throw new Error(`Enom API error: ${combinedMessage}`);
    }
  }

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
  if (!response || !response['interface-response']) {
    throw new Error('Invalid response format from Enom API');
  }

  const interfaceResponse = response['interface-response'];

  // Check for API errors
  const errCount = interfaceResponse['ErrCount'];
  if (errCount && Array.isArray(errCount) && errCount.length > 0) {
    const errCountNum = parseInt(errCount[0], 10);
    if (!isNaN(errCountNum) && errCountNum > 0) {
      // Collect all error messages
      const errorMessages: string[] = [];
      const errors = interfaceResponse['errors'];
      
      if (errors && typeof errors === 'object') {
        for (let i = 1; i <= errCountNum; i++) {
          const errKey = `Err${i}`;
          if (errors[errKey] && Array.isArray(errors[errKey]) && errors[errKey].length > 0) {
            errorMessages.push(errors[errKey][0]);
          }
        }
      }
      
      const combinedMessage = errorMessages.length > 0 
        ? errorMessages.join('; ') 
        : 'Unknown API error';
      
      throw new Error(`Enom API error: ${combinedMessage}`);
    }
  }

  // Extract order ID
  const orderId = interfaceResponse['OrderID'];
  if (!orderId || !Array.isArray(orderId) || orderId.length === 0) {
    throw new Error('No order ID found in renewal response');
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
  if (!response || !response['interface-response']) {
    throw new Error('Invalid response format from Enom API');
  }

  const interfaceResponse = response['interface-response'];
  
  // Check for API errors
  const errCount = interfaceResponse['ErrCount'];
  if (errCount && Array.isArray(errCount) && errCount.length > 0) {
    const errCountNum = parseInt(errCount[0], 10);
    if (!isNaN(errCountNum) && errCountNum > 0) {
      // Collect all error messages
      const errorMessages: string[] = [];
      const errors = interfaceResponse['errors'];
      
      if (errors && typeof errors === 'object') {
        for (let i = 1; i <= errCountNum; i++) {
          const errKey = `Err${i}`;
          if (errors[errKey] && Array.isArray(errors[errKey]) && errors[errKey].length > 0) {
            errorMessages.push(errors[errKey][0]);
          }
        }
      }
      
      const combinedMessage = errorMessages.length > 0 
        ? errorMessages.join('; ') 
        : 'Unknown API error';
      
      throw new Error(`Enom API error: ${combinedMessage}`);
    }
  }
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
  const renewedText = isExpired ? 'expired domain renewed' : 'renewed';
  return `Domain ${renewedText} successfully for ${years} year${years === 1 ? '' : 's'}`;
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
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 30); // 30 day grace period
  
  return now > expirationDate && now <= gracePeriodEnd;
}

export function isInRedemptionPeriod(expirationDate: Date): boolean {
  const now = new Date();
  const gracePeriodEnd = new Date(expirationDate);
  gracePeriodEnd.setDate(gracePeriodEnd.getDate() + 30); // 30 day grace period
  
  const redemptionEnd = new Date(gracePeriodEnd);
  redemptionEnd.setDate(redemptionEnd.getDate() + 30); // Additional 30 days for redemption
  
  return now > gracePeriodEnd && now <= redemptionEnd;
}