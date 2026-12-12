import test from 'node:test';
import assert from 'node:assert/strict';
import { assertValid, validate } from '../src/validate.js';

const schema = {
  type: 'object', additionalProperties: false, required: ['a', 'b'],
  properties: { a: { type: 'integer', minimum: 0, maximum: 10 }, b: { type: 'array', items: { type: 'string', enum: ['x', 'y'] } } },
};

test('accepts valid values', () => {
  assert.deepEqual(validate(schema, { a: 3, b: ['x'] }), []);
});

test('reports missing, extra, wrong type, enum and range errors', () => {
  const errors = validate(schema, { a: 11, b: ['z', 1], c: true });
  assert.ok(errors.some((e) => e.includes('$.c: is not allowed')));
  assert.ok(errors.some((e) => e.includes('$.a: must be <= 10')));
  assert.ok(errors.some((e) => e.includes('$.b[0]: must be one of')));
  assert.ok(errors.some((e) => e.includes('$.b[1]: expected string')));
  assert.ok(validate(schema, {}).some((e) => e.includes('$.a: is required')));
  assert.throws(() => assertValid(schema, { a: 'no', b: [] }, 'Thing'), /Thing failed schema validation/);
});
