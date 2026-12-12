import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient, extractOutputText, jsonSchemaFormat, mimeFor, parseJsonOutput } from '../src/client.js';
import { tmpFile } from './helpers.js';

function fakeFetch(status, body) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { ok: status < 400, status, statusText: 'x', text: async () => JSON.stringify(body) };
  };
  fn.calls = calls;
  return fn;
}

test('requires OPENAI_API_KEY', () => {
  assert.throws(() => createClient({}), /OPENAI_API_KEY is not set/);
});

test('createResponse posts JSON with bearer auth to /responses', async () => {
  const f = fakeFetch(200, { id: 'resp_1' });
  const c = createClient({ apiKey: 'test-key', fetchImpl: f });
  const r = await c.createResponse({ model: 'gpt-6.3-astra' });
  assert.equal(r.id, 'resp_1');
  assert.equal(f.calls[0].url, 'https://api.openai.com/v1/responses');
  assert.equal(f.calls[0].init.headers.Authorization, 'Bearer test-key');
  assert.equal(JSON.parse(f.calls[0].init.body).model, 'gpt-6.3-astra');
});

test('uploadFile sends multipart with purpose user_data', async () => {
  const f = fakeFetch(200, { id: 'file-abc' });
  const c = createClient({ apiKey: 'k', baseUrl: 'http://localhost:9/v1/', fetchImpl: f });
  const p = await tmpFile('clip.mp3');
  assert.equal((await c.uploadFile(p)).id, 'file-abc');
  assert.equal(f.calls[0].url, 'http://localhost:9/v1/files');
  const form = f.calls[0].init.body;
  assert.ok(form instanceof FormData);
  assert.equal(form.get('purpose'), 'user_data');
  assert.equal(form.get('file').type, 'audio/mpeg');
  assert.equal(form.get('file').name, 'clip.mp3');
});

test('surfaces API errors', async () => {
  const c = createClient({ apiKey: 'k', fetchImpl: fakeFetch(401, { error: { message: 'bad key' } }) });
  await assert.rejects(c.createResponse({}), /OpenAI API 401: bad key/);
});

test('extracts output text from raw Responses output', () => {
  const r = { output: [{ type: 'video_read_call' }, { type: 'message', content: [{ type: 'output_text', text: '{"a":' }, { type: 'output_text', text: '1}' }] }] };
  assert.equal(extractOutputText(r), '{"a":1}');
  assert.deepEqual(parseJsonOutput(r), { a: 1 });
  assert.throws(() => extractOutputText({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] }), /incomplete, max_output_tokens/);
  assert.throws(() => extractOutputText({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'no' }] }] }), /refused/);
  assert.throws(() => parseJsonOutput({ output_text: 'not json' }), /not valid JSON/);
});

test('mime types and strict json_schema format', () => {
  assert.equal(mimeFor('a.WAV'), 'audio/wav');
  assert.equal(mimeFor('b.mov'), 'video/quicktime');
  assert.throws(() => mimeFor('c.txt'), /Unsupported/);
  assert.deepEqual(jsonSchemaFormat('n', { type: 'object' }), { format: { type: 'json_schema', name: 'n', schema: { type: 'object' }, strict: true } });
});
