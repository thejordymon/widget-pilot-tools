import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanId, selectLatestPilotSnapshotRows, excludeRetiredPilotRows } from './dataProcessor.js';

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

test('excludes past retirement dates only after selecting the latest row', () => {
  const retiredNow = { employee_id: '123456', snapshot_date: '2026-09-25', retire_date: '2026-09-29' };
  const olderUnretired = { employee_id: '123456', snapshot_date: '2026-08-10', retire_date: '2027-01-01' };
  const retiredEarlier = { employee_id: '234567', snapshot_date: '2026-08-10', retire_date: '2026-02-01' };
  const retiresToday = { employee_id: '345678', snapshot_date: '2026-08-10', retire_date: '2026-09-30' };
  const future = { employee_id: '456789', snapshot_date: '2026-08-10', retire_date: '2026-10-01' };
  const noDate = { employee_id: '567890', snapshot_date: '2026-08-10', retire_date: null };

  assert.deepEqual(
    excludeRetiredPilotRows(
      selectLatestPilotSnapshotRows([retiredNow, olderUnretired, retiredEarlier, retiresToday, future, noDate]),
      '2026-09-30'
    ),
    [retiresToday, future, noDate]
  );
});