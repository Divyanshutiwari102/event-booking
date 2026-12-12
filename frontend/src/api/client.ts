import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';

/**
 * Shape the backend always returns for failures:
 * { "statusCode": <int>, "message": "<clear message>", "error": "<short code>" }
 */
export interface ApiError {
  statusCode: number;
  message: string;
  error: string;
}

/** Token handed in by AuthContext after login; null until then / after logout. */
let authToken: string | null = null;
/** Called by the response interceptor on a 401 so AuthContext can log out the user. */
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

function extractError(err: unknown): ApiError {
  const response = (err as { response?: { status?: number; data?: Partial<ApiError> } }).response;
  const status = response?.status ?? 0;
  const data = response?.data;
  return {
    statusCode: status,
    message: data?.message ?? (err as Error)?.message ?? 'Request failed',
    error: data?.error ?? 'Error',
  };
}

const baseURL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

const client = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
});

client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (authToken) {
    config.headers.Authorization = `Bearer ${authToken}`;
  }
  return config;
});

client.interceptors.response.use(
  (res: any) => res,
  (err: AxiosError<ApiError>) => {
    if (err.response?.status === 401 && onUnauthorized) {
      onUnauthorized();
    }
    return Promise.reject(extractError(err));
  },
);

export default client;
