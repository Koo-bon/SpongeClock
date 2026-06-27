import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASE,
  computeEndTimestamp,
  computeRemainingMs,
  getPhase,
  formatRemaining,
} from '../src/timer-core.js';

test('computeEndTimestamp duration mode adds durationMs to now', () => {
  const now = 1_000_000;
  assert.equal(computeEndTimestamp('duration', 600_000, now), 1_600_000);
});

test('computeEndTimestamp clock mode returns today target when still ahead', () => {
  const now = new Date(2026, 5, 27, 10, 0, 0).getTime();
  const end = computeEndTimestamp('clock', { hours: 15, minutes: 0 }, now);
  assert.equal(end, new Date(2026, 5, 27, 15, 0, 0).getTime());
});

test('computeEndTimestamp clock mode rolls to next day when target passed', () => {
  const now = new Date(2026, 5, 27, 16, 0, 0).getTime();
  const end = computeEndTimestamp('clock', { hours: 15, minutes: 0 }, now);
  assert.equal(end, new Date(2026, 5, 28, 15, 0, 0).getTime());
});

test('computeRemainingMs uses endTimestamp when running', () => {
  const state = { isPaused: false, endTimestamp: 5000 };
  assert.equal(computeRemainingMs(state, 2000), 3000);
});

test('computeRemainingMs uses pausedRemainingMs when paused', () => {
  const state = { isPaused: true, pausedRemainingMs: 7777, endTimestamp: 5000 };
  assert.equal(computeRemainingMs(state, 9_999_999), 7777);
});

test('getPhase classifies by thresholds', () => {
  assert.equal(getPhase(200_000), PHASE.CALM);
  assert.equal(getPhase(120_001), PHASE.CALM);
  assert.equal(getPhase(120_000), PHASE.WARNING);
  assert.equal(getPhase(30_001), PHASE.WARNING);
  assert.equal(getPhase(30_000), PHASE.URGENT);
  assert.equal(getPhase(1), PHASE.URGENT);
  assert.equal(getPhase(0), PHASE.DONE);
  assert.equal(getPhase(-5000), PHASE.DONE);
});

test('formatRemaining renders mm:ss zero-padded', () => {
  assert.equal(formatRemaining(504_000), '08:24');
  assert.equal(formatRemaining(5_000), '00:05');
  assert.equal(formatRemaining(0), '00:00');
});

test('formatRemaining renders +mm:ss when over time', () => {
  assert.equal(formatRemaining(-42_000), '+00:42');
  assert.equal(formatRemaining(-65_000), '+01:05');
});
