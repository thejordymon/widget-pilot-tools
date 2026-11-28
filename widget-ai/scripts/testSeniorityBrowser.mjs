// Start headless Chromium with --remote-debugging-port=9222, then run:
// node --experimental-websocket scripts/testSeniorityBrowser.mjs
// All protected responses below are synthetic; no live pilot ID is used.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { calculatePilotStats, calculateRetirementAnalysis, calculateUpgradeAnalysis,
  calculateAEAnalysis } from '../server-generated/seniorityAnalysis.js';

const target = await (await fetch('http://127.0.0.1:9222/json/new?about:blank', { method: 'PUT' })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener('open', resolve, { once: true }));
let seq = 0, expire = false, authorized = false, gateExpired = false;
const pending = new Map(), errors = [], calls = [];
const send = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++seq; pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const pilotRow = (id, seniorityNumber, seat = 'B') => ({
  employeeId: id, name: `Synthetic Pilot ${seniorityNumber}`, seniorityNumber,
  base: 'ATL', fleet: '320', seat, category: `ATL320${seat}`,
  retireDate: new Date('2040-01-01T00:00:00.000Z'),
});
const pilot = pilotRow('123456', 2);
const data = {
  pilot, allPilots: [pilot, pilotRow('654321', 1), pilotRow('987654', 3, 'A')],
  bidData: [{ base: 'ATL', fleet: '320', seat: 'A', period: 'NOV 2026', seniorityNumber: 3, isLineHolder: true }],
  aeData: [{ employeeId: '654321' }],
  projectedAssignments: [{
    employeeId: '654321', assignmentChanged: true, currentCategory: 'ATL320B', newCategory: 'ATL320A',
    base: 'ATL', fleet: '320', seat: 'A', conversionDate: '2027-01-01', awardDate: '2026-11-01',
  }],
};
const calculate = {
  overview: calculatePilotStats, retirement: calculateRetirementAnalysis,
  upgrade: calculateUpgradeAnalysis, ae: calculateAEAnalysis,
};
ws.addEventListener('message', async event => {
  const message = JSON.parse(event.data);
  if (message.id) {
    const wait = pending.get(message.id); pending.delete(message.id);
    if (message.error) wait?.reject(Error(message.error.message)); else wait?.resolve(message.result);
    return;
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(
    message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
  if (message.method === 'Network.requestWillBeSent' &&
      message.params.request.url.includes('supabase.co')) errors.push('Direct browser Supabase request');
  if (message.method !== 'Fetch.requestPaused') return;
  const { requestId, request } = message.params;
  const route = new URL(request.url).pathname, body = JSON.parse(request.postData || '{}');
  calls.push(route);
  let status = 200, result;
  try {
    if (route === '/api/admin/session') result = authorized
      ? { authenticated: true, expiresAt: Date.now() + 86400000 } : { authenticated: false };
    else if (route === '/api/admin/auth') {
      if (body.passcode === 'synthetic-test-only-code') {
        authorized = true;
        result = { token: 'synthetic-browser-test-token', expiresAt: Date.now() + 86400000 };
      } else { status = 401; result = { error: 'Incorrect passcode.' }; }
    } else if (route === '/api/admin/logout') { authorized = false; result = { success: true }; }
    else if (route === '/api/admin/seniority-status') result = { success: true, message: 'Connected' };
    else if (gateExpired) { status = 401; result = { error: 'Tools locked', code: 'TOOLS_LOCKED' }; }
    else if (expire) {
      status = 401; result = { error: 'Your access session has expired. Please enter your employee ID again.' };
    } else if (route.endsWith('/access')) result = { pilot, options: { bases: ['ATL'], fleets: ['320'] } };
    else if (route.endsWith('/analysis')) result = calculate[body.kind]({ ...data, ...body.options });
    else if (route.endsWith('/award-dates')) result = { dates: ['2026-11-01', '2026-03-01'] };
    else if (route.endsWith('/awards')) {
      const rows = Array.from({ length: 31 }, (_, index) => ({
        rowKey: String(index), name: `Synthetic Award ${index}`, employeeId: '654***',
        seniorityNumber: index + 1, category: 'ATL320A',
      }));
      result = {
        rows: body.query ? rows.slice(0, 1) : rows,
        total: body.query ? 1 : 31,
      };
    } else result = { success: true };
  } catch (error) { status = 500; result = { error: error.message }; }
  await send('Fetch.fulfillRequest', {
    requestId, responseCode: status, responseHeaders: [{ name: 'Content-Type', value: 'application/json' },
      ...(result.code === 'TOOLS_LOCKED' ? [{ name: 'X-WPT-Locked', value: '1' }] : [])],
    body: Buffer.from(JSON.stringify(result)).toString('base64'),
  }).catch(error => {
    // React Strict Mode and search cleanup can abort intercepted requests.
    if (!error.message.includes('Invalid InterceptionId')) errors.push(error.message);
  });
});
const evaluate = async expression => {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw Error(result.exceptionDetails.text);
  return result.result.value;
};
const waitFor = async expression => {
  for (let index = 0; index < 100; index++) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw Error(`Timed out: ${expression}\n${errors.join('\n')}`);
};
const click = text => evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(text)})?.click()`);
const setInput = (selector, value) => evaluate(`(()=>{
  const input=document.querySelector(${JSON.stringify(selector)});
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
})()`);
try {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/seniority/*' }, { urlPattern: '*/api/admin/*' }] });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.umami={track:()=>{}};' });
  await send('Page.navigate', { url: `https://${process.env.REPLIT_DEV_DOMAIN}/seniority-analyzer` });
  await waitFor(`!!document.querySelector('[aria-label="Admin settings"]:not(:disabled)')`);
  assert.equal(await evaluate('location.pathname'), '/');
  assert.equal(await evaluate(`document.querySelectorAll('[role="link"][aria-disabled="true"]').length`), 7);
  assert.equal(await evaluate(`document.body.textContent.includes('APB 26.17')`), true);
  await evaluate(`document.querySelector('[aria-label="Admin settings"]').click()`);
  await waitFor(`!!document.querySelector('input[aria-label="Admin passcode"]')`);
  await setInput('input[aria-label="Admin passcode"]', 'wrong-test-code');
  await click('Unlock');
  await waitFor(`document.body.textContent.includes('Incorrect passcode.')`);
  await setInput('input[aria-label="Admin passcode"]', 'synthetic-test-only-code');
  await click('Unlock');
  await waitFor(`document.body.textContent.includes('Lock tools')&&!!document.querySelector('a[href="/seniority-analyzer"]')`);
  // Reload must verify with the server, not trust sessionStorage alone.
  await send('Page.reload');
  await waitFor(`!!document.querySelector('a[href="/seniority-analyzer"]')`);
  await evaluate(`document.querySelector('a[href="/seniority-analyzer"]').click()`);
  await waitFor(`!!document.querySelector('input[aria-label="Employee ID"]')`);
  await new Promise(resolve => setTimeout(resolve, 600));
  assert.equal(calls.filter(path => path.startsWith('/api/seniority')).length, 0, 'No pilot request before ID entry');
  await click('Admin');
  await waitFor(`document.body.textContent.includes('Database Management')`);
  assert.equal(await evaluate(`!!document.querySelector('input[aria-label="Admin passcode"]')`), false);
  await click('Back');
  await setInput('input[aria-label="Employee ID"]', '123456');
  await click('Analyze My Seniority');
  await waitFor(`document.body.textContent.includes('Career Trajectory & Retirement')`);
  await click('Category Change');
  await waitFor(`document.body.textContent.includes('Historical Schedule Allocation')`);
  await click('AE Analysis');
  await waitFor(`document.body.textContent.includes('Overall Category Changes')`);
  await click('AE Awards');
  await waitFor(`document.querySelectorAll('tbody tr').length===31`);
  assert.ok(!(await evaluate(`document.querySelector('tbody').textContent`)).includes('654321'));
  assert.equal(await evaluate(`Array.from(document.querySelectorAll('button')).some(b=>['Next','Previous'].includes(b.textContent.trim()))`), false);
  assert.equal(await evaluate(`document.body.textContent.includes('Employee IDs are masked.')`), false);
  assert.equal(await evaluate(`(()=>{const box=document.querySelector('table').parentElement;return box.scrollHeight>box.clientHeight;})()`), true);
  await setInput('input[aria-label="Search AE awards"]', '654321');
  await waitFor(`document.querySelectorAll('tbody tr').length===1`);
  assert.ok((await evaluate(`document.querySelector('tbody').textContent`)).includes('654***'));
  await send('Emulation.setDeviceMetricsOverride', { width: 402, height: 874, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate('document.documentElement.scrollWidth>window.innerWidth'), false);
  expire = true;
  await setInput('input[aria-label="Search AE awards"]', '654320');
  await waitFor(`document.body.textContent.includes('Analyze My Seniority')&&document.body.textContent.includes('session expired')`);
  expire = false;
  await click('Home');
  await click('Lock tools');
  await waitFor(`document.querySelectorAll('[role="link"][aria-disabled="true"]').length===7`);
  assert.equal(await evaluate(`sessionStorage.getItem('wpt_admin_token')`), null);
  await evaluate(`document.querySelector('[aria-label="Admin settings"]').click()`);
  await waitFor(`!!document.querySelector('input[aria-label="Admin passcode"]')`);
  await setInput('input[aria-label="Admin passcode"]', 'synthetic-test-only-code');
  await click('Unlock');
  await waitFor(`!!document.querySelector('a[href="/seniority-analyzer"]')`);
  await evaluate(`document.querySelector('a[href="/seniority-analyzer"]').click()`);
  await waitFor(`!!document.querySelector('input[aria-label="Employee ID"]')`);
  gateExpired = true;
  await setInput('input[aria-label="Employee ID"]', '123456');
  await click('Analyze My Seniority');
  await waitFor(`document.querySelectorAll('[role="link"][aria-disabled="true"]').length===7`);
  assert.equal(await evaluate(`sessionStorage.getItem('wpt_admin_token')`), null);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    passed: true, checks: ['locked deep link redirects home', 'notice and seven disabled cards',
      'incorrect code rejected', 'server-confirmed unlock and reload', 'no duplicate upload gate',
      'no data requests before ID', 'all analysis tabs', 'all AE rows in one scroll view',
      'masked full-ID search', 'mobile layout', 'session expiry', 'lock clears access',
      'API authorization failure relocks the whole site'], apiRequests: calls.length,
  }));
} finally {
  await send('Page.close').catch(() => {});
  ws.close();
}
