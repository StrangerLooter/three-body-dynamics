/**
 * Execution Mode, Risk Policy & Bound Confirmation Manager.
 * Confirmations bind strictly to taskId, tool, canonical argsHash, revision, and TTL.
 */

export const EXECUTION_MODES = Object.freeze({
  OBSERVE: 'observe',
  GUIDED: 'guided',
  ASSIST: 'assist',
  FAST: 'fast',
});

export const RISK_LEVELS = Object.freeze({
  READ_ONLY: 'read_only',
  LOW: 'low_risk',
  MEDIUM: 'medium_risk',
  HIGH: 'high_risk',
  DISALLOWED: 'disallowed',
});

export const DEFAULT_CONFIRMATION_TTL_MS = 60_000;

export function canonicalizeArgs(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalizeArgs(v)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeArgs(value[k])}`).join(',')}}`;
}

export function hashArgs(toolName, args) {
  const input = `${toolName}:${canonicalizeArgs(args || {})}`;
  // Simple non-cryptographic FNV-1a fingerprint for local confirmation binding
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `fnv1a_${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export function evaluateToolPolicy({
  mode = EXECUTION_MODES.ASSIST,
  risk = RISK_LEVELS.DISALLOWED,
  requiresConfirmationByDefault = false,
  explicitlyRequested = true,
  hasUnsavedRisk = false,
} = {}) {
  if (risk === RISK_LEVELS.DISALLOWED) {
    return { decision: 'deny', reason: 'Tool is not in the allowlisted registry.' };
  }

  if (risk === RISK_LEVELS.READ_ONLY) {
    return { decision: 'allow', reason: 'Read-only observation tool.' };
  }

  // Observe mode strictly forbids all mutations
  if (mode === EXECUTION_MODES.OBSERVE) {
    return {
      decision: 'deny',
      reason: 'Observe mode is read-only. Switch to Guided, Assist, or Fast mode to apply changes.',
    };
  }

  // High-risk actions ALWAYS require explicit bound confirmation (even in Fast mode!)
  if (risk === RISK_LEVELS.HIGH || requiresConfirmationByDefault) {
    return {
      decision: 'confirm',
      reason: 'High-impact action requires explicit confirmation before execution.',
    };
  }

  // Guided mode asks before any mutation
  if (mode === EXECUTION_MODES.GUIDED) {
    return {
      decision: 'confirm',
      reason: 'Guided mode asks for confirmation before applying changes.',
    };
  }

  // Medium-risk changes proceed if explicitly requested, otherwise ask if risky
  if (risk === RISK_LEVELS.MEDIUM) {
    if (hasUnsavedRisk || !explicitlyRequested) {
      return {
        decision: 'confirm',
        reason: 'Configuration change may alter the active experiment; confirmation required.',
      };
    }
    return { decision: 'allow', reason: 'Explicit reversible configuration change in Assist/Fast mode.' };
  }

  // Low-risk reversible UI actions
  return { decision: 'allow', reason: 'Low-risk reversible action.' };
}

export function createConfirmationRecord({
  confirmationId,
  taskId,
  steps,
  expectedRevision,
  summary,
  ttlMs = DEFAULT_CONFIRMATION_TTL_MS,
  now = Date.now(),
}) {
  const clonedSteps = steps.map((s) => ({
    id: s.id,
    tool: s.tool,
    arguments: s.arguments && typeof s.arguments === 'object' ? JSON.parse(JSON.stringify(s.arguments)) : {},
    risk: s.risk,
  }));
  const stepBindings = clonedSteps.map((s) => ({
    stepId: s.id,
    tool: s.tool,
    argsHash: hashArgs(s.tool, s.arguments),
    risk: s.risk,
  }));
  return {
    confirmationId,
    taskId,
    steps: Object.freeze(clonedSteps),
    stepBindings: Object.freeze(stepBindings),
    expectedRevision,
    summary,
    createdAt: now,
    expiresAt: now + ttlMs,
  };
}

export function validateConfirmation(record, {
  confirmationId,
  taskId,
  currentRevision,
  now = Date.now(),
  proposedSteps = null,
} = {}) {
  if (!record) {
    return { ok: false, reason: 'No pending confirmation exists.' };
  }
  if (typeof confirmationId !== 'string' || !confirmationId || record.confirmationId !== confirmationId) {
    return { ok: false, reason: 'Confirmation ID is missing or does not match the pending action.' };
  }
  if (typeof taskId !== 'string' || !taskId || record.taskId !== taskId) {
    return { ok: false, reason: 'Confirmation task ID is missing or does not match the pending action.' };
  }
  if (now > record.expiresAt) {
    return { ok: false, reason: 'Pending confirmation expired. Please issue the command again.' };
  }
  if (
    record.expectedRevision != null &&
    currentRevision != null &&
    currentRevision !== record.expectedRevision
  ) {
    return {
      ok: false,
      code: 'stale_state',
      reason: 'Application state changed since confirmation was requested. Please re-issue the command.',
    };
  }
  if (Array.isArray(proposedSteps)) {
    if (proposedSteps.length !== record.stepBindings.length) {
      return { ok: false, reason: 'Action plan changed since confirmation was requested.' };
    }
    for (let i = 0; i < proposedSteps.length; i++) {
      const b = record.stepBindings[i];
      const s = proposedSteps[i];
      if (s.tool !== b.tool || hashArgs(s.tool, s.arguments) !== b.argsHash) {
        return { ok: false, reason: `Arguments changed for "${s.tool}" — re-confirmation required.` };
      }
    }
  }
  return { ok: true };
}
