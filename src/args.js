// Tiny, dependency-free argv parser: --flag, --key value, --key=value, -k value.
export function parseArgs(argv, spec = {}) {
  const out = { _: [] };
  const bools = new Set(spec.boolean || []);
  const alias = spec.alias || {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { out._.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('-') && a.length > 1) {
      let key;
      let val;
      if (a.startsWith('--')) {
        const eq = a.indexOf('=');
        if (eq > -1) { key = a.slice(2, eq); val = a.slice(eq + 1); } else key = a.slice(2);
      } else key = a.slice(1);
      key = alias[key] || key;
      if (bools.has(key)) { out[key] = val === undefined ? true : val !== 'false'; continue; }
      if (val === undefined) {
        const next = argv[i + 1];
        if (next === undefined || next.startsWith('-')) throw new Error('Missing value for --' + key);
        val = next;
        i++;
      }
      out[key] = val;
    } else out._.push(a);
  }
  return out;
}
