import { API_ENDPOINTS, API_PREFIX, redactTogetherInviteUrl } from '@photostudio/shared';
import axios from 'axios';
import { isDevelopmentBuild } from './environment';

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 120_000;
const DEFAULT_UNEXPECTED_MESSAGE = 'Something went wrong. Please try again.';
const DEFAULT_UPLOAD_ERROR_MESSAGE = 'Upload failed. Please try again.';
const DEFAULT_NETWORK_ERROR_MESSAGE = 'Unable to connect to PhotoStudio. Please try again.';
const DEFAULT_TIMEOUT_ERROR_MESSAGE = 'Request timed out. Please try again.';

/** Logs structured API error diagnostics to the browser console in development only. */
export function logApiErrorToConsole(error, config = {}, consoleImpl = console) {
  if (!isDevelopmentBuild() || !error || axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return;
  }

  const method = String(config?.method || 'REQUEST').toUpperCase();
  const url = config?.url ? redactTogetherInviteUrl(axios.getUri(config)) : 'unknown-url';
  const statusLabel = error.status ? String(error.status) : 'NETWORK';
  const header = `[PhotoStudio API Error] ${method} ${url} -> ${statusLabel} ${error.code}: ${error.message}`;

  const hasGroup =
    typeof consoleImpl?.groupCollapsed === 'function' &&
    typeof consoleImpl?.groupEnd === 'function';

  if (hasGroup) {
    consoleImpl.groupCollapsed(header);
  } else {
    consoleImpl?.error?.(header);
  }

  try {
    const debug = error.debug;
    if (debug?.trigger) {
      consoleImpl?.error?.('Trigger:', debug.trigger);
    }
    if (debug?.origin) {
      consoleImpl?.error?.('Origin:', debug.origin);
    }
    if (debug?.hint) {
      (consoleImpl?.info ?? consoleImpl?.error)?.('Hint:', debug.hint);
    }
    if (debug?.cause) {
      consoleImpl?.error?.('Cause:', debug.cause);
    }
    if (debug?.database) {
      consoleImpl?.error?.('Database:', debug.database);
    }
    if (error.details !== undefined) {
      consoleImpl?.error?.('Details:', error.details);
    }
    if (Array.isArray(debug?.stack) && debug.stack.length > 0) {
      consoleImpl?.error?.(`Server Stack:\n${debug.stack.join('\n')}`);
    }
    if (!debug && error.details === undefined) {
      consoleImpl?.error?.('Error:', {
        status: error.status,
        code: error.code,
        message: error.message,
      });
    }
  } finally {
    if (hasGroup) {
      consoleImpl.groupEnd();
    }
  }
}

/** Ensures an API base URL has no trailing slash and ends with `/api`. */
export function ensureApiPrefix(rawUrl) {
  const normalized = String(rawUrl || '')
    .trim()
    .replace(/\/+$/, '');
  if (!normalized || normalized === API_PREFIX || normalized.endsWith(API_PREFIX)) {
    return normalized || API_PREFIX;
  }
  return `${normalized}${API_PREFIX}`;
}

/**
 * Resolves the API base URL from environment variables based on development vs production mode:
 * - Production (`env.PROD` / `MODE === 'production'`): `env.VITE_PROD_API_URL || env.VITE_API_URL`
 * - Development (`MODE === 'development'`): `env.VITE_DEV_API_URL || env.VITE_API_URL`
 * - Test (`MODE === 'test'`): `env.VITE_API_URL || '/api'`
 */
export function resolveApiBaseUrl(rawBaseUrl, env = import.meta.env) {
  if (typeof rawBaseUrl === 'string' && rawBaseUrl.trim() !== '') {
    return ensureApiPrefix(rawBaseUrl);
  }

  const mode = env?.MODE;
  const isProd = Boolean(env?.PROD || mode === 'production');
  const isDev = mode === 'development' || (Boolean(env?.DEV) && mode !== 'test');

  const selectedEnvUrl = isProd
    ? env?.VITE_PROD_API_URL || env?.VITE_API_URL
    : isDev
      ? env?.VITE_DEV_API_URL || env?.VITE_API_URL
      : env?.VITE_API_URL;

  return ensureApiPrefix(selectedEnvUrl || API_PREFIX);
}

/** Structured error returned by the centralized Axios API connection layer. */
export class ApiClientError extends Error {
  constructor(status, code, message, details, debug) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.debug = debug;
  }
}

/** Converts Axios errors into safe UI messages while retaining specifics in development. */
export function normalizeAxiosError(
  error,
  fallbackCode = 'REQUEST_FAILED',
  { external = false } = {}
) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return error;
  }

  const isDevelopment = isDevelopmentBuild();

  if (error instanceof ApiClientError) {
    if (isDevelopment) {
      return error;
    }
    if (error.code === 'REQUEST_TIMEOUT') {
      return new ApiClientError(408, error.code, DEFAULT_TIMEOUT_ERROR_MESSAGE);
    }
    if (error.code === 'NETWORK_ERROR') {
      return new ApiClientError(0, error.code, DEFAULT_NETWORK_ERROR_MESSAGE);
    }
    if (external) {
      return new ApiClientError(error.status, 'UPLOAD_PUT_FAILED', DEFAULT_UPLOAD_ERROR_MESSAGE);
    }
    if (error.status >= 400 && error.status < 500 && error.code !== 'INVALID_RESPONSE') {
      return new ApiClientError(error.status, error.code, error.message);
    }
    return new ApiClientError(error.status, 'INTERNAL_SERVER_ERROR', DEFAULT_UNEXPECTED_MESSAGE);
  }

  if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
    return new ApiClientError(
      408,
      'REQUEST_TIMEOUT',
      isDevelopment && error?.message
        ? `Request timed out: ${error.message}`
        : DEFAULT_TIMEOUT_ERROR_MESSAGE
    );
  }

  if (error?.response) {
    const apiErr = error.response.data?.error;
    const status = error.response.status;
    if (!isDevelopment) {
      if (external) {
        return new ApiClientError(status, 'UPLOAD_PUT_FAILED', DEFAULT_UPLOAD_ERROR_MESSAGE);
      }
      if (
        status >= 400 && status < 500 &&
        typeof apiErr?.code === 'string' && apiErr.code &&
        typeof apiErr?.message === 'string' && apiErr.message.trim()
      ) {
        return new ApiClientError(status, apiErr.code, apiErr.message);
      }
      return new ApiClientError(
        status,
        status >= 500 ? 'INTERNAL_SERVER_ERROR' : fallbackCode,
        DEFAULT_UNEXPECTED_MESSAGE
      );
    }
    return new ApiClientError(
      status,
      apiErr?.code ?? fallbackCode,
      apiErr?.message ?? `Request failed (${status})`,
      apiErr?.details,
      apiErr?.debug
    );
  }

  return new ApiClientError(
    0,
    'NETWORK_ERROR',
    isDevelopment
      ? error?.message || 'Unable to reach PhotoStudio API server'
      : DEFAULT_NETWORK_ERROR_MESSAGE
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
  logErrors = isDevelopmentBuild(),
  consoleImpl = console,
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
    // Keep the HttpOnly guest cookie first-party through Vite and Render's /api proxy.
    // An absolute environment URL may point to a different site or the guest's localhost.
    if (!baseUrl && config.url?.startsWith(`${API_ENDPOINTS.TOGETHER_BASE}/`)) {
      config.baseURL = API_PREFIX;
    }
    // Axios interprets a truthy auth option as HTTP Basic and overwrites Clerk's Bearer.
    if (config.auth === true) delete config.auth;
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
          const normalized = normalizeAxiosError(
            new ApiClientError(500, 'INVALID_RESPONSE', error.message)
          );
          if (logErrors && isDevelopmentBuild()) {
            logApiErrorToConsole(normalized, response.config, consoleImpl);
          }
          throw normalized;
        }
        response.data = value;
      }
      return response;
    },
    (error) => {
      const normalized = normalizeAxiosError(error);
      if (logErrors && isDevelopmentBuild()) {
        logApiErrorToConsole(normalized, error?.config, consoleImpl);
      }
      return Promise.reject(normalized);
    }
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
 * Uploads binary payloads directly to third-party signed URLs (e.g., Cloudinary)
 * without sending app cookies or Clerk Authorization headers.
 */
export async function uploadExternal({
  url,
  method = 'POST',
  headers = {},
  fields,
  body,
  timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
  onUploadProgress,
  signal,
  adapter,
  logErrors = isDevelopmentBuild(),
  consoleImpl = console,
}) {
  const externalHttp = axios.create({
    timeout: timeoutMs,
    withCredentials: false,
    ...(adapter ? { adapter } : {}),
  });

  let payload = body;
  if (fields && Object.keys(fields).length > 0) {
    const formData = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      formData.append(key, value);
    }
    formData.append('file', body);
    payload = formData;
  }

  try {
    await externalHttp.request({
      url,
      method,
      headers,
      data: payload,
      onUploadProgress,
      signal,
    });
  } catch (error) {
    const normalized = normalizeAxiosError(error, 'UPLOAD_PUT_FAILED', { external: true });
    if (logErrors && isDevelopmentBuild()) {
      logApiErrorToConsole(normalized, error?.config ?? { method, url }, consoleImpl);
    }
    throw normalized;
  }
}
