/**
 * Stable message identities and per-turn lifecycle helpers.
 */

export const TURN_STATUSES = {
  PENDING: 'pending',
  STREAMING: 'streaming',
  COMPLETE: 'complete',
  CANCELLED: 'cancelled',
  ERROR: 'error',
};

const VALID_TRANSITIONS = {
  pending: ['streaming', 'complete', 'cancelled', 'error'],
  streaming: ['complete', 'cancelled', 'error'],
  error: ['pending', 'streaming'],
  cancelled: ['pending', 'streaming'],
  complete: [],
};

export function createId(prefix = 'msg') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createMessage({
  id = createId('msg'),
  conversationId = null,
  role = 'user',
  content = '',
  status = TURN_STATUSES.COMPLETE,
  model = null,
  mode = 'normal',
  usage = null,
  error = null,
  parentTurnId = null,
  toolProposal = null,
  contextMeta = null,
  createdAt = new Date().toISOString(),
} = {}) {
  return {
    id,
    conversationId,
    role,
    content,
    status,
    createdAt,
    updatedAt: createdAt,
    model,
    mode,
    usage,
    error,
    parentTurnId,
    toolProposal,
    contextMeta,
  };
}

export function transitionTurnStatus(message, nextStatus, patch = {}) {
  const allowed = VALID_TRANSITIONS[message.status] || [];
  if (!allowed.includes(nextStatus) && message.status !== nextStatus) {
    throw new Error(`Invalid turn transition: ${message.status} -> ${nextStatus}`);
  }
  return {
    ...message,
    ...patch,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
}
