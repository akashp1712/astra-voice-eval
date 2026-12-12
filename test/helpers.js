import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export async function tmp() {
  return mkdtemp(join(tmpdir(), 'astra-test-'));
}

export async function tmpFile(name, bytes = 'RIFF0000WAVEfmt ') {
  const dir = await tmp();
  const p = join(dir, name);
  await writeFile(p, bytes);
  return p;
}

// Fake client that records calls and replies with a canned model output.
export function fakeClient(output, { fileId = 'file-test123' } = {}) {
  const calls = { upload: [], create: [], del: [] };
  return {
    calls,
    async uploadFile(p) { calls.upload.push(p); return { id: fileId }; },
    async deleteFile(id) { calls.del.push(id); return { deleted: true }; },
    async createResponse(payload) {
      calls.create.push(payload);
      return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(output) }] }] };
    },
  };
}

// Every object in a strict schema must forbid extra keys and require all of its keys.
export function assertStrictSchema(assert, schema, path = '$') {
  if (schema.type === 'object') {
    assert.equal(schema.additionalProperties, false, path + ' additionalProperties');
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort(), path + ' required');
    for (const [k, v] of Object.entries(schema.properties)) assertStrictSchema(assert, v, path + '.' + k);
  }
  if (schema.type === 'array') assertStrictSchema(assert, schema.items, path + '[]');
}
