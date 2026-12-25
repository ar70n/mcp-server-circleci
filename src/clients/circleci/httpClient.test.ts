import { HTTPClient } from './httpClient.js';
import { expect, vi, describe, it, beforeEach, afterEach } from 'vitest';

describe('HTTPClient', () => {
  let client: HTTPClient;
  const apiPath = '/api/v2';
  const headers = { 'Content-Type': 'application/json' };
  const defaultBaseURL = 'https://circleci.com';
  const baseURL = defaultBaseURL + apiPath;

  beforeEach(() => {
    // Clear any environment variables before each test
    delete process.env.CIRCLECI_BASE_URL;
    client = new HTTPClient(defaultBaseURL, apiPath, { headers });
    global.fetch = vi.fn();
  });

  afterEach(() => {
    vi.resetAllMocks();
    // Clean up environment variables
    delete process.env.CIRCLECI_BASE_URL;
  });

  describe('constructor', () => {
    it('should use default base URL when CIRCLECI_BASE_URL is not set', () => {
      const url = (client as any).buildURL('/test');
      expect(url.toString()).toBe(`${defaultBaseURL}${apiPath}/test`);
    });

    it('should use CIRCLECI_BASE_URL when set', () => {
      const customBaseURL = 'https://custom-circleci.example.com';
      process.env.CIRCLECI_BASE_URL = customBaseURL;
      const customClient = new HTTPClient(customBaseURL, apiPath, { headers });
      const url = (customClient as any).buildURL('/test');
      expect(url.toString()).toBe(`${customBaseURL}${apiPath}/test`);
    });
  });

  describe('buildURL', () => {
    it('should build URL without params', () => {
      const path = '/test';
      const url = (client as any).buildURL(path);
      expect(url.toString()).toBe(`${baseURL}${path}`);
    });

    it('should build URL with simple params', () => {
      const path = '/test';
      const params = { key: 'value' };
      const url = (client as any).buildURL(path, params);
      expect(url.toString()).toBe(`${baseURL}${path}?key=value`);
    });

    it('should handle array params', () => {
      const path = '/test';
      const params = { arr: ['value1', 'value2'] };
      const url = (client as any).buildURL(path, params);
      expect(url.toString()).toBe(`${baseURL}${path}?arr=value1&arr=value2`);
    });
  });

  describe('handleResponse', () => {
    it('should handle successful response', async () => {
      const mockData = { success: true };
      const response = new Response(JSON.stringify(mockData), { status: 200 });
      const result = await (client as any).handleResponse(response);
      expect(result).toEqual(mockData);
    });

    it('should handle error response', async () => {
      const errorMessage = 'Not Found';
      const response = new Response(JSON.stringify({ message: errorMessage }), {
        status: 404,
      });
      await expect((client as any).handleResponse(response)).rejects.toThrow(
        'CircleCI API Error',
      );
    });
  });

  describe('request timeout', () => {
    it('passes an abort signal to fetch', async () => {
      vi.mocked(global.fetch).mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
      await client.get('/test');
      const init = vi.mocked(global.fetch).mock.calls[0][1];
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    });

    it('fails when the API never answers', async () => {
      const slowClient = new HTTPClient(defaultBaseURL, apiPath, {
        headers,
        timeoutMs: 20,
      });
      vi.mocked(global.fetch).mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(init.signal?.reason),
            );
          }),
      );
      await expect(slowClient.get('/test')).rejects.toThrow(
        'CircleCI API request timed out after 20ms',
      );
    });

    it('fails when the response body stops arriving', async () => {
      const slowClient = new HTTPClient(defaultBaseURL, apiPath, {
        headers,
        timeoutMs: 20,
      });
      vi.mocked(global.fetch).mockImplementation((_url, init) => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"items":'));
            init?.signal?.addEventListener('abort', () =>
              controller.error(init.signal?.reason),
            );
          },
        });
        return Promise.resolve(new Response(body, { status: 200 }));
      });
      await expect(slowClient.post('/test', { a: 1 })).rejects.toThrow(
        'CircleCI API request timed out after 20ms',
      );
    });

    it('keeps API errors unchanged', async () => {
      vi.mocked(global.fetch).mockResolvedValue(
        new Response(JSON.stringify({ message: 'Not found' }), {
          status: 404,
        }),
      );
      await expect(client.get('/test')).rejects.toThrow(
        'CircleCI API Error: 404',
      );
    });
  });
});
