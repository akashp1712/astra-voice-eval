import { createClient } from './client.js';

export function defaultIo(cmd) {
  return {
    cmd,
    out: (s) => process.stdout.write(s),
    err: (s) => process.stderr.write(s),
    cwd: process.cwd(),
    env: process.env,
    client: undefined,
  };
}

export function getClient(io) {
  return io.client || createClient({ apiKey: io.env.OPENAI_API_KEY, baseUrl: io.env.OPENAI_BASE_URL });
}
