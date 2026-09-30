import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanId, selectLatestPilotSnapshotRows } from './dataProcessor.js';

test('uses the newest record for each pilot and retains pilots missing from the latest upload', () => {
  const current = { employee_id: '123456', snapshot_date: '2026-09-01', base: 'ATL' };
  const priorOnly = { employee_id: '054987', snapshot_date: '2026-08-01', base: 'DTW' };
  const superseded = { employee_id: '123456', snapshot_date: '2026-08-01', base: 'LAX' };

  assert.deepEqual(
    selectLatestPilotSnapshotRows([current, priorOnly, superseded]),
    [current, priorOnly]
  );
});

test('deduplicates normalized employee IDs and ignores rows without an ID', () => {
  const current = { employee_id: '001167', snapshot_date: '2026-09-01' };
  const legacy = { employee_id: '0001167', snapshot_date: '2026-08-01' };
  const missingId = { employee_id: '', snapshot_date: '2026-09-01' };
  const olderOnly = { employee_id: '54987', snapshot_date: '2026-08-01' };

  const selected = selectLatestPilotSnapshotRows([current, missingId, legacy, olderOnly]);
  assert.deepEqual(selected, [current, olderOnly]);
  assert.deepEqual(selected.map(row => cleanId(row.employee_id)), ['001167', '054987']);
  assert.equal(selected.find(row => cleanId(row.employee_id) === '999999'), undefined);
});