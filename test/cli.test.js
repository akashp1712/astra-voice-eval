import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runVoice } from '../src/voice-cli.js';
import { fakeClient, tmp } from './helpers.js';

export function captureIo(cwd, extra = {}) {
  const io = { cmd: 'test', cwd, env: {}, stdout: '', stderr: '', ...extra };
  io.out = (s) => { io.stdout += s; };
  io.err = (s) => { io.stderr += s; };
  return io;
}

test('voice --demo prints a markdown report without an API key', async () => {
  const io = captureIo(await tmp());
  assert.equal(await runVoice(['--demo'], io), 0);
  assert.match(io.stdout, /Demo output from a bundled sample report/);
  assert.match(io.stdout, /6 of 7 issues would be invisible to a transcript-only eval/);

});

test('voice --demo --format json --out writes valid JSON; --fail-on exits 2', async () => {
  const dir = await tmp();
  const io = captureIo(dir);
  assert.equal(await runVoice(['--dry-run', '-f', 'json', '-o', 'eval.json', '--fail-on', 'needs_work'], io), 2);
  const saved = JSON.parse(await readFile(join(dir, 'eval.json'), 'utf8'));
  assert.equal(saved.verdict, 'needs_work');
  assert.equal(await runVoice(['--demo', '--fail-on', 'fail'], captureIo(dir)), 0);
});

test('voice without a key explains how to set OPENAI_API_KEY', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'call.wav'), 'RIFF');
  await assert.rejects(runVoice(['call.wav'], captureIo(dir)), /OPENAI_API_KEY is not set/);
  await assert.rejects(runVoice(['--demo', '--format', 'xml'], captureIo(dir)), /--format must be md or json/);
});

test('voice runs end to end with an injected client', async () => {
  const dir = await tmp();
  await writeFile(join(dir, 'call.wav'), 'RIFF');
  const demo = JSON.parse(await readFile(new URL('../fixtures/demo-voice-report.json', import.meta.url), 'utf8'));
  const client = fakeClient(demo);
  const io = captureIo(dir, { client });
  assert.equal(await runVoice(['call.wav', '--context', 'dental bot'], io), 0);
  assert.match(io.stdout, /# Voice call eval: call.wav/);
  assert.equal(client.calls.create[0].model, 'gpt-6.3-astra');
});

test('the bin runs --demo with exit code 0', async () => {
  const bin = fileURLToPath(new URL('../bin/astra-voice-eval.js', import.meta.url));
  const { stdout } = await promisify(execFile)(process.execPath, [bin, ...["--demo"]], { env: { PATH: process.env.PATH } });
  assert.match(stdout, /Verdict:\*\* NEEDS WORK/);
});

test('voice --min-dimension exits 2 and names the weak dimension', async () => {
  const io = captureIo(await tmp());
  assert.equal(await runVoice(['--demo', '--min-dimension', 'turn_taking=70'], io), 2);
  assert.match(io.stderr, /turn_taking scored 38 \(min 70\)/);
  assert.match(io.stdout, /## Dimension scorecard/);
  assert.equal(await runVoice(['--demo', '--min-dimension', 'task_resolution=80'], captureIo(await tmp())), 0);
  await assert.rejects(runVoice(['--demo', '--min-dimension', 'vibes=1'], captureIo(await tmp())), /Unknown dimension "vibes"/);
});
