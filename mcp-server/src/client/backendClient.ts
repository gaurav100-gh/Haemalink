import { getAuthContext } from '../auth/context.js';
import { logger } from '../utils/logger.js';

export interface BackendRequestOptions {
  path: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  params?: Record<string, string | number | boolean | undefined>;
  body?: any;
  headers?: Record<string, string>;
  requiresAuth?: boolean;
}

export interface BackendResponse<T = any> {
  status: number;
  data: T | null;
  error?: string;
}

export class BackendApiClient {
  constructor(
    private backendBaseUrl: string,
    private timeoutMs: number = 5000,
    private maxResponseSizeBytes: number = 2097152 // 2 MB default bounded limit
  ) {}

  /**
   * Dispatches an HTTP request to the Spring Boot REST API.
   * Unconditionally forwards the original user Bearer JWT from the auth context.
   * Never modifies or fabricates tokens.
   */
  async request<T = any>(options: BackendRequestOptions): Promise<BackendResponse<T>> {
    const { path, method = 'GET', params, requiresAuth = false } = options;
    const authContext = getAuthContext();

    // 1. Build URL and query parameters
    const url = new URL(`${this.backendBaseUrl}${path.startsWith('/') ? path : '/' + path}`);
    if (params) {
      for (const [key, val] of Object.entries(params)) {
        if (val !== undefined && val !== null) {
          url.searchParams.set(key, String(val));
        }
      }
    }

    // 2. Build headers
    const headers: Record<string, string> = {
      'Accept': 'application/json',
      ...(options.headers || {}),
    };

    if (options.body !== undefined && options.body !== null) {
      headers['Content-Type'] = 'application/json';
    }

    if (authContext?.rawToken) {
      headers['Authorization'] = `Bearer ${authContext.rawToken.trim()}`;
    } else if (requiresAuth) {
      return {
        status: 401,
        data: null,
        error: 'Authentication required. This tool requires a valid user session. Please sign in to HaemaLink.',
      };
    }

    // 3. Execute request with strict timeout
    try {
      logger.debug(`Dispatching ${method} ${url.pathname}`);
      const fetchInit: RequestInit = {
        method,
        headers,
        signal: AbortSignal.timeout(this.timeoutMs),
      };
      if (options.body !== undefined && options.body !== null) {
        fetchInit.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
      }
      const response = await fetch(url.toString(), fetchInit);

      // Check content-length header early if present
      const contentLengthHeader = response.headers.get('content-length');
      if (contentLengthHeader && parseInt(contentLengthHeader, 10) > this.maxResponseSizeBytes) {
        return {
          status: 502,
          data: null,
          error: `Backend response exceeded maximum allowed payload size of ${this.maxResponseSizeBytes} bytes (bounded response violation).`,
        };
      }

      // Read response body stream with bounded size enforcement
      let rawText = '';
      if (response.body) {
        const reader = response.body.getReader();
        const chunks: Uint8Array[] = [];
        let totalBytes = 0;

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              totalBytes += value.byteLength;
              if (totalBytes > this.maxResponseSizeBytes) {
                await reader.cancel();
                return {
                  status: 502,
                  data: null,
                  error: `Backend response payload exceeded maximum allowed limit of ${this.maxResponseSizeBytes} bytes (bounded response violation).`,
                };
              }
              chunks.push(value);
            }
          }
        } finally {
          reader.releaseLock();
        }

        const combined = new Uint8Array(totalBytes);
        let offset = 0;
        for (const chunk of chunks) {
          combined.set(chunk, offset);
          offset += chunk.byteLength;
        }
        rawText = new TextDecoder().decode(combined);
      }

      let jsonBody: any = null;
      const contentType = response.headers.get('content-type') || '';
      if (rawText && contentType.includes('application/json')) {
        try {
          jsonBody = JSON.parse(rawText);
        } catch {
          jsonBody = null;
        }
      }

      if (!response.ok) {
        let errorMsg = jsonBody?.message;
        if (!errorMsg) {
          switch (response.status) {
            case 401:
              errorMsg = 'Full authentication is required to access this resource. Please provide a valid Bearer token.';
              break;
            case 403:
              errorMsg = 'Access Denied: Insufficient privileges. This operation requires specific role authorization from Spring Security.';
              break;
            case 404:
              errorMsg = 'Requested resource was not found on the backend.';
              break;
            case 429:
              errorMsg = 'Rate limit exceeded on backend service. Please reduce request frequency.';
              break;
            default:
              errorMsg = `Backend request failed with status ${response.status}.`;
          }
        }

        return {
          status: response.status,
          data: jsonBody?.data ?? null,
          error: errorMsg,
        };
      }

      return {
        status: response.status,
        data: jsonBody?.data !== undefined ? jsonBody.data : (jsonBody ?? rawText),
      };
    } catch (err: any) {
      if (err.name === 'TimeoutError' || err.name === 'AbortError') {
        logger.error(`Request timeout (${this.timeoutMs}ms) calling ${method} ${path}`);
        return {
          status: 504,
          data: null,
          error: `Backend service timed out after ${this.timeoutMs}ms. Please try again later.`,
        };
      }
      logger.error(`Connection failure calling ${method} ${path}:`, err.message);
      return {
        status: 503,
        data: null,
        error: 'HaemaLink backend service is unreachable. Please verify Spring Boot is running on port 8080.',
      };
    }
  }
}
