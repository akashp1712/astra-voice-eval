// Audio-native voice call evaluation with gpt-6.3-astra (Responses API, input_audio).
import { readFile, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { DEFAULT_MODEL, jsonSchemaFormat, mimeFor, parseJsonOutput } from './client.js';
import { TIMESTAMP_PATTERN, formatRange } from './time.js';
import { assertValid } from './validate.js';
import { VOICE_DIMENSIONS, dimensionItemSchema, dimensionsInstruction, normalizeDimensions, overallScore, renderScorecard } from './dimensions.js';

export const AUDIO_EXTENSIONS = ['.wav', '.mp3', '.m4a'];
export const INLINE_LIMIT_BYTES = 20 * 1024 * 1024;

const ts = { type: 'string', pattern: TIMESTAMP_PATTERN, description: 'MM:SS from the start of the recording' };
const severity = { type: 'string', enum: ['low', 'medium', 'high'] };
const speaker = { type: 'string', enum: ['agent', 'caller', 'unknown'] };

function finding(extra) {
  const properties = {
    start: ts,
    end: ts,
    severity,
    ...extra,
    evidence: { type: 'string', description: 'What you heard: a short quote or a description of the sound' },
    description: { type: 'string', description: 'Why it hurts the call' },
    visible_in_transcript: { type: 'boolean', description: 'Would a plain text transcript alone reveal this issue?' },
  };
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

export const VOICE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['verdict', 'score', 'headline', 'dimensions', 'interruptions', 'dead_air', 'tone_mismatches', 'noise_issues', 'fixes'],
  properties: {
    verdict: { type: 'string', enum: ['pass', 'needs_work', 'fail'] },
    score: { type: 'integer', minimum: 0, maximum: 100 },
    headline: { type: 'string', description: 'One sentence a founder would read' },
    dimensions: {
      type: 'array',
      items: dimensionItemSchema(VOICE_DIMENSIONS, {
        transcript_visible: { type: 'boolean', description: 'Could a text transcript alone reveal the problems behind this score?' },
      }),
    },
    interruptions: { type: 'array', items: finding({ interrupter: speaker }) },
    dead_air: { type: 'array', items: finding({ waiting_on: speaker, duration_seconds: { type: 'number' } }) },
    tone_mismatches: {
      type: 'array',
      items: finding({ speaker, expected_tone: { type: 'string' }, heard_tone: { type: 'string' } }),
    },
    noise_issues: { type: 'array', items: finding({ noise_type: { type: 'string' } }) },
    fixes: { type: 'array', items: { type: 'string' } },
  },
};

export const FINDING_GROUPS = [
  ['interruptions', 'Talk-overs & interruptions'],
  ['dead_air', 'Dead air'],
  ['tone_mismatches', 'Tone mismatches'],
  ['noise_issues', 'Background noise & audio quality'],
];

export const VOICE_INSTRUCTIONS = [
  'You are a strict QA reviewer for voice AI agents. Listen to the audio itself, not just the words.',
  'Report:',
  '1. interruptions: one speaker cuts off or talks over the other, including the agent barging in early or not stopping when the caller interrupts.',
  '2. dead_air: silences longer than about 1.5 seconds where someone is waiting for a reply.',
  '3. tone_mismatches: prosody, pace or emotion that does not fit the moment (cheerful to an upset caller, robotic delivery, rushing important details).',
  '4. noise_issues: background noise, echo, clipping or dropouts that hurt the call.',
  'Use MM:SS timestamps from the start of the recording. Quote what you heard as evidence.',
  'Set visible_in_transcript to true only when a plain text transcript would clearly reveal the issue.',
  'Do not invent issues. Return empty arrays when there are none.',
  'score: 0-100, where 100 is a natural, human-quality call. verdict: pass >= 80, needs_work 50-79, fail < 50.',
  dimensionsInstruction(VOICE_DIMENSIONS),
  'fixes: up to 5 concrete changes to the agent (turn detection / endpointing, prompt, tool-call filler, TTS settings).',
].join('\n');

export function buildVoiceRequest({ audio, transcript, context, model = DEFAULT_MODEL }) {
  let audioItem;
  if (audio && audio.fileId) audioItem = { type: 'input_audio', file_id: audio.fileId };
  else if (audio && audio.dataUrl) audioItem = { type: 'input_audio', audio_url: audio.dataUrl };
  else throw new Error('buildVoiceRequest needs audio.fileId or audio.dataUrl');

  let text = 'Evaluate this voice agent call recording.';
  if (context) text += '\nContext about the agent: ' + context;
  if (transcript) {
    text += '\n\nThis is the text transcript a transcript-only eval would see. Use it to decide visible_in_transcript for each finding:\n<transcript>\n' + transcript.trim() + '\n</transcript>';
  }
  return {
    model,
    instructions: VOICE_INSTRUCTIONS,
    input: [{ role: 'user', content: [audioItem, { type: 'input_text', text }] }],
    text: jsonSchemaFormat('voice_call_eval', VOICE_SCHEMA),
  };
}

export async function evaluateCall(filePath, { client, transcriptPath, context, model = DEFAULT_MODEL, upload = 'auto', keepFile = false } = {}) {
  if (!client) throw new Error('evaluateCall needs a client');
  const ext = extname(filePath).toLowerCase();
  if (!AUDIO_EXTENSIONS.includes(ext)) throw new Error('Expected a ' + AUDIO_EXTENSIONS.join('/') + ' recording, got ' + basename(filePath));
  if (!['auto', 'always', 'never'].includes(upload)) throw new Error('--upload must be auto, always or never');
  const info = await stat(filePath);
  const transcript = transcriptPath ? await readFile(transcriptPath, 'utf8') : undefined;
  const useUpload = upload === 'always' || (upload === 'auto' && info.size > INLINE_LIMIT_BYTES);

  let fileId;
  try {
    let audio;
    if (useUpload) {
      fileId = (await client.uploadFile(filePath)).id;
      audio = { fileId };
    } else {
      const b64 = (await readFile(filePath)).toString('base64');
      audio = { dataUrl: 'data:' + mimeFor(filePath) + ';base64,' + b64 };
    }
    const response = await client.createResponse(buildVoiceRequest({ audio, transcript, context, model }));
    const report = assertValid(VOICE_SCHEMA, parseJsonOutput(response), 'Voice eval');
    report.dimensions = normalizeDimensions(report.dimensions, VOICE_DIMENSIONS);
    return report;
  } finally {
    if (fileId && !keepFile) await client.deleteFile(fileId).catch(() => {});
  }
}

export function voiceStats(report) {
  const all = FINDING_GROUPS.flatMap(([key]) => report[key]);
  return {
    total: all.length,
    hiddenFromTranscript: all.filter((f) => !f.visible_in_transcript).length,
    high: all.filter((f) => f.severity === 'high').length,
  };
}

const VERDICT_LABEL = { pass: 'PASS', needs_work: 'NEEDS WORK', fail: 'FAIL' };
const tidy = (s) => String(s).trim().replace(/[.\s]+$/, '');
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function whatHappened(key, f) {
  if (key === 'interruptions') return f.interrupter + ' interrupted';
  if (key === 'dead_air') return f.duration_seconds + 's silence, waiting on ' + f.waiting_on;
  if (key === 'tone_mismatches') return f.speaker + ': expected ' + tidy(f.expected_tone) + ', heard ' + tidy(f.heard_tone);
  return f.noise_type;
}

export function renderVoiceMarkdown(report, { source = 'recording', demo = false } = {}) {
  const stats = voiceStats(report);
  const lines = ['# Voice call eval: ' + source, ''];
  if (demo) lines.push('_Demo output from a bundled sample report. No API call was made._', '');
  lines.push('**Verdict:** ' + VERDICT_LABEL[report.verdict] + ' (' + report.score + '/100)', '');
  lines.push('> ' + report.headline, '');
  lines.push('## Dimension scorecard (' + overallScore(report.dimensions) + '/100 average)', '');
  lines.push(renderScorecard(report.dimensions, [['Transcript-visible?', (d) => (d.transcript_visible ? 'yes' : '**no**')]]), '');
  if (stats.total) {
    lines.push('**' + stats.hiddenFromTranscript + ' of ' + stats.total + ' issues would be invisible to a transcript-only eval.**', '');
  }
  for (const [key, title] of FINDING_GROUPS) {
    const items = report[key];
    lines.push('## ' + title + ' (' + items.length + ')', '');
    if (!items.length) { lines.push('None found.', ''); continue; }
    lines.push('| When | Severity | What happened | Evidence | In transcript? |', '|---|---|---|---|---|');
    for (const f of items) {
      lines.push('| ' + [
        formatRange(f.start, f.end),
        f.severity,
        '**' + cell(whatHappened(key, f)) + '.** ' + cell(f.description),
        cell(f.evidence),
        f.visible_in_transcript ? 'yes' : '**no**',
      ].join(' | ') + ' |');
    }
    lines.push('');
  }
  if (report.fixes.length) {
    lines.push('## Fixes', '');
    report.fixes.forEach((fix, i) => lines.push(i + 1 + '. ' + fix));
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}
