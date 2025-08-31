// ABOUTME: Shared error parsing utilities for renewal validation
// ABOUTME: Centralizes common API error handling patterns to reduce code duplication

export function parseEnomApiErrors(interfaceResponse: any): string[] {
  const errorMessages: string[] = [];
  
  // Check for API errors
  const errCount = interfaceResponse['ErrCount'];
  if (errCount && Array.isArray(errCount) && errCount.length > 0) {
    const errCountNum = parseInt(errCount[0], 10);
    if (!isNaN(errCountNum) && errCountNum > 0) {
      const errors = interfaceResponse['errors'];
      
      if (errors && typeof errors === 'object') {
        for (let i = 1; i <= errCountNum; i++) {
          const errKey = `Err${i}`;
          if (errors[errKey] && Array.isArray(errors[errKey]) && errors[errKey].length > 0) {
            errorMessages.push(errors[errKey][0]);
          }
        }
      }
    }
  }
  
  return errorMessages;
}

export function validateEnomApiResponse(response: any, operation: string = 'API operation'): void {
  if (!response || !response['interface-response']) {
    throw new Error('Invalid response format from Enom API');
  }

  const interfaceResponse = response['interface-response'];
  const errorMessages = parseEnomApiErrors(interfaceResponse);
  
  if (errorMessages.length > 0) {
    const combinedMessage = errorMessages.length === 1 
      ? errorMessages[0]
      : `Multiple errors:\n• ${errorMessages.join('\n• ')}`;
    
    throw new Error(`Enom API error: ${combinedMessage}`);
  }
}