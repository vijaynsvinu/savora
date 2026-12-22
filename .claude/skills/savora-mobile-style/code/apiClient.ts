import { env } from '../config/env';
import { getToken, removeToken } from './secureStorage';

// The only file that knows about HTTP. Every failure leaves here as an ApiError whose
// message is safe to show in an Alert.

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const REQUEST_TIMEOUT_MS = 15000;

// Set by the auth store at startup, so a 401 can send the user to sign-in from here
let onUnauthorized: () => void = () => {};

export const setOnUnauthorized = (callback: () => void): void => {
  onUnauthorized = callback;
};

interface IRequestOptions {
  params?: Record<string, string | number | undefined>;
  body?: any;
}

const buildUrl = (
  path: string,
  params?: Record<string, string | number | undefined>,
): string => {
  const url = new URL(path, env.API_URL);

  for (const [key, value] of Object.entries(params || {})) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  return url.toString();
};

const request = async (
  method: string,
  path: string,
  options: IRequestOptions = {},
): Promise<{ data: any }> => {
  const token = await getToken();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;

  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error: any) {
    if (error.name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Try again.', 0);
    }

    throw new ApiError('No internet connection.', 0);
  } finally {
    clearTimeout(timeoutId);
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401) {
      await removeToken();
      onUnauthorized();
    }

    throw new ApiError(
      body?.message || 'Something went wrong. Please try again.',
      response.status,
    );
  }

  return { data: body?.data };
};

export const apiClient = {
  get: (path: string, options?: IRequestOptions) =>
    request('GET', path, options),
  post: (path: string, body?: any) => request('POST', path, { body }),
  patch: (path: string, body?: any) => request('PATCH', path, { body }),
  delete: (path: string) => request('DELETE', path),
};
