import { healthResponseSchema } from '@photostudio/shared';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

/**
 * Fetches live server and PostgreSQL health status over the same-origin /api proxy.
 * Validates both 200 (ok) and 503 (degraded) JSON responses through the shared Joi schema.
 */
export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
    },
  });

  const body = await response.json();
  const { error, value } = healthResponseSchema.validate(body);
  if (error) {
    throw new Error(`Unexpected health response (${response.status})`);
  }
  return value;
}
