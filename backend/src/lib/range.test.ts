import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRange } from './range';

describe('parseRange', () => {
  it('parses open, closed, and suffix ranges', () => {
    assert.deepEqual(parseRange('bytes=0-', 100), { start: 0, end: 99 });
    assert.deepEqual(parseRange('bytes=10-20', 100), { start: 10, end: 20 });
    assert.deepEqual(parseRange('bytes=-15', 100), { start: 85, end: 99 });
  });

  it('rejects ranges that start past the end', () => {
    assert.equal(parseRange('bytes=100-120', 100), 'unsatisfiable');
  });
});
