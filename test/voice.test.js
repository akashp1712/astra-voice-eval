import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { assertValid } from '../src/validate.js';
import { VOICE_SCHEMA, buildVoiceRequest, evaluateCall, renderVoiceMarkdown, voiceStats } from '../src/voice.js';
import { assertStrictSchema, fakeClient, tmpFile } from './helpers.js';

const demo = JSON.parse(await readFile(new URL('../fixtures/demo-voice-report.json', import.meta.url), 'utf8'));

test('schema is strict-mode compatible and the demo fixture matches it', () => {
  assertStrictSchema(assert, VOICE_SCHEMA);
  assertValid(VOICE_SCHEMA, demo);
});

test('request uses gpt-6.3-astra, input_audio and a strict json_schema', () => {
  const req = buildVoiceRequest({ audio: { fileId: 'file-abc123' }, transcript: 'Agent: hi', context: 'dental receptionist' });
  assert.equal(req.model, 'gpt-6.3-astra');
  assert.deepEqual(req.input[0].content[0], { type: 'input_audio', file_id: 'file-abc123' });
  assert.equal(req.input[0].role, 'user');
  assert.equal(req.input[0].content[1].type, 'input_text');
  assert.match(req.input[0].content[1].text, /<transcript>\nAgent: hi\n<\/transcript>/);
  assert.match(req.input[0].content[1].text, /dental receptionist/);
  assert.equal(req.text.format.type, 'json_schema');
  assert.equal(req.text.format.strict, true);
  const inline = buildVoiceRequest({ audio: { dataUrl: 'data:audio/wav;base64,AAAA' } });
  assert.deepEqual(inline.input[0].content[0], { type: 'input_audio', audio_url: 'data:audio/wav;base64,AAAA' });
  assert.throws(() => buildVoiceRequest({ audio: {} }), /fileId or audio.dataUrl/);
});

test('small files are sent inline as a base64 data URL', async () => {
  const p = await tmpFile('call.wav');
  const client = fakeClient(demo);
  const report = await evaluateCall(p, { client });
  assert.equal(report.verdict, 'needs_work');
  assert.equal(client.calls.upload.length, 0);
  assert.match(client.calls.create[0].input[0].content[0].audio_url, /^data:audio\/wav;base64,/);
});

test('--upload always uses the Files API, passes the transcript, then deletes the file', async () => {
  const p = await tmpFile('call.mp3');
  const t = join(dirname(p), 't.txt');
  await writeFile(t, 'Caller: I need to move my cleaning');
  const client = fakeClient(demo, { fileId: 'file-xyz' });
  await evaluateCall(p, { client, upload: 'always', transcriptPath: t });
  assert.deepEqual(client.calls.create[0].input[0].content[0], { type: 'input_audio', file_id: 'file-xyz' });
  assert.match(client.calls.create[0].input[0].content[1].text, /move my cleaning/);
  assert.deepEqual(client.calls.del, ['file-xyz']);
});

test('rejects bad files and bad model output', async () => {
  await assert.rejects(evaluateCall('notes.txt', { client: fakeClient(demo) }), /Expected a .wav/);
  const p = await tmpFile('call.wav');
  await assert.rejects(evaluateCall(p, { client: fakeClient({ verdict: 'great' }) }), /failed schema validation/);
});

test('report shows what a transcript-only eval would miss', () => {
  assert.deepEqual(voiceStats(demo), { total: 7, hiddenFromTranscript: 6, high: 2 });
  const md = renderVoiceMarkdown(demo, { source: 'call.wav' });
  assert.match(md, /^# Voice call eval: call.wav/);
  assert.match(md, /## Dimension scorecard \(61\/100 average\)/);
  assert.match(md, /\| Turn-taking \| 38 \| 🔴 fail \| \*\*no\*\* \|/);
  assert.match(md, /\| Task resolution \| 86 \| 🟢 pass \| yes \|/);
  assert.ok(md.indexOf('Dimension scorecard') < md.indexOf('## Talk-overs'));
  assert.match(md, /\*\*Verdict:\*\* NEEDS WORK \(61\/100\)/);
  assert.match(md, /6 of 7 issues would be invisible to a transcript-only eval/);
  assert.match(md, /## Dead air \(2\)/);
  assert.match(md, /\| 00:42–00:46 \| high \| \*\*4.2s silence, waiting on agent.\*\*/);
  assert.match(md, /## Fixes\n\n1\. /);
  const empty = renderVoiceMarkdown({ ...demo, interruptions: [], dead_air: [], tone_mismatches: [], noise_issues: [], fixes: [] });
  assert.match(empty, /None found\./);
  assert.doesNotMatch(empty, /invisible/);
});

test('tone labels with trailing periods do not render doubled punctuation', () => {
  const tone = { ...demo.tone_mismatches[0], expected_tone: 'Attentive.', heard_tone: 'Eager and bright..' };
  const md = renderVoiceMarkdown({ ...demo, tone_mismatches: [tone] });
  assert.match(md, /expected Attentive, heard Eager and bright\./);
});

test('live output must contain all 6 voice dimensions', async () => {
  const p = await tmpFile('call.wav');
  const partial = { ...demo, dimensions: demo.dimensions.slice(0, 4) };
  await assert.rejects(evaluateCall(p, { client: fakeClient(partial) }), /Missing dimensions: task_resolution/);
  const shuffled = { ...demo, dimensions: [...demo.dimensions].reverse() };
  const report = await evaluateCall(p, { client: fakeClient(shuffled) });
  assert.equal(report.dimensions[0].id, 'turn_taking');
  assert.match(client0(), /dimensions: return exactly one entry per id/);
  function client0() { return buildVoiceRequest({ audio: { fileId: 'f' } }).instructions; }
});
