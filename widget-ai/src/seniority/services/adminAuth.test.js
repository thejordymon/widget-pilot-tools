import test from 'node:test';
import assert from 'node:assert/strict';
import { setAdminToken, getAdminToken, toolFetch, getAccessSession } from './adminAuth.js';

function fixture(t) {
    const storage = new Map();
    let events = 0;
    const originals = { window: globalThis.window, sessionStorage: globalThis.sessionStorage, fetch: globalThis.fetch };
    globalThis.window = { dispatchEvent: () => events++ };
    globalThis.sessionStorage = { getItem: key => storage.get(key) || null,
        setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
    t.after(() => Object.assign(globalThis, originals));
    return { events: () => events };
}

test('late authorization failures cannot clear a newer successful login', async t => {
    const env = fixture(t);
    let respond;
    globalThis.fetch = (_url, options) => {
        assert.equal(options.headers.Authorization, 'Bearer old-synthetic-token');
        assert.equal(options.credentials, 'same-origin');
        return new Promise(resolve => respond = resolve);
    };
    setAdminToken('old-synthetic-token');
    const old = toolFetch('/api/pwa-expert');
    setAdminToken('new-synthetic-token');
    respond(new Response('{}', { status: 401, headers: { 'X-WPT-Locked': '1' } }));
    await old;
    assert.equal(getAdminToken(), 'new-synthetic-token');
    assert.equal(env.events(), 0);
    globalThis.fetch = async () => new Response('{}', { status: 401, headers: { 'X-WPT-Locked': '1' } });
    await toolFetch('/api/pwa-expert');
    assert.equal(getAdminToken(), null);
    assert.equal(env.events(), 1);
});

test('a session check started before login cannot discard the new token', async t => {
    fixture(t);
    let respond;
    globalThis.fetch = () => new Promise(resolve => respond = resolve);
    const pending = getAccessSession();
    setAdminToken('new-synthetic-token');
    respond(new Response(JSON.stringify({ authenticated: false })));
    await pending;
    assert.equal(getAdminToken(), 'new-synthetic-token');
});
