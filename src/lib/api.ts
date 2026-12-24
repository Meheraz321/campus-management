const VERCEL_API_BASE = 'https://campus-management-flax.vercel.app';
const AUTH_TOKEN_KEY = 'academia_session_token';

export function getStoredAuthToken(): string | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null | undefined): void {
  try {
    if (typeof window === 'undefined') return;
    if (token && token.trim()) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token.trim());
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors in restricted WebView
  }
}

export function resolveApiUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;

  const isCapacitorOrLocal =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'file:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const normalizedPath = url.startsWith('/') ? url : `/${url}`;
  return isCapacitorOrLocal ? `${VERCEL_API_BASE}${normalizedPath}` : normalizedPath;
}

export async function rawApiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const resolvedUrl = resolveApiUrl(url);
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  const token = getStoredAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(resolvedUrl, {
    ...options,
    headers,
    credentials: 'include',
  });
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const resolvedUrl = resolveApiUrl(url);
  const headers = new Headers(options.headers || {});
  headers.set('X-Requested-With', 'XMLHttpRequest');

  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const token = getStoredAuthToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(resolvedUrl, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (err: any) {
    const netErr: any = new Error(
      `Network error reaching ${resolvedUrl}: ${err?.message || 'Failed to fetch'}`
    );
    netErr.status = 0;
    netErr.code = 'NETWORK_ERROR';
    throw netErr;
  }

  const text = await res.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const err: any = new Error(
      data?.error || data?.message || `Request failed (${res.status}) on ${resolvedUrl}`
    );
    err.status = res.status;
    err.code = data?.code;
    throw err;
  }

  const returnedToken = data?.token || data?.sessionToken || data?.accessToken;
  if (typeof returnedToken === 'string' && returnedToken.trim()) {
    setStoredAuthToken(returnedToken);
  }

  return data as T;
}
