// The only file that knows about HTTP. Every failure leaves here as an ApiError
// whose message is safe to show to the user.

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const BASE_URL = import.meta.env.VITE_API_URL;

interface IRequestOptions {
  params?: Record<string, string | number | undefined>;
  body?: any;
  signal?: AbortSignal;
}

const buildUrl = (
  path: string,
  params?: Record<string, string | number | undefined>,
): string => {
  const url = new URL(path, BASE_URL);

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
  const token = localStorage.getItem('token');

  let response: Response;

  try {
    response = await fetch(buildUrl(path, options.params), {
      method,
      signal: options.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (error: any) {
    // A cancelled request is not a failure, let the caller see it as-is
    if (error.name === 'AbortError') throw error;

    throw new ApiError("Can't reach the server. Check your connection.", 0);
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    // 401 is handled here once, so no screen has to
    if (response.status === 401) {
      localStorage.removeItem('token');
      window.location.assign('/signin');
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
  post: (path: string, body?: any, options?: IRequestOptions) =>
    request('POST', path, { ...options, body }),
  patch: (path: string, body?: any, options?: IRequestOptions) =>
    request('PATCH', path, { ...options, body }),
  delete: (path: string, options?: IRequestOptions) =>
    request('DELETE', path, options),
};
