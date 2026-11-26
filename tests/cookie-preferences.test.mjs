import test from 'node:test';
import assert from 'node:assert/strict';
import {COOKIE_PREFERENCE_KEY, COOKIE_PREFERENCE_LIFETIME, readCookiePreference, saveCookiePreference} from '../src/site/cookie-preferences.js';

test('cookie choice expires, preserves refusal and tolerates unavailable storage', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,value) };
  const now = 1000;
  assert.equal(readCookiePreference(storage,now),null);
  saveCookiePreference(storage,false,now);
  assert.equal(readCookiePreference(storage,now+1).analytics,false);
  assert.equal(readCookiePreference(storage,now+COOKIE_PREFERENCE_LIFETIME),null);
  storage.setItem(COOKIE_PREFERENCE_KEY,'{"version":1,"analytics":"yes","expiresAt":99999}');
  assert.equal(readCookiePreference(storage,now),null);
  const unavailable = { getItem: () => {throw Error('blocked')}, setItem: () => {throw Error('blocked')} };
  assert.equal(readCookiePreference(unavailable,now),null);
  assert.equal(saveCookiePreference(unavailable,true,now).analytics,true);
  assert.deepEqual(Object.keys(saveCookiePreference(storage,true,now)).sort(),['analytics','expiresAt','version']);
});
