import { getPermitApiUrl, getPermitOriginUrl } from '#src/config.js';

interface ApiResponse<T> {
  headers: Headers;
  response: T;
  status: number;
  error: string | null;
}

export const apiCall = async <T = any>(
  endpoint: string,
  token: string,
  cookie?: string | null | undefined,
  method = 'GET',
  request: { body?: string; signal?: AbortSignal | undefined } = {},
): Promise<ApiResponse<T>> => {
  const defaultResponse: ApiResponse<T> = {
    headers: new Headers(),
    response: {} as T,
    status: -1,
    error: null,
  };

  const options: RequestInit = {
    method,
    headers: {
      Accept: '*/*',
      Origin: getPermitOriginUrl(),
      Authorization: `Bearer ${token}`,
      Cookie: cookie ?? '',
      'Content-Type': 'application/json',
    },
  };

  if (request.body) options.body = request.body;
  if (request.signal) options.signal = request.signal;

  try {
    const res = await fetch(`${getPermitApiUrl()}/${endpoint}`, options);

    if (res.ok) {
      if (res.status !== 204 && res.status !== 205) {
        defaultResponse.response = (await res.json()) as T;
      }
      defaultResponse.headers = res.headers;
      defaultResponse.status = res.status;
    } else {
      const errorText = await res.json();
      defaultResponse.error = `Request failed with status ${res.status}: ${errorText.message ?? errorText.detail}`;
      defaultResponse.status = res.status;
    }
  } catch (error: unknown) {
    defaultResponse.error = error instanceof Error ? error.message : 'Unknown fetch error occurred';
  }
  return defaultResponse;
};
