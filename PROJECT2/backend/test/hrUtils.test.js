import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateNetPay, calculateWorkMinutes, weekdaysBetween } from '../src/hrUtils.js';

test('leave requests count weekdays inclusively and skip weekends', () => {
  assert.equal(weekdaysBetween('2026-07-03', '2026-07-06'), 2);
  assert.equal(weekdaysBetween('2026-07-04', '2026-07-05'), 0);
});

test('working time remains pending until checkout and rounds to minutes', () => {
  assert.equal(calculateWorkMinutes('2026-07-06T09:15:00Z', null), null);
  assert.equal(calculateWorkMinutes('2026-07-06T09:15:00Z', '2026-07-06T17:45:00Z'), 510);
});

test('net pay subtracts deductions from basic salary and allowances', () => {
  assert.equal(calculateNetPay(4200, 350, 550), 4000);
});
