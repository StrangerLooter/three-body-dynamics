/**
 * Zero-dependency strict JSON-Schema-subset validator for agent tool arguments.
 * Rejects NaN, Infinity, prototype-pollution keys, extra fields, and out-of-range numbers.
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function validateAgainstSchema(value, schema, path = '$') {
  if (!schema || typeof schema !== 'object') {
    return { ok: false, error: `${path}: missing schema` };
  }

  if (schema.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, error: `${path}: expected object` };
    }
    const props = schema.properties || {};
    const keys = Object.keys(value);

    for (const k of keys) {
      if (FORBIDDEN_KEYS.has(k)) {
        return { ok: false, error: `${path}.${k}: forbidden key` };
      }
      if (schema.additionalProperties === false && !Object.prototype.hasOwnProperty.call(props, k)) {
        return { ok: false, error: `${path}.${k}: unexpected property` };
      }
    }

    if (Array.isArray(schema.required)) {
      for (const req of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, req) || value[req] === undefined) {
          return { ok: false, error: `${path}.${req}: required property missing` };
        }
      }
    }

    const normalized = {};
    for (const [k, propSchema] of Object.entries(props)) {
      if (Object.prototype.hasOwnProperty.call(value, k) && value[k] !== undefined) {
        const res = validateAgainstSchema(value[k], propSchema, `${path}.${k}`);
        if (!res.ok) return res;
        normalized[k] = res.value;
      } else if (Object.prototype.hasOwnProperty.call(propSchema, 'default')) {
        normalized[k] = propSchema.default;
      }
    }
    if (schema.additionalProperties !== false) {
      for (const k of keys) {
        if (!Object.prototype.hasOwnProperty.call(props, k)) {
          normalized[k] = value[k];
        }
      }
    }
    return { ok: true, value: normalized };
  }

  if (schema.type === 'string') {
    if (typeof value !== 'string') return { ok: false, error: `${path}: expected string` };
    if (schema.maxLength != null && value.length > schema.maxLength) {
      return { ok: false, error: `${path}: exceeds maxLength ${schema.maxLength}` };
    }
    if (schema.minLength != null && value.length < schema.minLength) {
      return { ok: false, error: `${path}: shorter than minLength ${schema.minLength}` };
    }
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
      return { ok: false, error: `${path}: value "${value}" not in [${schema.enum.join(', ')}]` };
    }
    return { ok: true, value };
  }

  if (schema.type === 'number' || schema.type === 'integer') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, error: `${path}: expected finite ${schema.type}` };
    }
    if (schema.type === 'integer' && !Number.isInteger(value)) {
      return { ok: false, error: `${path}: expected integer` };
    }
    if (schema.minimum != null && value < schema.minimum) {
      return { ok: false, error: `${path}: value ${value} below minimum ${schema.minimum}` };
    }
    if (schema.maximum != null && value > schema.maximum) {
      return { ok: false, error: `${path}: value ${value} above maximum ${schema.maximum}` };
    }
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
      return { ok: false, error: `${path}: value ${value} not in allowed enum` };
    }
    return { ok: true, value };
  }

  if (schema.type === 'boolean') {
    if (typeof value !== 'boolean') return { ok: false, error: `${path}: expected boolean` };
    return { ok: true, value };
  }

  if (schema.type === 'array') {
    if (!Array.isArray(value)) return { ok: false, error: `${path}: expected array` };
    if (schema.minItems != null && value.length < schema.minItems) {
      return { ok: false, error: `${path}: fewer than ${schema.minItems} items` };
    }
    if (schema.maxItems != null && value.length > schema.maxItems) {
      return { ok: false, error: `${path}: exceeds ${schema.maxItems} items` };
    }
    const items = [];
    for (let i = 0; i < value.length; i++) {
      const res = validateAgainstSchema(value[i], schema.items, `${path}[${i}]`);
      if (!res.ok) return res;
      items.push(res.value);
    }
    return { ok: true, value: items };
  }

  return { ok: false, error: `${path}: unsupported schema type "${schema.type}"` };
}
