import { vi } from 'vitest';
import { setAuthToken, setOnUnauthorized, type ApiError } from './client';

// Everything the test needs is exposed on the mocked axios module object below.
vi.mock('axios', () => {
  let reqCb: ((config: any) => void) | null = null;
  let resRejCb: ((err: any) => void) | null = null;
  let lastCreateConfig: any = null;

  const mockAxios = {
    get lastCreateConfig() {
      return lastCreateConfig;
    },
    create: vi.fn((cfg: any) => {
      lastCreateConfig = cfg;
      const instance = {
        interceptors: {
          request: {
            use: (cb: any) => {
              reqCb = cb;
            },
          },
          response: {
            use: (_fulfilled: any, onRejected: any) => {
              resRejCb = onRejected;
            },
          },
        },
        get: vi.fn(),
        post: vi.fn(),
        put: vi.fn(),
        delete: vi.fn(),
      };
      return instance;
    }),
    get requestCb() {
      return reqCb;
    },
    get responseRej() {
      return resRejCb;
    },
  };

  return { __esModule: true, default: mockAxios, ...mockAxios };
});

import axios from 'axios';

beforeEach(() => {
  setAuthToken(null);
  setOnUnauthorized(null);
  vi.clearAllMocks();
  // reqCb / resRejCb are captured once when client.ts first loads; do not
  // reset them here, otherwise the captured interceptor callbacks are lost.
});

describe('API client', () => {
  it('is created with VITE_API_URL (default http://localhost:3000/api)', () => {
    expect((axios as any).lastCreateConfig).toEqual(
      expect.objectContaining({ baseURL: 'http://localhost:3000/api' }),
    );
  });

  it('sends Authorization Bearer header when a token is set', () => {
    const req = (axios as any).requestCb;
    expect(req).not.toBeNull();

    const c1: { headers: Record<string, string> } = { headers: {} };
    req!(c1);
    expect(c1.headers.Authorization).toBeUndefined();

    setAuthToken('abc');
    const c2: { headers: Record<string, string> } = { headers: {} };
    req!(c2);
    expect(c2.headers.Authorization).toBe('Bearer abc');
  });

  it('rejects with {statusCode, message, error} shape from the backend error body', async () => {
    const rej = (axios as any).responseRej;
    expect(rej).not.toBeNull();

    const backendError: ApiError = {
      statusCode: 409,
      message: 'Not enough seats',
      error: 'ConflictException',
    };
    await expect(rej!({ response: { status: 409, data: backendError } })).rejects.toEqual(
      backendError,
    );
  });

  it('rejects with a sensible shape when there is no response body (network error)', async () => {
    const rej = (axios as any).responseRej;
    await expect(rej({ message: 'Network Error' } as any)).rejects.toEqual({
      statusCode: 0,
      message: 'Network Error',
      error: 'Error',
    });
  });

  it('calls the onUnauthorized handler on 401 so AuthContext can log out', async () => {
    const handler = vi.fn();
    setOnUnauthorized(handler);
    const rej = (axios as any).responseRej;
    await expect(
      rej!({
        response: {
          status: 401,
          data: { statusCode: 401, message: 'Missing token', error: 'Unauthorized' },
        },
      }),
    ).rejects.toEqual({ statusCode: 401, message: 'Missing token', error: 'Unauthorized' });
    expect(handler).toHaveBeenCalled();
  });
});
