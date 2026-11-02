import test from 'node:test';
import assert from 'node:assert/strict';
import { sortBidPeriods } from './bidPeriods.js';

test('bid periods are newest first across months and year boundaries', () => {
  assert.deepEqual(
    sortBidPeriods(['MAR 2026', 'JAN 2026', 'DEC 2025', 'NOV 2026', 'FEB 2026']),
    ['NOV 2026', 'MAR 2026', 'FEB 2026', 'JAN 2026', 'DEC 2025']
  );
});

test('all twelve months follow calendar order rather than alphabetical order', () => {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
    'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  assert.deepEqual(
    sortBidPeriods(months.map(month => `${month} 2026`)),
    [...months].reverse().map(month => `${month} 2026`)
  );
});

test('month names are case insensitive and original labels are preserved', () => {
  assert.deepEqual(
    sortBidPeriods([' mar 2026 ', 'September 2026', 'SEPT 2025']),
    ['September 2026', ' mar 2026 ', 'SEPT 2025']
  );
});

test('periods are deduplicated without mutating source data or inventing dates', () => {
  const periods = ['TBD', 'MAR 2026', '', null, 'MAR 2026', 'Unknown'];
  const original = [...periods];
  assert.deepEqual(sortBidPeriods(periods), ['MAR 2026', 'TBD', 'Unknown']);
  assert.deepEqual(periods, original);
  assert.deepEqual(sortBidPeriods([]), []);
});
