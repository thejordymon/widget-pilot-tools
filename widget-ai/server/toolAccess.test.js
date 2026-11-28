import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import express from 'express';
import { createToolAccess, protectToolApis } from './toolAccess.js';

async function setup(t, options = {}) {
    let clock = Date.now(), passcode = 'synthetic-test-only-code', calls = 0;
    const access = createToolAccess({ getPasscode: () => passcode, now: () => clock, ...options });
    const app = express();
    app.use(express.json());
    app.use('/api/admin', access.router);
    app.use('/api', protectToolApis(access.requireAccess));
    app.all('/api/*', (_req, res) => { calls++; res.json({ success: true }); });
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
    const root = `http://127.0.0.1:${server.address().port}`;
    const request = (path, body, headers = {}, method = body === undefined ? 'GET' : 'POST') =>
        fetch(`${root}${path}`, { method, headers: { 'Content-Type': 'application/json', ...headers },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const login = () => request('/api/admin/auth', { passcode });
    return { request, login, advance: ms => clock += ms, rotate: value => passcode = value, calls: () => calls };
}

test('all tool APIs and upload routes fail closed without an admin session', async t => {
    const api = await setup(t);
    for (const path of ['/pwa-expert', '/pas-normalize', '/reroute-calculator', '/seniority/access',
        '/seniority/analysis', '/seniority/awards', '/admin/upload/pilots', '/admin/upload/ae-awards',
        '/admin/seniority-status', '/a-future-tool', '/PWA-EXPERT', '/seniority/award-dates']) {
        const response = await api.request(`/api${path}`, {});
        assert.equal(response.status, 401, path);
        assert.equal(response.headers.get('X-WPT-Locked'), '1');
        assert.equal((await response.json()).code, 'TOOLS_LOCKED');
    }
    assert.equal(api.calls(), 0);
    assert.equal((await api.request('/api/feedback', {})).status, 200);
    assert.equal((await api.request('/api/health')).status, 200);
});

test('code is checked on server; cookie and per-tab bearer authorize all tool APIs', async t => {
    const api = await setup(t);
    assert.deepEqual(await (await api.request('/api/admin/session')).json(), { authenticated: false });
    assert.equal((await api.request('/api/admin/auth', { passcode: 'wrong' })).status, 401);
    assert.equal((await api.request('/api/admin/auth', { passcode: {} })).status, 400);
    const response = await api.login();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    const body = await response.json();
    assert.ok(body.token);
    assert.ok(!JSON.stringify(body).includes('synthetic-test-only-code'));
    assert.ok(!cookie.includes('synthetic-test-only-code'));
    for (const headers of [{ Cookie: cookie.split(';')[0] }, { Authorization: `Bearer ${body.token}` }]) {
        assert.equal((await api.request('/api/pwa-expert', {}, headers)).status, 200);
        assert.equal((await api.request('/api/admin/upload/pilots', {}, headers)).status, 200);
        assert.equal((await (await api.request('/api/admin/session', undefined, headers)).json()).authenticated, true);
        assert.equal((await api.request('/api/pwa-expert', {}, { ...headers, 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    }
    assert.equal((await api.request('/api/pwa-expert', {}, { Authorization: `Bearer ${body.token}x` })).status, 401);
});

test('expiry, logout, and changing the existing passcode revoke tool and upload access', async t => {
    const api = await setup(t);
    const { token } = await (await api.login()).json();
    const headers = { Authorization: `Bearer ${token}` };
    const logout = await api.request('/api/admin/logout', {}, headers);
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /wpt_tool_access=;/);
    assert.equal((await api.request('/api/admin/upload/pilots', {}, headers)).status, 401);
    assert.equal((await api.request('/api/seniority/analysis', {}, headers)).status, 401);
    const next = await (await api.login()).json();
    assert.notEqual(next.token, token);
    api.advance(24 * 60 * 60 * 1000 + 1);
    assert.equal((await api.request('/api/pwa-expert', {}, { Authorization: `Bearer ${next.token}` })).status, 401);
    const current = await (await api.login()).json();
    api.rotate('different-synthetic-code');
    assert.equal((await api.request('/api/pwa-expert', {}, { Authorization: `Bearer ${current.token}` })).status, 401);
});

test('rate limits, missing configuration, and cross-site sign-in are rejected', async t => {
    const api = await setup(t, { attempts: 2 });
    assert.equal((await api.request('/api/admin/auth', { passcode: 'x' })).status, 401);
    assert.equal((await api.request('/api/admin/auth', { passcode: 'x' })).status, 401);
    assert.equal((await api.login()).status, 429);
    const missing = await setup(t, { getPasscode: () => undefined });
    assert.equal((await missing.request('/api/admin/auth', { passcode: 'x' })).status, 503);
    assert.equal((await missing.request('/api/pwa-expert', {})).status, 401);
    assert.equal((await missing.request('/api/admin/auth', { passcode: 'x' }, { 'Sec-Fetch-Site': 'cross-site' })).status, 403);
});
