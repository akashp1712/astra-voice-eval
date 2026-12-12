// Minimal OpenAI client: Files API + Responses API over built-in fetch. No SDK, no deps.
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

export const DEFAULT_MODEL = 'gpt-6.3-astra';
export const DEFAULT_BASE_URL = 'https://api.openai.com/v1';

const MIME = {
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
};

export function mimeFor(path) {
  const type = MIME[extname(path).toLowerCase()];
  if (!type) throw new Error('Unsupported file type: ' + basename(path));
  return type;
}

export class OpenAIError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'OpenAIError';
    this.status = status;
  }
}

export function createClient({ apiKey, baseUrl, fetchImpl = globalThis.fetch } = {}) {
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set. Run: export OPENAI_API_KEY=sk-...  (or try --demo, which needs no key)');
  }
  const root = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');

  async function request(path, init) {
    const res = await fetchImpl(root + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + apiKey, ...(init.headers || {}) },
    });
    const text = await res.text();
    let body;
    try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text }; }
    if (!res.ok) {
      const msg = (body && body.error && body.error.message) || text || res.statusText;
      throw new OpenAIError('OpenAI API ' + res.status + ': ' + msg, res.status);
    }
    return body;
  }

  return {
    // Files API, purpose user_data (what the audio and video guides use).
    async uploadFile(filePath) {
      const data = await readFile(filePath);
      const form = new FormData();
      form.append('purpose', 'user_data');
      form.append('file', new Blob([data], { type: mimeFor(filePath) }), basename(filePath));
      return request('/files', { method: 'POST', body: form });
    },
    async deleteFile(fileId) {
      return request('/files/' + encodeURIComponent(fileId), { method: 'DELETE' });
    },
    async createResponse(payload) {
      return request('/responses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    },
  };
}

// Raw HTTP responses have no output_text helper, so collect message text ourselves.
export function extractOutputText(response) {
  if (response && typeof response.output_text === 'string' && response.output_text) return response.output_text;
  const parts = [];
  for (const item of (response && response.output) || []) {
    if (item.type !== 'message') continue;
    for (const c of item.content || []) {
      if (c.type === 'refusal') throw new Error('Model refused: ' + c.refusal);
      if (c.type === 'output_text') parts.push(c.text);
    }
  }
  if (!parts.length) {
    const status = response && response.status;
    const reason = response && response.incomplete_details && response.incomplete_details.reason;
    throw new Error('No text output in response' + (status ? ' (status: ' + status + (reason ? ', ' + reason : '') + ')' : ''));
  }
  return parts.join('');
}

export function parseJsonOutput(response) {
  const text = extractOutputText(response);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('Model output was not valid JSON: ' + text.slice(0, 200));
  }
}

export function jsonSchemaFormat(name, schema) {
  return { format: { type: 'json_schema', name, schema, strict: true } };
}
