// ABOUTME: Domain listing validation utilities for pagination and filtering
// ABOUTME: Handles parameter validation, status mapping, and pagination calculations

export interface ListingOptions {
  page?: number;
  per_page?: number;
  status?: string;
  expiring_days?: number;
}

export interface PaginationInfo {
  page: number;
  per_page: number;
  total: number;
  pages: number;
}

export interface DomainListItem {
  domain: string;
  status: string;
  expiration_date: string;
  auto_renew: boolean;
}

const VALID_STATUS_FILTERS = new Set(['active', 'expired', 'pending']);
const DEFAULT_PAGE = 1;
const DEFAULT_PER_PAGE = 20;
const MAX_PER_PAGE = 100;

export function validateListingParameters(options: ListingOptions): string[] {
  const errors: string[] = [];

  if (options.page !== undefined) {
    if (typeof options.page !== 'number' || !Number.isInteger(options.page) || options.page < 1) {
      errors.push('Page must be a positive integer');
    }
  }

  if (options.per_page !== undefined) {
    if (typeof options.per_page !== 'number' || !Number.isInteger(options.per_page) || 
        options.per_page < 1 || options.per_page > MAX_PER_PAGE) {
      errors.push(`Per page must be between 1 and ${MAX_PER_PAGE}`);
    }
  }

  if (options.status !== undefined) {
    if (typeof options.status !== 'string' || !VALID_STATUS_FILTERS.has(options.status)) {
      errors.push('Invalid status filter. Must be one of: active, expired, pending');
    }
  }

  if (options.expiring_days !== undefined) {
    if (typeof options.expiring_days !== 'number' || !Number.isInteger(options.expiring_days) || 
        options.expiring_days < 1) {
      errors.push('Expiring days must be a positive integer');
    }
  }

  return errors;
}

export function normalizeListingOptions(options: ListingOptions): Required<Omit<ListingOptions, 'status' | 'expiring_days'>> & Pick<ListingOptions, 'status' | 'expiring_days'> {
  return {
    page: options.page || DEFAULT_PAGE,
    per_page: options.per_page || DEFAULT_PER_PAGE,
    status: options.status,
    expiring_days: options.expiring_days
  };
}

export function mapStatusToEnomFilter(status: string): string {
  switch (status.toLowerCase()) {
    case 'active':
      return 'Registered';
    case 'expired':
      return 'Expired';
    case 'pending':
      return 'Pending';
    default:
      throw new Error(`Unknown status filter: ${status}`);
  }
}

export function mapEnomStatusToStandard(enomStatus: string): string {
  if (!enomStatus) return 'unknown';
  
  const lowerStatus = enomStatus.toLowerCase();
  
  if (lowerStatus.includes('registered') || lowerStatus.includes('active')) {
    return 'active';
  }
  if (lowerStatus.includes('expired')) {
    return 'expired';
  }
  if (lowerStatus.includes('pending')) {
    return 'pending';
  }
  
  return 'unknown';
}

export function calculatePagination(page: number, perPage: number, total: number): PaginationInfo {
  // Defensive check to prevent division by zero
  if (perPage <= 0) {
    throw new Error('Per page must be greater than 0');
  }
  
  const pages = Math.ceil(total / perPage);
  
  return {
    page,
    per_page: perPage,
    total,
    pages: pages > 0 ? pages : 0
  };
}

export function parseDomainDate(dateString: string | null): string {
  if (!dateString || dateString.trim() === '') {
    // Return a far-future date to indicate unknown expiration
    const farFuture = new Date();
    farFuture.setFullYear(farFuture.getFullYear() + 100);
    return farFuture.toISOString();
  }
  
  try {
    let normalizedDate = dateString.trim();
    normalizedDate = normalizedDate.replace(/\s+/g, ' ');
    
    if (normalizedDate.match(/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}$/)) {
      normalizedDate = normalizedDate.replace(' ', 'T') + '.000Z';
    }
    
    const date = new Date(normalizedDate);
    if (isNaN(date.getTime())) {
      // Return far-future date for invalid dates
      const farFuture = new Date();
      farFuture.setFullYear(farFuture.getFullYear() + 100);
      return farFuture.toISOString();
    }
    
    return date.toISOString();
  } catch (error) {
    // Return far-future date for parsing errors
    const farFuture = new Date();
    farFuture.setFullYear(farFuture.getFullYear() + 100);
    return farFuture.toISOString();
  }
}

export function parseBoolean(value: string | null): boolean {
  if (!value) return false;
  return value === '1' || value.toLowerCase() === 'true';
}

export function buildEnomListRequest(options: ReturnType<typeof normalizeListingOptions>): Record<string, any> {
  const request: Record<string, any> = {
    Page: options.page,
    PageSize: options.per_page
  };

  if (options.status) {
    request.Status = mapStatusToEnomFilter(options.status);
  }

  if (options.expiring_days) {
    request.ExpiringDays = options.expiring_days;
  }

  return request;
}