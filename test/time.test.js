import test from 'node:test';
import assert from 'node:assert/strict';
import { formatRange, formatTimestamp, parseTimestamp } from '../src/time.js';

test('parses and formats timestamps', () => {
  assert.equal(parseTimestamp('01:07'), 67);
  assert.equal(parseTimestamp('1:02:03'), 3723);
  assert.equal(formatTimestamp(67), '01:07');
  assert.equal(formatTimestamp(3723), '1:02:03');
  assert.throws(() => parseTimestamp('67s'), /Invalid timestamp/);
});

test('formats ranges', () => {
  assert.equal(formatRange('00:14', '00:14'), '00:14');
  assert.equal(formatRange('00:14', '00:18'), '00:14–00:18');
});
