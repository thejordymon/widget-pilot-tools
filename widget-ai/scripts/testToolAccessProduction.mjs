// Isolated production-process check. Synthetic credentials and NO database/AI
// connection; never signs into the user's running app.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const probe = net.createServer();
probe.listen(0, '127.0.0.1');
await once(probe, 'listening');
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: String(port), NODE_ENV: 'production',
        ADMIN_PASSCODE: 'synthetic-test-only-code', GEMINI_API_KEY: '',
        SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '' },
    stdio: 'ignore',
});
try {
    const root = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let i = 0; i < 100; i++) {
        try { ready = (await fetch(`${root}/api/health`)).ok; } catch { /* Booting. */ }
        if (ready) break;
        if (server.exitCode !== null) throw Error('Isolated production server exited.');
        await delay(100);
    }
    assert.equal(ready, true);
    const paths = ['/time-card-summarizer', '/payback-calculator', '/pwa-expert',
        '/reroute-calculator', '/pas-analyzer', '/seniority-analyzer'];
    const retiredOffer = await fetch(`${root}/widgetaccept`, { redirect: 'manual' });
    assert.equal(retiredOffer.status, 301);
    assert.equal(retiredOffer.headers.get('location'), '/');
    for (const path of paths) {
        const response = await fetch(root + path, { redirect: 'manual' });
        assert.equal(response.status, 302, path);
        assert.equal(response.headers.get('location'), '/');
    }
    const login = await fetch(`${root}/api/admin/auth`, { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passcode: 'synthetic-test-only-code' }) });
    assert.equal(login.status, 200);
    const { token } = await login.json();
    const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    for (const path of paths) assert.equal((await fetch(root + path, { headers })).status, 200, path);
    // These paths prove the real handlers are behind auth without running tools.
    assert.equal((await fetch(`${root}/api/admin/seniority-status`, { headers })).status, 503);
    assert.equal((await fetch(`${root}/api/reroute-calculator`, { method: 'POST', headers, body: '{}' })).status, 410);
    await fetch(`${root}/api/admin/logout`, { method: 'POST', headers });
    assert.equal((await fetch(`${root}/api/admin/seniority-status`, { headers })).status, 401);
    console.log('PASS: production tool URLs redirect while locked, open with synthetic access, and lock again; reroute remains deactivated.');
} finally {
    server.kill('SIGTERM');
    await once(server, 'exit');
}
