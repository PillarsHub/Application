import assert from 'node:assert/strict';
import test from 'node:test';
import { createTrustedBrowserStore } from '../src/features/authentication/trustedBrowser.js';

function fixture(api = 'https://api.example.test') {
  const records = new Map();
  let time = Date.UTC(2030, 0, 1);
  const storage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, value),
    removeItem: key => records.delete(key),
  };
  return { store: createTrustedBrowserStore(api, storage, () => time), records, storage,
    advance: milliseconds => { time += milliseconds; }, expiresAt: new Date(time + 60000).toISOString() };
}

test('browser trust is scoped to normalized account and API, with no cross-account fallback', () => {
  const { store, storage, expiresAt } = fixture();
  assert.equal(store.write(' User@Example.test ', 'browser-secret', expiresAt), true);
  assert.equal(store.read('user@example.test'), 'browser-secret');
  assert.equal(store.read('another@example.test'), null);
  assert.equal(createTrustedBrowserStore('https://another-api.example.test', storage).read('user@example.test'), null);
  assert.equal(store.read(null), null);
});

test('reading browser trust does not extend its fixed expiration', () => {
  const { store, advance, expiresAt, records } = fixture();
  store.write('user@example.test', 'browser-secret', expiresAt);
  advance(59000);
  assert.equal(store.read('user@example.test'), 'browser-secret');
  advance(1000);
  assert.equal(store.read('user@example.test'), null);
  assert.equal(records.size, 0);
});

test('forgetting one account preserves other accounts on the browser', () => {
  const { store, expiresAt } = fixture();
  store.write('first@example.test', 'first-secret', expiresAt);
  store.write('second@example.test', 'second-secret', expiresAt);
  store.remove('first@example.test');
  assert.equal(store.read('first@example.test'), null);
  assert.equal(store.read('second@example.test'), 'second-secret');
});

test('corrupt, expired, and malformed credentials are rejected and cleared', () => {
  const { store, records, expiresAt } = fixture();
  for (const record of ['{invalid-json', '{}', '{"token":"secret","expiresAt":"2099-01-01"}', '{"token":1,"expiresAt":9999999999999}']) {
    store.write('user@example.test', 'browser-secret', expiresAt);
    records.set([...records.keys()][0], record);
    assert.equal(store.read('user@example.test'), null);
    assert.equal(records.size, 0);
  }
  assert.equal(store.write('user@example.test', 'secret', 'invalid-date'), false);
  assert.equal(store.write('user@example.test', 'secret', '2000-01-01T00:00:00Z'), false);
  assert.equal(store.write('user@example.test', '', expiresAt), false);
  assert.equal(store.write('', 'secret', expiresAt), false);
});

test('unavailable storage does not prevent password/verification login', () => {
  const fail = () => { throw new Error('Storage unavailable'); };
  const store = createTrustedBrowserStore('https://api.example.test', { getItem: fail, setItem: fail, removeItem: fail });
  assert.equal(store.read('user@example.test'), null);
  assert.equal(store.write('user@example.test', 'secret', '2099-01-01T00:00:00Z'), false);
  assert.doesNotThrow(() => store.remove('user@example.test'));
});
