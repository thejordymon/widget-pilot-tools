import assert from 'node:assert/strict';
import test from 'node:test';
import { DataService } from './DataService.js';

function serviceWith(handler, configured = true) {
    const calls = [];
    const client = {
        from(table) {
            const request = { table };
            const builder = {
                select(columns, options) { Object.assign(request, { columns, options }); return this; },
                order() { return this; },
                range(from, to) { Object.assign(request, { from, to }); return this; },
                eq(column, value) { Object.assign(request, { column, value }); return this; },
                limit() { return this; },
                maybeSingle() { request.single = true; return this; },
                then(resolve, reject) {
                    calls.push(request);
                    return Promise.resolve().then(() => handler(request)).then(resolve, reject);
                },
            };
            return builder;
        },
    };
    return {
        service: new DataService({
            client, isConfigured: () => configured,
            upload: () => assert.fail('Read tests must not upload anything.'),
        }),
        calls,
    };
}
const readers = [
    service => service.fetchAllRows('pilots'),
    service => service.fetchPilotSnapshots(),
    service => service.fetchLatestPilotRows(),
    service => service.fetchLatestPilots(),
    service => service.fetchLatestProjections(),
    service => service.fetchLatestBidData(),
    service => service.fetchProjectedAssignments(),
    service => service.fetchAEAwardDates(),
    service => service.fetchAEDataByDate('2026-10-01'),
    service => service.fetchLatestAEData(),
];
const pilot = {
    employee_id: '000001', seniority_number: 1, name: 'Synthetic Example',
    base: 'ATL', fleet: '320', seat: 'A', hire_date: '2020-01-01',
    retire_date: '2090-01-01', snapshot_date: '2026-10-26T00:00:00Z',
};

test('every seniority reader rejects missing configuration without querying or requesting local files', async () => {
    const { service, calls } = serviceWith(() => assert.fail('No database query expected.'), false);
    const original = globalThis.fetch;
    globalThis.fetch = () => assert.fail('No local CSV or backup request is allowed.');
    try {
        for (const read of readers) await assert.rejects(read(service), /not configured/);
        assert.equal(calls.length, 0);
        assert.equal(service.fetchLocalPilots, undefined);
        assert.equal(service.fetchLocalProjections, undefined);
        assert.equal(service.fetchLocalBidData, undefined);
    } finally { globalThis.fetch = original; }
});

test('network and authorization failures are never returned as empty/backup datasets', async () => {
    for (const code of ['NETWORK_ERROR', '42501']) {
        const { service } = serviceWith(() => ({ data: null, error: { code, message: 'Synthetic query failure' } }));
        for (const read of readers) {
            await assert.rejects(read(service), error => error.code === code);
        }
    }
});

test('a failed later page rejects the entire dataset instead of returning partial rows', async () => {
    const { service } = serviceWith(request => request.from === 0
        ? { data: Array.from({ length: 1000 }, () => ({})), error: null }
        : { data: null, error: new Error('Later page failed') });
    await assert.rejects(service.fetchLatestBidData(), /Later page failed/);
});

test('an empty live pilot list is an explicit unavailable state, not bundled/default pilots', async () => {
    const { service } = serviceWith(() => ({ data: [], count: 0, error: null }));
    await assert.rejects(service.fetchLatestPilots(), /No live pilot records/);
});

test('successfully empty optional datasets remain empty rather than being treated as outages', async () => {
    const { service } = serviceWith(request => ({ data: request.single ? null : [], error: null }));
    for (const read of [
        service => service.fetchLatestProjections(), service => service.fetchLatestBidData(),
        service => service.fetchProjectedAssignments(), service => service.fetchAEAwardDates(),
        service => service.fetchAEDataByDate('2026-10-01'), service => service.fetchLatestAEData(),
    ]) assert.deepEqual(await read(service), []);
});

test('a missing latest-pilot view only uses another query to the same live database', async () => {
    const { service, calls } = serviceWith(request => request.table === 'v_latest_pilots'
        ? { data: null, error: { code: 'PGRST205' } }
        : { data: [pilot], count: 1, error: null });
    const rows = await service.fetchLatestPilots();
    assert.equal(rows[0].employeeId, '000001');
    assert.deepEqual(calls.map(call => call.table), ['v_latest_pilots', 'pilots']);
});

test('retry after a failed pilot load performs a fresh live query', async () => {
    let fails = true;
    const { service } = serviceWith(() => fails
        ? { error: new Error('Offline'), data: null }
        : { data: [pilot], count: 1, error: null });
    await assert.rejects(service.fetchLatestPilots(), /Offline/);
    fails = false;
    assert.equal((await service.fetchLatestPilots())[0].name, 'Synthetic Example');
});
