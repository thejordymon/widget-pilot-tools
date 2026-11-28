import test from 'node:test';
import assert from 'node:assert/strict';
import { maskEmployeeId } from './employeeIdPrivacy.js';

test('AE employee IDs hide their last three characters, including leading-zero IDs', () => {
  assert.equal(maskEmployeeId('123456'), '123***');
  assert.equal(maskEmployeeId('001234'), '001***');
  assert.equal(maskEmployeeId(123456), '123***');
  assert.equal(maskEmployeeId(' 123456 '), '123***');
});

test('missing and unusually short IDs never expose their final digits', () => {
  for (const value of [null, undefined, '', '  ']) assert.equal(maskEmployeeId(value), '-');
  for (const value of ['1', '12', '123']) assert.equal(maskEmployeeId(value), '***');
});

test('masking does not change canonical IDs or prevent existing full-ID search', () => {
  const awards = [{ employeeId: '001234' }, { employeeId: '567890' }];
  const before = structuredClone(awards);
  assert.deepEqual(awards.map(award => maskEmployeeId(award.employeeId)), ['001***', '567***']);
  assert.equal(awards.filter(award => award.employeeId.toLowerCase().includes('001234')).length, 1);
  assert.deepEqual(awards, before);
});
