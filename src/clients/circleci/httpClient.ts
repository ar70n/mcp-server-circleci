/** Default time limit for one CircleCI API request, body included. */
export const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;

export class HTTPClient {
  protected baseURL: string;
  protected headers: HeadersInit;
  protected timeoutMs: number;

  constructor(
    baseURL: string,
    apiPath: string,
    options?: {
      headers?: HeadersInit;
      timeoutMs?: number;
    },
  ) {
    const { headers, timeoutMs } = options || {};
    this.baseURL = baseURL + apiPath;
    this.headers = headers || {};
    this.timeoutMs = timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  }

  /**
   * Sends a request and parses the response under one deadline, so a
   * stalled or slowly dripping response fails instead of hanging the tool.
   */
  protected async request<T>(url: URL, init: RequestInit): Promise<T> {
    const signal = AbortSignal.timeout(this.timeoutMs);
    try {
      const response = await fetch(url.toString(), { ...init, signal });
      return await this.handleResponse<T>(response);
    } catch (error) {
      if (signal.aborted) {
        throw new Error(
          `CircleCI API request timed out after ${this.timeoutMs}ms \nURL: ${url.toString()}`,
        );
      }
      throw error;
    }
  }

  /**
   * Helper method to build URL with query parameters
   */
  protected buildURL(path: string, params?: Record<string, any>): URL {
    const url = new URL(`${this.baseURL}${path}`);
    if (params && typeof params === 'object') {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) {
          if (Array.isArray(value)) {
            value.forEach((v) => {
              url.searchParams.append(key, String(v));
            });
          } else if (typeof value === 'object') {
            url.searchParams.append(key, JSON.stringify(value));
          } else {
            url.searchParams.append(key, String(value));
          }
        }
      });
    }
    return url;
  }

  /**
   * Helper method to handle API responses
   */
  protected async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      if (response.status >= 400 && response.status < 600) {
        throw new Error(
          `CircleCI API Error: ${response.status} \nURL: ${response.url} \nMessage: ${errorData.message || response.statusText}`,
        );
      }
      throw new Error('No response received from CircleCI API');
    }

    return response.text().then((text) => {
      try {
        return JSON.parse(text) as T;
      } catch {
        return text as unknown as T;
      }
    });
  }

  /**
   * Helper method to make GET requests
   */
  async get<T>(path: string, params?: Record<string, any>) {
    const url = this.buildURL(path, params);
    return this.request<T>(url, {
      method: 'GET',
      headers: this.headers,
    });
  }

  /**
   * Helper method to make POST requests
   */
  async post<T>(
    path: string,
    data?: Record<string, any>,
    params?: Record<string, any>,
  ) {
    const url = this.buildURL(path, params);
    return this.request<T>(url, {
      method: 'POST',
      headers: this.headers,
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * Helper method to make DELETE requests
   */
  async delete<T>(path: string, params?: Record<string, any>) {
    const url = this.buildURL(path, params);
    return this.request<T>(url, {
      method: 'DELETE',
      headers: this.headers,
    });
  }

  /**
   * Helper method to make PUT requests
   */
  async put<T>(
    path: string,
    data?: Record<string, any>,
    params?: Record<string, any>,
  ) {
    const url = this.buildURL(path, params);
    return this.request<T>(url, {
      method: 'PUT',
      headers: this.headers,
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  /**
   * Helper method to make PATCH requests
   */
  async patch<T>(
    path: string,
    data?: Record<string, any>,
    params?: Record<string, any>,
  ) {
    const url = this.buildURL(path, params);
    return this.request<T>(url, {
      method: 'PATCH',
      headers: this.headers,
      body: data ? JSON.stringify(data) : undefined,
    });
  }
}
