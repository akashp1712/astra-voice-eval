import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs } from '../src/args.js';

test('parses positionals, flags, values and aliases', () => {
  const a = parseArgs(['call.wav', '--demo', '-f', 'json', '--out=r.md', '--context', 'dental bot'], {
    boolean: ['demo'], alias: { f: 'format' },
  });
  assert.deepEqual(a._, ['call.wav']);
  assert.equal(a.demo, true);
  assert.equal(a.format, 'json');
  assert.equal(a.out, 'r.md');
  assert.equal(a.context, 'dental bot');
});

test('throws when a value is missing', () => {
  assert.throws(() => parseArgs(['--format']), /Missing value for --format/);
  assert.throws(() => parseArgs(['--format', '--demo'], { boolean: ['demo'] }), /Missing value/);
});

test('everything after -- is positional', () => {
  assert.deepEqual(parseArgs(['--', '-weird.wav'])._, ['-weird.wav']);
});
