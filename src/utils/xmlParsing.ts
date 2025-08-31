// ABOUTME: Shared XML parsing utilities for Enom API responses
// ABOUTME: Provides common methods for extracting fields from XML response arrays

/**
 * Extract field value from Enom API response format
 * Enom API returns fields as arrays with the actual value at index 0
 */
export function extractFieldValue(data: any, fieldName: string): string | null {
  const field = data[fieldName];
  if (field && Array.isArray(field) && field.length > 0) {
    const value = field[0];
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
  }
  return null;
}