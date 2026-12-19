/**
 * Typed Agent Event Bus with correlation IDs and bounded non-sensitive receipt buffer.
 * Never records raw audio or secret credentials.
 */

export const AGENT_EVENT_TYPES = Object.freeze([
  'voice.session.started',
  'voice.session.stopped',
  'voice.partial_transcript',
  'voice.final_transcript',
  'voice.user_interrupted',
  'agent.state.changed',
  'agent.intent.resolved',
  'agent.plan.created',
  'agent.plan.rejected',
  'agent.confirmation.required',
  'agent.confirmation.resolved',
  'agent.action.started',
  'agent.action.completed',
  'agent.action.failed',
  'agent.action.cancelled',
  'agent.verification.passed',
  'agent.verification.failed',
  'agent.response.started',
  'agent.response.completed',
  'agent.error',
]);

const EVENT_TYPE_SET = new Set(AGENT_EVENT_TYPES);
const REDACT_KEYS = /api[-_]?key|token|secret|password|authorization|raw[-_]?audio|audio[-_]?(?:data|buf|buffer|blob|chunk|stream|base64)|pcm/i;

function sanitizePayload(value, depth = 0) {
  if (depth > 4) return '[depth-limit]';
  if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizePayload(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACT_KEYS.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizePayload(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

let eventCounter = 0;

export function createAgentEventBus({ maxHistory = 120 } = {}) {
  const listeners = new Set();
  const typedListeners = new Map();
  const history = [];

  function emit(type, payload = {}, meta = {}) {
    if (!EVENT_TYPE_SET.has(type)) {
      throw new Error(`Unknown agent event type: "${String(type)}"`);
    }
    const event = {
      id: `evt_${Date.now()}_${++eventCounter}`,
      type,
      timestamp: new Date().toISOString(),
      sessionId: meta.sessionId || null,
      taskId: meta.taskId || null,
      correlationId: meta.correlationId || null,
      payload: sanitizePayload(payload),
    };

    history.push(event);
    if (history.length > maxHistory) {
      history.splice(0, history.length - maxHistory);
    }

    for (const fn of listeners) {
      try { fn(event); } catch (_e) { /* isolate listener failure */ }
    }
    const specific = typedListeners.get(type);
    if (specific) {
      for (const fn of specific) {
        try { fn(event); } catch (_e) { /* isolate listener failure */ }
      }
    }
    return event;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function on(type, listener) {
    if (!EVENT_TYPE_SET.has(type)) {
      throw new Error(`Cannot subscribe to unknown agent event type: "${String(type)}"`);
    }
    if (!typedListeners.has(type)) typedListeners.set(type, new Set());
    typedListeners.get(type).add(listener);
    return () => typedListeners.get(type)?.delete(listener);
  }

  function getHistory(limit = 50) {
    return history.slice(-Math.max(1, limit));
  }

  function clearHistory() {
    history.length = 0;
  }

  return {
    emit,
    subscribe,
    on,
    getHistory,
    clearHistory,
  };
}
