import { API_PREFIX } from '@photostudio/shared';
import axios from 'axios';

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 120_000;

/** Normalizes base API URL by removing trailing slashes. */
export function resolveApiBaseUrl(rawBaseUrl = import.meta.env.VITE_API_URL || API_PREFIX) {
  const normalized = String(rawBaseUrl || API_PREFIX)
    .trim()
    .replace(/\/+$/, '');
  return normalized || API_PREFIX;
}

/** Structured error returned by the centralized Axios API connection layer. */
export class ApiClientError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** Converts Axios HTTP, timeout, and offline network errors into `ApiClientError`. */
export function normalizeAxiosError(error, fallbackCode = 'REQUEST_FAILED') {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return error;
  }

  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return new ApiClientError(408, 'REQUEST_TIMEOUT', 'Request timed out');
  }

  if (error?.response) {
    const apiErr = error.response.data?.error;
    return new ApiClientError(
      error.response.status,
      apiErr?.code ?? fallbackCode,
      apiErr?.message ?? `Request failed (${error.response.status})`,
      apiErr?.details
    );
  }

  return new ApiClientError(
    0,
    'NETWORK_ERROR',
    error?.message || 'Unable to reach PhotoStudio API server'
  );
}

/**
 * Creates the centralized Axios REST API client configured with baseURL, cookies,
 * request timeout, Clerk Bearer token injection, Joi schema validation, and error normalization.
 */
export function createApiClient({
  baseUrl,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  getToken = null,
  adapter,
} = {}) {
  const http = axios.create({
    baseURL: resolveApiBaseUrl(baseUrl),
    timeout: timeoutMs,
    withCredentials: true,
    headers: {
      Accept: 'application/json',
    },
    ...(adapter ? { adapter } : {}),
  });

  http.interceptors.request.use(async (config) => {
    if (config.auth !== false && typeof getToken === 'function') {
      const token = await getToken();
      if (token) {
        if (typeof config.headers?.set === 'function') {
          config.headers.set('Authorization', `Bearer ${token}`);
        } else {
          config.headers = {
            ...config.headers,
            Authorization: `Bearer ${token}`,
          };
        }
      }
    }
    return config;
  });

  http.interceptors.response.use(
    (response) => {
      const schema = response.config?.responseSchema;
      if (schema) {
        const { error, value } = schema.validate(response.data);
        if (error) {
          throw new ApiClientError(500, 'INVALID_RESPONSE', error.message);
        }
        response.data = value;
      }
      return response;
    },
    (error) => Promise.reject(normalizeAxiosError(error))
  );

  async function request(config) {
    const response = await http.request(config);
    return response.data;
  }

  return {
    http,
    request,
    get(url, config = {}) {
      return request({ ...config, method: 'GET', url });
    },
    post(url, data, config = {}) {
      return request({ ...config, method: 'POST', url, data });
    },
    put(url, data, config = {}) {
      return request({ ...config, method: 'PUT', url, data });
    },
    patch(url, data, config = {}) {
      return request({ ...config, method: 'PATCH', url, data });
    },
    delete(url, config = {}) {
      return request({ ...config, method: 'DELETE', url });
    },
  };
}

/**
 * Uploads binary payloads directly to third-party presigned URLs (e.g., Cloudflare R2)
 * without sending app cookies or Clerk Authorization headers.
 */
export async function uploadExternal({
  url,
  method = 'PUT',
  headers = {},
  body,
  timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
  onUploadProgress,
  signal,
  adapter,
}) {
  const externalHttp = axios.create({
    timeout: timeoutMs,
    withCredentials: false,
    ...(adapter ? { adapter } : {}),
  });

  try {
    await externalHttp.request({
      url,
      method,
      headers,
      data: body,
      onUploadProgress,
      signal,
    });
  } catch (error) {
    throw normalizeAxiosError(error, 'UPLOAD_PUT_FAILED');
  }
}
