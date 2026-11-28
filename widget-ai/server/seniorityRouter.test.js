import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createSeniorityRouter } from './seniorityRouter.js';
import { createTimedCache } from './seniorityCache.js';
import { issueSenioritySession, readSenioritySession } from './senioritySession.js';
import { calculatePilotStats, calculateRetirementAnalysis, calculateUpgradeAnalysis,
  calculateAEAnalysis } from '../server-generated/seniorityAnalysis.js';

const pilot = (id, number, category = 'ATL320B') => ({
  employeeId: id, name: `Synthetic Pilot ${number}`, seniorityNumber: number,
  base: category.slice(0, 3), fleet: category.slice(3, -1), seat: category.slice(-1),
  category, retireDate: new Date('2040-01-01T00:00:00.000Z'),
});
const calculate = {
  overview: calculatePilotStats, retirement: calculateRetirementAnalysis,
  upgrade: calculateUpgradeAnalysis, ae: calculateAEAnalysis,
};
const dataset = () => ({
  pilots: [pilot('123456', 2), pilot('654321', 1), pilot('987654', 3, 'ATL320A')],
  bidData: [
    { base: 'ATL', fleet: '320', seat: 'A', period: 'MAR 2026', seniorityNumber: 3, isLineHolder: true },
    { base: 'ATL', fleet: '320', seat: 'A', period: 'NOV 2026', seniorityNumber: 3, isLineHolder: false },
  ],
  aeData: [{ employeeId: '654321' }],
  projectedAssignments: [{
    employeeId: '654321', currentCategory: 'ATL320B', newCategory: 'ATL320A',
    assignmentChanged: true, base: 'ATL', fleet: '320', seat: 'A',
    conversionDate: '2027-01-01', awardDate: '2026-11-01',
  }],
});

async function setup(t, options = {}) {
  let clock = 0, reads = 0;
  const data = dataset();
  const repository = {
    get: async () => { reads++; return data; },
    awardDates: async () => ['2026-11-01', '2026-03-01'],
    awards: async () => Array.from({ length: 31 }, (_, index) => ({
      employeeId: index === 0 ? '654321' : String(200000 + index),
      name: `Synthetic Award ${index}`, seniorityNumber: index + 1,
      category: 'ATL320A', retireDate: 'private-field-must-not-escape',
    })),
  };
  const app = express();
  app.use(express.json());
  app.use('/api/seniority', createSeniorityRouter({
    repository, calculate, now: () => clock, logger: {},
    getSessionSecret: () => 'synthetic-test-session-secret-not-a-real-credential',
    ...options,
  }));
  const server = app.listen(0);
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const base = `http://127.0.0.1:${server.address().port}/api/seniority`;
  const post = async (path, body = {}, cookie = '', headers = {}) => {
    const response = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
      body: JSON.stringify(body),
    });
    return { response, data: await response.json() };
  };
  const access = async (id = '123456') => {
    const result = await post('/access', { employeeId: id });
    return { ...result, cookie: result.response.headers.getSetCookie().at(-1)?.split(';')[0] || '' };
  };
  return { post, access, data, readCount: () => reads, tick: milliseconds => { clock += milliseconds; } };
}

test('unauthenticated and forged-cookie requests receive no pilot, date, or award data', async t => {
  const api = await setup(t);
  for (const path of ['/analysis', '/awards', '/award-dates']) {
    const result = await api.post(path, {}, 'wpt_seniority_session=forged');
    assert.equal(result.response.status, 401);
    assert.deepEqual(Object.keys(result.data), ['error']);
    assert.match(result.response.headers.get('cache-control'), /no-store/);
  }
  assert.equal(api.readCount(), 0);
});

test('ID gate rejects malformed/unknown IDs and cross-site requests without leaking lists', async t => {
  const api = await setup(t);
  assert.equal((await api.post('/access', { employeeId: '%' })).response.status, 400);
  assert.equal(api.readCount(), 0);
  assert.equal((await api.access('111111')).response.status, 403);
  assert.equal((await api.post('/access', { employeeId: '123456' }, '', {
    'Sec-Fetch-Site': 'cross-site',
  })).response.status, 403);
});

test('access returns only the entered pilot and opaque HttpOnly SameSite cookie', async t => {
  const api = await setup(t);
  const { response, data, cookie } = await api.access();
  assert.equal(response.status, 200);
  assert.deepEqual(Object.keys(data).sort(), ['expiresAt', 'options', 'pilot']);
  assert.equal(data.pilot.employeeId, '123456');
  assert.ok(!JSON.stringify(data).includes('654321'));
  assert.ok(!cookie.includes('123456'));
  assert.match(response.headers.getSetCookie().at(-1), /HttpOnly/);
  assert.match(response.headers.getSetCookie().at(-1), /SameSite=Strict/);
});

test('sessions expire absolutely, logout revokes access, and another lookup revokes the previous session', async t => {
  const api = await setup(t);
  const old = await api.access();
  const current = await api.post('/access', { employeeId: '654321' }, old.cookie);
  assert.equal(current.response.status, 200);
  assert.equal((await api.post('/analysis', { kind: 'overview' }, old.cookie)).response.status, 401);
  const newer = await api.access();
  api.tick(30 * 60 * 1000 + 1);
  assert.equal((await api.post('/award-dates', {}, newer.cookie)).response.status, 401);
  const last = await api.access();
  assert.equal((await api.post('/logout', {}, last.cookie)).response.status, 200);
  assert.equal((await api.post('/award-dates', {}, last.cookie)).response.status, 401);
});

test('all analyses return calculated summaries, never other pilots, assignments, or raw datasets', async t => {
  const api = await setup(t);
  const { cookie } = await api.access();
  for (const kind of Object.keys(calculate)) {
    const result = await api.post('/analysis', {
      kind, options: kind === 'upgrade' ? { targetBase: 'ATL', targetFleet: '320', targetSeat: 'A' } : {},
    }, cookie);
    assert.equal(result.response.status, 200, JSON.stringify(result.data));
    const output = JSON.stringify(result.data);
    for (const forbidden of ['654321', '987654', 'Synthetic Pilot 1', '"employeeId"', '"allPilots"', '"projectedAssignments"']) {
      assert.ok(!output.includes(forbidden), `${kind} exposed ${forbidden}`);
    }
  }
  assert.equal((await api.post('/analysis', {
    kind: 'overview', options: { pilot: { employeeId: '654321' } },
  }, cookie)).response.status, 400);
});

test('AE returns every matching award for one scroll view; full IDs and extra fields never leave', async t => {
  const api = await setup(t);
  const { cookie } = await api.access();
  const first = await api.post('/awards', { date: '2026-11-01' }, cookie);
  assert.equal(first.data.rows.length, 31);
  assert.equal(first.data.total, 31);
  assert.equal(first.data.rows[0].employeeId, '654***');
  assert.ok(!JSON.stringify(first.data).includes('654321'));
  assert.ok(!JSON.stringify(first.data).includes('private-field'));
  assert.equal(first.data.page, undefined);
  assert.equal(first.data.pageSize, undefined);
  assert.equal(first.data.rows.at(-1).name, 'Synthetic Award 30');
  const found = await api.post('/awards', { date: '2026-11-01', query: '654321' }, cookie);
  assert.equal(found.data.total, 1);
  assert.equal(found.data.rows[0].employeeId, '654***');
  const partial = await api.post('/awards', { date: '2026-11-01', query: '654' }, cookie);
  assert.equal(partial.data.total, 0);
  const named = await api.post('/awards', { date: '2026-11-01', query: 'Award 30' }, cookie);
  assert.equal(named.data.total, 1);
  assert.equal((await api.post('/awards', { date: 'bad', page: -1 }, cookie)).response.status, 400);
});

test('both the ID gate and protected endpoints rate-limit repeated attempts', async t => {
  const api = await setup(t, { gateLimit: 2, requestLimit: 2 });
  const { cookie } = await api.access();
  await api.access('111111');
  assert.equal((await api.access('111111')).response.status, 429);
  await api.post('/award-dates', {}, cookie);
  await api.post('/award-dates', {}, cookie);
  assert.equal((await api.post('/award-dates', {}, cookie)).response.status, 429);
});

test('live data errors are explicit, never cached backup successes', async t => {
  const api = await setup(t, { repository: { get: async () => { throw new Error('private provider detail'); } } });
  const result = await api.access();
  assert.equal(result.response.status, 503);
  assert.match(result.data.error, /No backup/);
  assert.ok(!result.data.error.includes('private provider detail'));
});

test('shared cache coalesces loads, expires, and refuses stale data after refresh failures', async () => {
  let calls = 0, clock = 0, fail = false;
  const cache = createTimedCache(async () => {
    calls++; if (fail) throw new Error('offline');
    return { version: calls };
  }, { ttl: 10, now: () => clock });
  const results = await Promise.all([cache.get(), cache.get(), cache.get()]);
  assert.equal(calls, 1); assert.equal(results[0], results[2]);
  clock = 11; assert.equal((await cache.get()).version, 2);
  clock = 22; fail = true;
  await assert.rejects(cache.get(), /offline/);
  fail = false; assert.equal((await cache.get()).version, 4);
  cache.invalidate(); assert.equal((await cache.get()).version, 5);
});

test('an in-flight load cannot restore an invalidated upload cache', async () => {
  let resolve;
  const cache = createTimedCache(() => new Promise(done => { resolve = done; }));
  const loading = cache.get();
  await Promise.resolve();
  cache.invalidate(); resolve({ old: true });
  await assert.rejects(loading, /Data changed/);
});

test('server calculations preserve standings, default newest bid period, and AE category movement', () => {
  const data = dataset();
  const input = { ...data, allPilots: data.pilots, pilot: data.pilots[0] };
  const overview = calculatePilotStats(input);
  assert.equal(overview.categoryRank, 2);
  assert.equal(overview.categoryTotal, 2);
  assert.equal(overview.totalPilots, 3);
  const upgrade = calculateUpgradeAnalysis({ ...input, targetBase: 'ATL', targetFleet: '320', targetSeat: 'A' });
  assert.equal(upgrade.selectedBidPeriod, 'NOV 2026');
  assert.equal(upgrade.scatterData.length, 1);
  assert.equal(upgrade.scatterData[0].status, 'Reserve');
  assert.equal(upgrade.upgradeProjection.rank, 1);
  assert.equal(upgrade.aeOutlook.pilotCount, 2);
  const ae = calculateAEAnalysis(input);
  assert.equal(ae.pilotImpact.outgoingSenior, 1);
  assert.equal(ae.categoryChanges.find(row => row.category === 'ATL320B').after, 1);
  assert.equal(ae.categoryChanges.find(row => row.category === 'ATL320A').after, 2);
  const retirement = calculateRetirementAnalysis(input);
  assert.equal(retirement.stats.retireDate.getUTCFullYear(), 2040);
  assert.equal(retirement.milestones.length, 4);
});

test('encrypted sessions reject tampering, wrong secrets and expiry without exposing IDs', () => {
  const secret = 'synthetic-shared-server-secret-for-tests';
  const token = issueSenioritySession('123456', 1800000, secret);
  assert.ok(!token.includes('123456'));
  assert.equal(readSenioritySession(token, secret, 0).employeeId, '123456');
  assert.equal(readSenioritySession(token, secret, 1800001), null);
  assert.equal(readSenioritySession(token.slice(0, 10) + 'XX' + token.slice(12), secret, 0), null);
  assert.equal(readSenioritySession(token, 'synthetic-different-secret-for-tests', 0), null);
  assert.equal(readSenioritySession(token, null, 0), null);
});

test('missing session configuration fails closed', async t => {
  const api = await setup(t, { getSessionSecret: () => undefined });
  assert.equal((await api.access()).response.status, 503);
});

test('a session is accepted by a separate server instance sharing the secret', async t => {
  const first = await setup(t);
  const second = await setup(t);
  const { cookie } = await first.access();
  assert.equal((await second.post('/analysis', { kind: 'overview' }, cookie)).response.status, 200);
});
