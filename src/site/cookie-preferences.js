export const COOKIE_PREFERENCE_KEY = 'tfm_cookie_preferences';
export const COOKIE_PREFERENCE_LIFETIME = 180 * 24 * 60 * 60 * 1000;

export function readCookiePreference(storage, now = Date.now()) {
  try {
    const value = JSON.parse(storage.getItem(COOKIE_PREFERENCE_KEY));
    return value?.version === 1 && typeof value.analytics === 'boolean' &&
      Number.isFinite(value.expiresAt) && value.expiresAt > now ? value : null;
  } catch { return null; }
}

export function saveCookiePreference(storage, analytics, now = Date.now()) {
  const value = { version: 1, analytics: analytics === true, expiresAt: now + COOKIE_PREFERENCE_LIFETIME };
  try { storage.setItem(COOKIE_PREFERENCE_KEY, JSON.stringify(value)); } catch { /* The current page still honours the choice when browser storage is unavailable. */ }
  return value;
}
