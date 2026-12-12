// Validates the JSON Schema subset we send as a strict structured-output format.
// The API already enforces the schema; this is a cheap second line of defence.
const TYPE_CHECKS = {
  object: (v) => v !== null && typeof v === 'object' && !Array.isArray(v),
  array: Array.isArray,
  string: (v) => typeof v === 'string',
  number: (v) => typeof v === 'number' && Number.isFinite(v),
  integer: Number.isInteger,
  boolean: (v) => typeof v === 'boolean',
};

export function validate(schema, value, path = '$') {
  const errors = [];
  const t = schema.type;
  if (t && !TYPE_CHECKS[t](value)) return [path + ': expected ' + t];
  if (schema.enum && !schema.enum.includes(value)) errors.push(path + ': must be one of ' + schema.enum.join(', '));
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(path + ': does not match ' + schema.pattern);
  if (typeof schema.minimum === 'number' && value < schema.minimum) errors.push(path + ': must be >= ' + schema.minimum);
  if (typeof schema.maximum === 'number' && value > schema.maximum) errors.push(path + ': must be <= ' + schema.maximum);
  if (t === 'object') {
    const props = schema.properties || {};
    for (const k of schema.required || []) if (!(k in value)) errors.push(path + '.' + k + ': is required');
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(value)) if (!(k in props)) errors.push(path + '.' + k + ': is not allowed');
    }
    for (const [k, sub] of Object.entries(props)) if (k in value) errors.push(...validate(sub, value[k], path + '.' + k));
  }
  if (t === 'array' && schema.items) {
    value.forEach((item, i) => errors.push(...validate(schema.items, item, path + '[' + i + ']')));
  }
  return errors;
}

export function assertValid(schema, value, label = 'Model output') {
  const errors = validate(schema, value);
  if (errors.length) {
    const err = new Error(label + ' failed schema validation:\n  - ' + errors.slice(0, 10).join('\n  - '));
    err.errors = errors;
    throw err;
  }
  return value;
}
