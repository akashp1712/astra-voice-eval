import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATUSES, UI_DIMENSIONS, VOICE_DIMENSIONS, dimensionFailures, dimensionItemSchema, dimensionsInstruction, normalizeDimensions,
  overallScore, parseMinDimensions, renderScorecard, statusForScore,
} from '../src/dimensions.js';
import { validate } from '../src/validate.js';
import { assertStrictSchema } from './helpers.js';

const dims = (catalog, score = 90) => catalog.map((d) => ({ id: d.id, label: 'x', score, status: statusForScore(score), evidence: 'ok' }));

test('catalogs have the 6 agreed dimensions each, including ai_slop', () => {
  assert.deepEqual(VOICE_DIMENSIONS.map((d) => d.id), ['turn_taking', 'latency_and_dead_air', 'prosody_and_tone', 'audio_clarity', 'task_resolution', 'ai_slop']);
  assert.deepEqual(UI_DIMENSIONS.map((d) => d.id), ['visual_stability', 'interaction_responsiveness', 'state_consistency', 'error_handling', 'flow_completion', 'ai_slop']);
  assert.deepEqual(STATUSES, ['pass', 'warn', 'fail']);
});

test('item schema is strict and enforces id enum, score bounds and status enum', () => {
  const schema = dimensionItemSchema(VOICE_DIMENSIONS, { transcript_visible: { type: 'boolean' } });
  assertStrictSchema(assert, schema);
  const ok = { id: 'turn_taking', label: 'Turn-taking', score: 70, status: 'warn', transcript_visible: false, evidence: '00:08 cut off' };
  assert.deepEqual(validate(schema, ok), []);
  assert.ok(validate(schema, { ...ok, score: 101 }).some((e) => e.includes('<= 100')));
  assert.ok(validate(schema, { ...ok, score: -1 }).some((e) => e.includes('>= 0')));
  assert.ok(validate(schema, { ...ok, score: 7.5 }).some((e) => e.includes('expected integer')));
  assert.ok(validate(schema, { ...ok, status: 'ok' }).some((e) => e.includes('must be one of')));
  assert.ok(validate(schema, { ...ok, id: 'vibes' }).some((e) => e.includes('must be one of')));
});

test('status thresholds', () => {
  assert.equal(statusForScore(80), 'pass');
  assert.equal(statusForScore(79), 'warn');
  assert.equal(statusForScore(50), 'warn');
  assert.equal(statusForScore(49), 'fail');
});

test('normalize puts dimensions in canonical order with canonical labels', () => {
  const shuffled = dims(UI_DIMENSIONS).reverse();
  const out = normalizeDimensions(shuffled, UI_DIMENSIONS);
  assert.deepEqual(out.map((d) => d.id), UI_DIMENSIONS.map((d) => d.id));
  assert.equal(out[0].label, 'Visual stability');
  assert.throws(() => normalizeDimensions(dims(UI_DIMENSIONS).slice(1), UI_DIMENSIONS), /Missing dimensions: visual_stability/);
  assert.throws(() => normalizeDimensions([...dims(UI_DIMENSIONS), dims(UI_DIMENSIONS)[0]], UI_DIMENSIONS), /Duplicate dimension/);
});

test('--min-dimension parsing and failures', () => {
  const mins = parseMinDimensions('turn_taking=70, task_resolution=80', VOICE_DIMENSIONS);
  assert.deepEqual(mins, [{ id: 'turn_taking', min: 70 }, { id: 'task_resolution', min: 80 }]);
  assert.deepEqual(parseMinDimensions(undefined, VOICE_DIMENSIONS), []);
  assert.throws(() => parseMinDimensions('vibes=70', VOICE_DIMENSIONS), /Unknown dimension "vibes"/);
  assert.throws(() => parseMinDimensions('turn_taking', VOICE_DIMENSIONS), /expects id=score/);
  assert.throws(() => parseMinDimensions('turn_taking=101', VOICE_DIMENSIONS), /expects id=score/);
  const d = normalizeDimensions(dims(VOICE_DIMENSIONS, 75), VOICE_DIMENSIONS);
  assert.deepEqual(dimensionFailures(d, mins), [{ id: 'task_resolution', min: 80, score: 75 }]);
});

test('scorecard renders one row per dimension with badges and extra columns', () => {
  const d = normalizeDimensions(dims(VOICE_DIMENSIONS, 40), VOICE_DIMENSIONS);
  d[0] = { ...d[0], score: 95, status: 'pass', evidence: 'a | b' };
  const md = renderScorecard(d, [['Transcript-visible?', () => 'no']]);
  const lines = md.split('\n');
  assert.equal(lines[0], '| Dimension | Score | Status | Transcript-visible? | Evidence |');
  assert.equal(lines.length, 8);
  assert.equal(lines[2], '| Turn-taking | 95 | 🟢 pass | no | a \\| b |');
  assert.match(lines[3], /\| 🔴 fail \|/);
  assert.equal(overallScore(d), Math.round((95 + 40 * 5) / 6));
});

test('ai_slop is defined per modality and reaches the prompt', () => {
  assert.equal(VOICE_DIMENSIONS.at(-1).label, 'Human naturalness (anti-slop)');
  assert.equal(UI_DIMENSIONS.at(-1).label, 'Design craft (anti-slop)');
  assert.match(dimensionsInstruction(VOICE_DIMENSIONS), /ai_slop \(how much it sounds like a sharp, natural human rep/);
  assert.match(dimensionsInstruction(UI_DIMENSIONS), /ai_slop \(intentional, clean product craft vs generic AI-generated UI/);
});
