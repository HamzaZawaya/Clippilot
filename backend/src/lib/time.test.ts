import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { formatClock, parseTimestamp } from './time';

describe('parseTimestamp', () => {
  it('reads seconds, mm:ss, and hh:mm:ss', () => {
    assert.equal(parseTimestamp('90'), 90);
    assert.equal(parseTimestamp('1:30'), 90);
    assert.equal(parseTimestamp('1:02:03'), 3723);
    assert.equal(parseTimestamp('01:02:03'), 3723);
    assert.equal(parseTimestamp('  40:00 '), 2400);
  });

  it('rejects empty and impossible clocks', () => {
    assert.equal(parseTimestamp(''), null);
    assert.equal(parseTimestamp('abc'), null);
    assert.equal(parseTimestamp('1:60'), null);
    assert.equal(parseTimestamp('1:2:3:4'), null);
  });
});

describe('formatClock', () => {
  it('drops hours until they are needed', () => {
    assert.equal(formatClock(90), '1:30');
    assert.equal(formatClock(3723), '1:02:03');
  });
});
