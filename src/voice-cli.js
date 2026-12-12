import { readFile, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { parseArgs } from './args.js';
import { DEFAULT_MODEL } from './client.js';
import { getClient } from './io.js';
import { assertValid } from './validate.js';
import { VOICE_DIMENSIONS, dimensionFailures, normalizeDimensions, parseMinDimensions } from './dimensions.js';
import { VOICE_SCHEMA, evaluateCall, renderVoiceMarkdown } from './voice.js';

const FIXTURE = new URL('../fixtures/demo-voice-report.json', import.meta.url);
const FAIL_ORDER = { pass: 0, needs_work: 1, fail: 2 };

export function voiceHelp(cmd) {
  return [
    'Usage: ' + cmd + ' <call.wav|call.mp3|call.m4a> [options]',
    '',
    'Listens to a voice-agent call with gpt-6.3-astra and reports talk-overs, dead air,',
    'tone mismatches and noise, including what a transcript-only eval would miss.',
    '',
    'Options:',
    '  -t, --transcript <file>   Transcript to compare against (marks what text alone would miss)',
    '      --context <text>      What the agent is supposed to do',
    '  -f, --format <md|json>    Output format (default: md)',
    '  -o, --out <file>          Also write the report to a file',
    '      --fail-on <level>     Exit 2 when verdict is needs_work or fail (for CI)',
    '      --min-dimension <id=n> Exit 2 when a dimension scores below n, e.g. turn_taking=70,latency_and_dead_air=60',
    '      --upload <mode>       auto | always | never: Files API upload vs inline base64 (default: auto)',
    '      --keep-file           Keep the uploaded file instead of deleting it',
    '      --model <id>          Model (default: ' + DEFAULT_MODEL + ')',
    '      --demo, --dry-run     Show a sample report without an API key',
    '  -h, --help                Show help',
    '',
    'Needs OPENAI_API_KEY in the environment (except --demo).',
  ].join('\n');
}

export async function runVoice(argv, io) {
  const args = parseArgs(argv, {
    boolean: ['demo', 'dry-run', 'keep-file', 'help'],
    alias: { h: 'help', f: 'format', o: 'out', t: 'transcript' },
  });
  if (args.help || !argv.length) { io.out(voiceHelp(io.cmd) + '\n'); return 0; }
  const format = args.format || 'md';
  if (!['md', 'json'].includes(format)) throw new Error('--format must be md or json');
  if (args['fail-on'] && !['needs_work', 'fail'].includes(args['fail-on'])) throw new Error('--fail-on must be needs_work or fail');
  const mins = parseMinDimensions(args['min-dimension'], VOICE_DIMENSIONS);

  const demo = args.demo || args['dry-run'];
  let report;
  let source;
  if (demo) {
    report = assertValid(VOICE_SCHEMA, JSON.parse(await readFile(FIXTURE, 'utf8')), 'Demo fixture');
    report.dimensions = normalizeDimensions(report.dimensions, VOICE_DIMENSIONS);
    source = 'demo/dental-booking-call.wav';
  } else {
    const file = args._[0];
    if (!file) throw new Error('Missing audio file. Usage: ' + io.cmd + ' <call.wav> (or --demo)');
    io.err('Listening to ' + basename(file) + ' with ' + (args.model || DEFAULT_MODEL) + '...\n');
    report = await evaluateCall(resolve(io.cwd, file), {
      client: getClient(io),
      transcriptPath: args.transcript && resolve(io.cwd, args.transcript),
      context: args.context,
      model: args.model || DEFAULT_MODEL,
      upload: args.upload || 'auto',
      keepFile: args['keep-file'],
    });
    source = basename(file);
  }

  const rendered = format === 'json' ? JSON.stringify(report, null, 2) : renderVoiceMarkdown(report, { source, demo });
  if (args.out) {
    await writeFile(resolve(io.cwd, args.out), rendered + '\n');
    io.err('Wrote ' + args.out + '\n');
  }
  io.out(rendered + '\n');
  let code = 0;
  if (args['fail-on'] && FAIL_ORDER[report.verdict] >= FAIL_ORDER[args['fail-on']]) code = 2;
  for (const f of dimensionFailures(report.dimensions, mins)) {
    io.err('Below minimum: ' + f.id + ' scored ' + f.score + ' (min ' + f.min + ')\n');
    code = 2;
  }
  return code;
}
