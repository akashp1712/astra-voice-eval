// Eval dimensions: a fixed catalog per modality, scored 0-100 by the model,
// checked locally, and rendered as a scorecard.

export const VOICE_DIMENSIONS = [
  { id: 'turn_taking', label: 'Turn-taking', checks: 'talk-overs, barge-in handling, cutting off the caller' },
  { id: 'latency_and_dead_air', label: 'Latency & dead air', checks: 'awkward pauses, dead air over 1.5 s, sluggish turn handoffs' },
  { id: 'prosody_and_tone', label: 'Prosody & tone', checks: 'emotional fit, warmth vs robotic cadence, empathy when the caller is frustrated' },
  { id: 'audio_clarity', label: 'Audio clarity', checks: 'background noise, clipping, echo, mispronunciation or garbling' },
  { id: 'task_resolution', label: 'Task resolution', checks: "whether the agent resolved or cleanly advanced the caller's goal" },
  { id: 'ai_slop', label: 'Human naturalness (anti-slop)', checks: "how much it sounds like a sharp, natural human rep vs robotic AI-script tells: 'Certainly! I would be delighted to assist you today!', over-apologizing, stiff filler, reading lists aloud; delivery and cadence count, not just words" },
];

export const UI_DIMENSIONS = [
  { id: 'visual_stability', label: 'Visual stability', checks: 'layout shift, flicker, broken rendering, clipped elements' },
  { id: 'interaction_responsiveness', label: 'Interaction responsiveness', checks: 'click-to-feedback latency, frozen spinners, dead buttons' },
  { id: 'state_consistency', label: 'State consistency', checks: 'whether totals, badges, forms and UI state updated correctly after each action' },
  { id: 'error_handling', label: 'Error handling', checks: 'clear vs confusing or silent error states, and recovery paths' },
  { id: 'flow_completion', label: 'Flow completion', checks: 'whether the user flow completed cleanly without friction' },
  { id: 'ai_slop', label: 'Design craft (anti-slop)', checks: 'intentional, clean product craft vs generic AI-generated UI tells: cookie-cutter gradients, gratuitous sparkle icons, awkward filler copy, misaligned spacing, unpolished default components' },
];

export const STATUSES = ['pass', 'warn', 'fail'];

export function statusForScore(score) {
  return score >= 80 ? 'pass' : score >= 50 ? 'warn' : 'fail';
}

// Strict-mode item schema: id, label, score, status, <extra>, evidence.
export function dimensionItemSchema(catalog, extra = {}) {
  const properties = {
    id: { type: 'string', enum: catalog.map((d) => d.id) },
    label: { type: 'string' },
    score: { type: 'integer', minimum: 0, maximum: 100 },
    status: { type: 'string', enum: STATUSES },
    ...extra,
    evidence: { type: 'string', description: 'One short line. Include a timestamp when it applies.' },
  };
  return { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
}

export function dimensionsInstruction(catalog) {
  return 'dimensions: return exactly one entry per id, in this order, scored 0-100 where 100 is flawless: ' +
    catalog.map((d) => d.id + ' (' + d.checks + ')').join('; ') +
    '. status: pass >= 80, warn 50-79, fail < 50. Score what you observed, not what you assume.';
}

// One entry per id, canonical order and labels. Throws on missing or duplicate ids.
export function normalizeDimensions(list, catalog) {
  const byId = new Map();
  for (const d of list || []) {
    if (byId.has(d.id)) throw new Error('Duplicate dimension: ' + d.id);
    byId.set(d.id, d);
  }
  const missing = catalog.filter((c) => !byId.has(c.id)).map((c) => c.id);
  if (missing.length) throw new Error('Missing dimensions: ' + missing.join(', '));
  return catalog.map((c) => ({ ...byId.get(c.id), label: c.label }));
}

export function overallScore(dims) {
  return Math.round(dims.reduce((sum, d) => sum + d.score, 0) / dims.length);
}

// "--min-dimension turn_taking=70,task_resolution=80"
export function parseMinDimensions(spec, catalog) {
  if (!spec) return [];
  return String(spec).split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
    const m = /^([a-z_]+)=(\d{1,3})$/.exec(p);
    if (!m || Number(m[2]) > 100) throw new Error('--min-dimension expects id=score (0-100), e.g. ' + catalog[0].id + '=70');
    if (!catalog.some((c) => c.id === m[1])) {
      throw new Error('Unknown dimension "' + m[1] + '". Use one of: ' + catalog.map((c) => c.id).join(', '));
    }
    return { id: m[1], min: Number(m[2]) };
  });
}

export function dimensionFailures(dims, mins) {
  return mins
    .map((m) => ({ ...m, score: dims.find((d) => d.id === m.id).score }))
    .filter((m) => m.score < m.min);
}

const BADGE = { pass: '🟢 pass', warn: '🟡 warn', fail: '🔴 fail' };
const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

// extra: [header, (dimension) => cell text] inserted before Evidence.
export function renderScorecard(dims, extra = []) {
  const head = ['Dimension', 'Score', 'Status', ...extra.map((e) => e[0]), 'Evidence'];
  const rows = dims.map((d) => [d.label, String(d.score), BADGE[d.status], ...extra.map((e) => e[1](d)), d.evidence].map(cell));
  return ['| ' + head.join(' | ') + ' |', '|' + head.map((h, i) => (i === 1 ? '--:' : '---')).join('|') + '|', ...rows.map((r) => '| ' + r.join(' | ') + ' |')].join('\n');
}
