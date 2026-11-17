import { healthResponseSchema, meResponseSchema } from '@photostudio/shared';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export class ApiClientError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function apiRequest(path, { method = 'GET', body, token, responseSchema } = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const apiErr = data?.error;
    throw new ApiClientError(
      response.status,
      apiErr?.code ?? 'REQUEST_FAILED',
      apiErr?.message ?? `Request failed (${response.status})`,
      apiErr?.details
    );
  }

  if (responseSchema) {
    const { error, value } = responseSchema.validate(data);
    if (error) {
      throw new ApiClientError(500, 'INVALID_RESPONSE', error.message);
    }
    return value;
  }

  return data;
}

/** Fetches live server and PostgreSQL health status over the same-origin /api proxy. */
export async function fetchHealth() {
  const response = await fetch(`${API_BASE}/health`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  const body = await response.json();
  const { error, value } = healthResponseSchema.validate(body);
  if (error) {
    throw new Error(`Unexpected health response (${response.status})`);
  }
  return value;
}

/** Fetches the local PostgreSQL user quota profile synced from the active Clerk session. */
export async function fetchMe(getToken) {
  const token = getToken ? await getToken() : null;
  try {
    const data = await apiRequest('/auth/me', {
      token,
      responseSchema: meResponseSchema,
    });
    return data.user;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      return null;
    }
    throw err;
  }
}
