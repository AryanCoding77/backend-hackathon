/**
 * Validation utilities for API requests
 */

export class ValidationError extends Error {
  constructor(message: string, public statusCode: number = 400) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * Validates API key format
 */
export function validateApiKey(apiKey: string | undefined): string {
  if (!apiKey) {
    throw new ValidationError('API key is required', 401);
  }

  if (typeof apiKey !== 'string' || apiKey.length < 8) {
    throw new ValidationError('Invalid API key format', 401);
  }

  return apiKey;
}

/**
 * Generates a new API key (for demo purposes)
 */
export function generateApiKey(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let key = 'sk_';
  for (let i = 0; i < 32; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return key;
}

/**
 * Validates request payload
 */
export function validateCheckRequest(body: any): { apiKey: string; clientId?: string } {
  if (!body || typeof body !== 'object') {
    throw new ValidationError('Request body must be a JSON object');
  }

  const apiKey = validateApiKey(body.apiKey);
  
  return {
    apiKey,
    clientId: body.clientId,
  };
}
