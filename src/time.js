export const TIMESTAMP_PATTERN = '^[0-9]{1,2}:[0-9]{2}(:[0-9]{2})?$';
export const TIMESTAMP_OR_NONE_PATTERN = '^([0-9]{1,2}:[0-9]{2}(:[0-9]{2})?|none)$';
const RE = new RegExp(TIMESTAMP_PATTERN);

// "01:07" -> 67, "1:02:03" -> 3723
export function parseTimestamp(ts) {
  if (typeof ts !== 'string' || !RE.test(ts)) throw new Error('Invalid timestamp: ' + ts);
  return ts.split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
}

export function formatTimestamp(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return h ? h + ':' + pad(m) + ':' + pad(s % 60) : pad(m) + ':' + pad(s % 60);
}

export function formatRange(start, end) {
  return !end || start === end ? start : start + '–' + end;
}
