import BaseUrl from '../../hooks/baseUrl';
import { GetToken } from './hooks/useToken.jsx';

export class AuthenticationError extends Error {
  constructor(message, status, code, retryAfterSeconds = 0) {
    super(message);
    this.name = 'AuthenticationError';
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

// Explicit tokens support independently hosted frontends without cross-origin cookies.
export async function authenticationRequest(path, { method = 'POST', body, authenticated = false, trustedBrowserToken, signal } = {}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timeout = setTimeout(abort, 30000);
  try {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const token = authenticated ? GetToken()?.token : null;
    if (token) headers.Authorization = token;
    if (trustedBrowserToken) headers['X-Trusted-Browser'] = trustedBrowserToken;
    const response = await fetch(`${BaseUrl}/Authentication/${path}`, {
      method, headers, credentials: 'omit', cache: 'no-store',
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
    if (!response.ok) {
      const retryHeader = response.headers.get('Retry-After');
      const retrySeconds = retryHeader && /^\d+$/.test(retryHeader)
        ? Number(retryHeader) : Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000);
      const messages = Object.values(data?.errors ?? {}).flat().filter(value => typeof value === 'string');
      const message = [messages[0], data?.message, data?.detail, data].find(value => typeof value === 'string' && value)
        || (response.status === 429 ? 'Too many attempts. Please wait before trying again.' : 'Unable to complete this request. Please try again.');
      throw new AuthenticationError(message, response.status, data?.code,
        Math.max(0, Number.isFinite(retrySeconds) ? retrySeconds : Number(data?.retryAfterSeconds) || 0));
    }
    return { data, status: response.status };
  } catch (error) {
    if (error instanceof AuthenticationError || signal?.aborted) throw error;
    throw new AuthenticationError(controller.signal.aborted
      ? 'The request timed out. Please try again.'
      : 'Unable to connect. Check your connection and try again.', 0, 'connection_error');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', abort);
  }
}

export function verificationChallenge(data) {
  const supported = ['email', 'totp', 'recovery_code'];
  if (!data?.challengeId || typeof data.challengeId !== 'string' || !supported.includes(data.method)
    || !Number.isFinite(data.expiresInSeconds) || data.expiresInSeconds <= 0
    || (data.codeLength !== undefined && (!Number.isInteger(data.codeLength) || data.codeLength < 6 || data.codeLength > 8))) {
    throw new Error('Unable to start verification. Please sign in again.');
  }
  const methods = Array.isArray(data.allowedMethods) ? data.allowedMethods.filter(method => supported.includes(method)) : [data.method];
  if (!methods.includes(data.method)) throw new Error('The verification response is invalid. Please sign in again.');
  return {
    ...data, allowedMethods: methods,
    expiresAt: Date.now() + data.expiresInSeconds * 1000,
    resendAt: Date.now() + Math.max(0, data.resendAfterSeconds ?? 60) * 1000,
  };
}

export function isAuthenticatedResponse(data, status) {
  return status === 200 && data?.status !== 'verification_required'
    && typeof data?.authToken?.token === 'string' && Boolean(data.authToken.token);
}
