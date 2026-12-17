import BaseUrl from '../../hooks/baseUrl.js';

// A browser credential belongs to one API and one account on this frontend origin.
export function createTrustedBrowserStore(apiUrl, storage, now = Date.now) {
  const api = new URL(apiUrl).href.replace(/\/+$/, '');
  const keyFor = username => typeof username === 'string' && username.trim()
    ? `ph:trusted-browser:${encodeURIComponent(api)}:${encodeURIComponent(username.trim().toLowerCase())}` : null;

  const remove = username => {
    try {
      const key = keyFor(username);
      if (key) storage.removeItem(key);
    } catch { /* Storage may be unavailable; server-side expiration still applies. */ }
  };

  return {
    read(username) {
      try {
        const key = keyFor(username);
        if (!key) return null;
        const record = JSON.parse(storage.getItem(key));
        if (typeof record?.token === 'string' && record.token.trim()
          && Number.isFinite(record.expiresAt) && record.expiresAt > now()) return record.token;
        remove(username);
      } catch { remove(username); }
      return null;
    },
    write(username, token, expiresAt) {
      const deadline = typeof expiresAt === 'string' ? Date.parse(expiresAt) : NaN;
      try {
        const key = keyFor(username);
        if (!key || typeof token !== 'string' || !token.trim() || !Number.isFinite(deadline) || deadline <= now()) {
          remove(username);
          return false;
        }
        storage.setItem(key, JSON.stringify({ token, expiresAt: deadline }));
        return true;
      } catch { return false; }
    },
    remove,
  };
}

function browserStore() {
  try { return createTrustedBrowserStore(BaseUrl, window.localStorage); }
  catch { return null; }
}

export function getTrustedBrowserToken(username) {
  return browserStore()?.read(username) ?? null;
}

export function saveTrustedBrowserToken(username, token, expiresAt) {
  return browserStore()?.write(username, token, expiresAt) ?? false;
}

export function forgetTrustedBrowser(username) {
  browserStore()?.remove(username);
}
