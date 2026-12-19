/**
 * Project JARVIS Agent Runtime.
 * Owns state machine, event bus, session epoch / idempotency, AbortController cancellation,
 * risk policy, bound confirmation, tool execution, postcondition verification, undo stack,
 * and structured latency spans. Never owns physics integration math.
 */

import { AGENT_STATES, transitionAgentState } from './stateMachine.js';
import { createAgentEventBus } from './eventBus.js';
import { createUndoManager } from './undoManager.js';
import {
  EXECUTION_MODES,
  evaluateToolPolicy,
  createConfirmationRecord,
  validateConfirmation,
} from './policyEngine.js';
import { getTool, validateToolCall } from '../tools/toolRegistry.js';
import { planUtterance } from '../planner/intentPlanner.js';

let taskSeq = 0;

function nowMs() {
  return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
}

export function createAgentRuntime({
  adapter,
  initialMode = EXECUTION_MODES.ASSIST,
  onSpeak = null,
  onStopSpeech = null,
  onFallbackToLlm = null,
  maxIdempotencyKeys = 64,
} = {}) {
  const eventBus = createAgentEventBus({ maxHistory: 150 });
  const undoManager = createUndoManager({ maxEntries: 30 });

  let sessionId = `jarvis_${Date.now()}`;
  let state = AGENT_STATES.IDLE;
  let mode = Object.values(EXECUTION_MODES).includes(initialMode) ? initialMode : EXECUTION_MODES.ASSIST;
  let sessionEpoch = 0;
  let activeAbortController = null;
  let pendingConfirmation = null;
  let currentTaskId = null;
  let receipts = [];
  let memory = { lastBodyIndex: null, lastWorkspacePanel: null };
  let lastTimings = {};
  const timingSamples = [];
  let lastCancelReason = null;
  let lastError = null;
  let activeSpeechTaskId = null;
  const seenIdempotencyKeys = new Set();
  const stateListeners = new Set();

  function recordLatencySample(totalMs, planMs, execMs, verifyMs) {
    if (!Number.isFinite(totalMs)) return;
    timingSamples.push({ totalMs, planMs: planMs ?? 0, execMs: execMs ?? 0, verifyMs: verifyMs ?? 0 });
    if (timingSamples.length > 100) {
      timingSamples.shift();
    }
  }

  function pct(sorted, p) {
    if (sorted.length === 0) return null;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(2));
  }

  function getLatencyStats() {
    if (timingSamples.length === 0) return { count: 0, p50Ms: null, p90Ms: null, p95Ms: null };
    const totals = timingSamples.map((s) => s.totalMs).sort((a, b) => a - b);
    return {
      count: totals.length,
      p50Ms: pct(totals, 50),
      p90Ms: pct(totals, 90),
      p95Ms: pct(totals, 95),
    };
  }

  function setState(nextState, reason = null) {
    if (state === nextState) return state;
    const prev = state;
    try {
      state = transitionAgentState(prev, nextState);
    } catch (_err) {
      // Safe fallback to IDLE or DISPOSING only if unexpected race occurs
      state = nextState === AGENT_STATES.DISPOSING ? AGENT_STATES.DISPOSING : AGENT_STATES.IDLE;
    }
    eventBus.emit(
      'agent.state.changed',
      { from: prev, to: state, reason },
      { sessionId, taskId: currentTaskId }
    );
    notifyListeners();
    return state;
  }

  function addReceipt(entry) {
    const receipt = {
      id: `rcpt_${Date.now()}_${receipts.length}`,
      timestamp: new Date().toISOString(),
      taskId: currentTaskId,
      ...entry,
    };
    receipts = [receipt, ...receipts].slice(0, 40);
    notifyListeners();
    return receipt;
  }

  function getStatus() {
    return {
      sessionId,
      state,
      mode,
      currentTaskId,
      pendingConfirmation: pendingConfirmation
        ? {
            confirmationId: pendingConfirmation.confirmationId,
            taskId: pendingConfirmation.taskId,
            summary: pendingConfirmation.summary,
            expectedRevision: pendingConfirmation.expectedRevision,
            expiresAt: pendingConfirmation.expiresAt,
            steps: pendingConfirmation.steps.map((s) => ({
              id: s.id,
              tool: s.tool,
              arguments: s.arguments,
              risk: s.risk,
            })),
          }
        : null,
      receipts,
      undoCount: undoManager.size,
      lastUndoLabel: undoManager.peek()?.description || null,
      lastTimings: { ...lastTimings },
      latencyStats: getLatencyStats(),
      lastCancelReason,
      lastError,
      revision: adapter?.getSnapshot?.()?.revision ?? 0,
    };
  }

  function notifyListeners() {
    const status = getStatus();
    for (const fn of stateListeners) {
      try { fn(status); } catch (_e) { /* isolate subscriber error */ }
    }
  }

  function recordIdempotency(key) {
    if (!key) return true;
    if (seenIdempotencyKeys.has(key)) return false;
    seenIdempotencyKeys.add(key);
    if (seenIdempotencyKeys.size > maxIdempotencyKeys) {
      const oldest = seenIdempotencyKeys.values().next().value;
      seenIdempotencyKeys.delete(oldest);
    }
    return true;
  }

  function speakIfEnabled(text, shouldSpeak) {
    if (!shouldSpeak || !text || !onSpeak) return;
    const t0 = nowMs();
    try {
      activeSpeechTaskId = currentTaskId;
      setState(AGENT_STATES.SPEAKING);
      eventBus.emit('agent.response.started', { preview: text.slice(0, 120) }, { sessionId, taskId: currentTaskId });
      onSpeak(text);
      lastTimings = { ...lastTimings, ttsDispatchMs: Number((nowMs() - t0).toFixed(2)) };
    } catch (_e) {
      activeSpeechTaskId = null;
      if (state === AGENT_STATES.SPEAKING) setState(AGENT_STATES.IDLE);
    }
  }

  function notifySpeechFinished(reason = 'completed') {
    if (activeSpeechTaskId !== null || state === AGENT_STATES.SPEAKING) {
      const finishedTask = activeSpeechTaskId;
      activeSpeechTaskId = null;
      eventBus.emit('agent.response.completed', { reason }, { sessionId, taskId: finishedTask });
      if (state === AGENT_STATES.SPEAKING) {
        setState(AGENT_STATES.IDLE, `speech_${reason}`);
      }
    }
  }

  async function executeValidatedSteps(steps, { taskId, epoch, signal, speak = false, notes = [], followUpQuestion = null, deferFallback = false }) {
    const tExecStart = nowMs();
    const summaries = [];
    const executed = [];
    const failed = [];
    let verifyMsTotal = 0;

    setState(AGENT_STATES.EXECUTING);

    for (const step of steps) {
      if (epoch !== sessionEpoch || signal?.aborted) {
        eventBus.emit('agent.action.cancelled', { tool: step.tool, reason: lastCancelReason || 'interrupted' }, { sessionId, taskId });
        addReceipt({ tool: step.tool, status: 'cancelled', summary: `Cancelled ${step.tool}` });
        setState(AGENT_STATES.INTERRUPTED, 'aborted');
        return { status: 'cancelled', executed, failed, summary: 'Action cancelled.' };
      }

      const tool = getTool(step.tool);
      if (!tool) {
        failed.push({ tool: step.tool, reason: 'Tool not allowlisted.' });
        addReceipt({ tool: step.tool, status: 'failed', summary: `Disallowed tool ${step.tool}` });
        continue;
      }

      eventBus.emit('agent.action.started', { tool: tool.name, args: step.arguments, risk: tool.risk }, { sessionId, taskId });
      const tTool0 = nowMs();
      let result;
      try {
        result = await tool.execute(step.arguments, adapter);
      } catch (err) {
        const reason = err?.message || 'Execution failed.';
        failed.push({ tool: tool.name, reason });
        eventBus.emit('agent.action.failed', { tool: tool.name, reason }, { sessionId, taskId });
        addReceipt({ tool: tool.name, status: 'failed', summary: `${tool.name} failed: ${reason}` });
        continue;
      }
      const toolDuration = nowMs() - tTool0;

      // Postcondition verification
      setState(AGENT_STATES.VERIFYING);
      const tVer0 = nowMs();
      let verifyRes = { ok: true };
      try {
        verifyRes = tool.verify ? await tool.verify(step.arguments, adapter, result) : { ok: true };
      } catch (err) {
        verifyRes = { ok: false, reason: err?.message || 'Verification threw.' };
      }
      verifyMsTotal += nowMs() - tVer0;

      if (!verifyRes.ok) {
        const reason = verifyRes.reason || 'Postcondition verification failed.';
        failed.push({ tool: tool.name, reason });
        eventBus.emit('agent.verification.failed', { tool: tool.name, reason }, { sessionId, taskId });
        addReceipt({
          tool: tool.name,
          status: 'failed',
          verified: false,
          durationMs: Number(toolDuration.toFixed(2)),
          summary: `Verification failed: ${reason}`,
        });
        continue;
      }

      eventBus.emit('agent.verification.passed', { tool: tool.name }, { sessionId, taskId });
      eventBus.emit('agent.action.completed', { tool: tool.name, durationMs: Number(toolDuration.toFixed(2)) }, { sessionId, taskId });

      // Register safe undo metadata when provided
      if (tool.undoable && result?.undo) {
        undoManager.push({
          taskId,
          tool: tool.name,
          postRevision: adapter.getSnapshot?.()?.revision ?? null,
          ...result.undo,
        });
      }

      const line = tool.summarize ? tool.summarize(step.arguments, result) : `${tool.name} completed.`;
      summaries.push(line);
      executed.push({ tool: tool.name, args: step.arguments, result, summary: line });
      addReceipt({
        tool: tool.name,
        status: 'verified',
        verified: true,
        risk: tool.risk,
        undoable: Boolean(tool.undoable && result?.undo),
        durationMs: Number(toolDuration.toFixed(2)),
        summary: line,
      });

      if (step !== steps[steps.length - 1]) {
        setState(AGENT_STATES.EXECUTING);
      }
    }

    lastTimings = {
      ...lastTimings,
      executeMs: Number((nowMs() - tExecStart).toFixed(2)),
      verifyMs: Number(verifyMsTotal.toFixed(2)),
    };

    const fullParts = [...notes, ...summaries];
    if (failed.length > 0) {
      fullParts.push(`Issues: ${failed.map((f) => f.reason).join(' ')}`);
    }
    const summaryText = fullParts.join(' ') || 'Done.';
    const finalStatus = failed.length === 0 ? 'success' : executed.length > 0 ? 'partial' : 'failed';

    speakIfEnabled(summaryText, speak);
    if (state !== AGENT_STATES.SPEAKING && state !== AGENT_STATES.PAUSED && state !== AGENT_STATES.DISPOSING) {
      setState(AGENT_STATES.IDLE);
    }

    if (followUpQuestion && !deferFallback && onFallbackToLlm && epoch === sessionEpoch && !signal?.aborted) {
      Promise.resolve(onFallbackToLlm(followUpQuestion, { fromAgent: true, actionSummary: summaryText })).catch(() => {});
    }

    return {
      status: finalStatus,
      taskId,
      executed,
      failed,
      summary: summaryText,
      notes,
      followUpQuestion: followUpQuestion || null,
    };
  }

  async function evaluateAndExecuteSteps(steps, { taskId, epoch, signal, speak = false, notes = [], followUpQuestion = null, deferFallback = false, snapshot = null }) {
    setState(AGENT_STATES.PLANNING);
    const needsConfirmSteps = [];
    for (const step of steps) {
      const decision = evaluateToolPolicy({
        mode,
        risk: step.risk,
        requiresConfirmationByDefault: step.requiresConfirmationByDefault,
        explicitlyRequested: true,
      });
      if (decision.decision === 'deny') {
        eventBus.emit('agent.plan.rejected', { tool: step.tool, reason: decision.reason }, { sessionId, taskId });
        addReceipt({ tool: step.tool, status: 'blocked', summary: decision.reason });
        setState(AGENT_STATES.IDLE);
        speakIfEnabled(decision.reason, speak);
        return { status: 'blocked', summary: decision.reason };
      }
      if (decision.decision === 'confirm') {
        needsConfirmSteps.push(step);
      }
    }

    eventBus.emit('agent.plan.created', { steps: steps.map((s) => ({ tool: s.tool, risk: s.risk })) }, { sessionId, taskId });

    if (needsConfirmSteps.length > 0) {
      const confirmationId = `cfm_${taskId}_${Date.now()}`;
      const summary = `Confirm action: ${steps.map((s) => `${s.tool}(${JSON.stringify(s.arguments)})`).join(' → ')}`;
      pendingConfirmation = createConfirmationRecord({
        confirmationId,
        taskId,
        steps,
        expectedRevision: snapshot?.revision ?? null,
        summary,
      });
      setState(AGENT_STATES.WAITING_FOR_CONFIRMATION, 'policy_confirmation');
      eventBus.emit('agent.confirmation.required', { confirmationId, summary }, { sessionId, taskId });
      addReceipt({ tool: needsConfirmSteps[0].tool, status: 'needs_confirmation', summary });
      speakIfEnabled(`Please confirm: ${needsConfirmSteps.map((s) => s.tool.replace(/_/g, ' ')).join(', ')}.`, speak);
      return {
        status: 'needs_confirmation',
        confirmationId,
        taskId,
        summary,
        steps,
      };
    }

    return executeValidatedSteps(steps, {
      taskId,
      epoch,
      signal,
      speak,
      notes,
      followUpQuestion,
      deferFallback,
    });
  }

  async function processInput(rawText, { source = 'text', speak = false, idempotencyKey = null, deferFallback = false } = {}) {
    if (state === AGENT_STATES.DISPOSING) {
      return { status: 'cancelled', summary: 'Agent runtime is shutting down.' };
    }
    if (!recordIdempotency(idempotencyKey)) {
      return { status: 'duplicate', summary: 'Ignored duplicate command.' };
    }

    const tStart = nowMs();
    const epoch = ++sessionEpoch;
    if (activeAbortController) {
      activeAbortController.abort();
    }
    activeAbortController = new AbortController();
    const signal = activeAbortController.signal;
    const taskId = `task_${++taskSeq}`;
    currentTaskId = taskId;
    lastError = null;
    lastCancelReason = null;

    if (source === 'voice') {
      eventBus.emit('voice.final_transcript', { text: rawText }, { sessionId, taskId });
    }

    setState(AGENT_STATES.UNDERSTANDING);
    const snapshot = adapter?.getSnapshot?.() || null;

    const tPlan0 = nowMs();
    const plan = planUtterance(rawText, {
      snapshot,
      hasPendingConfirmation: Boolean(pendingConfirmation),
      memory,
    });
    const planMs = nowMs() - tPlan0;
    lastTimings = { intentPlanMs: Number(planMs.toFixed(2)), source };

    if (plan.memoryPatch) {
      memory = { ...memory, ...plan.memoryPatch };
    }

    if (plan.cancelPending && pendingConfirmation) {
      const cancelled = pendingConfirmation;
      pendingConfirmation = null;
      eventBus.emit('agent.confirmation.resolved', { confirmationId: cancelled.confirmationId, approved: false }, { sessionId, taskId: cancelled.taskId });
    }

    eventBus.emit(
      'agent.intent.resolved',
      { intent: plan.intent, stepCount: plan.steps?.length || 0 },
      { sessionId, taskId }
    );

    if (plan.intent === 'empty') {
      setState(AGENT_STATES.IDLE);
      return { status: 'empty', summary: '' };
    }

    if (plan.intent === 'stop') {
      interrupt('user_stop');
      addReceipt({ tool: 'stop_all', status: 'cancelled', summary: 'Stopped pending actions and speech.' });
      return { status: 'cancelled', summary: 'Stopped.' };
    }

    if (plan.intent === 'rejected') {
      eventBus.emit('agent.plan.rejected', { reason: plan.reason }, { sessionId, taskId });
      addReceipt({ tool: 'policy_guard', status: 'failed', summary: plan.reason });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(plan.reason, speak);
      return { status: 'rejected', summary: plan.reason };
    }

    if (plan.intent === 'undo') {
      const res = await undoManager.undoLast(plan.count || 1, { adapter });
      const msg = res.undone.length
        ? `Undid ${res.undone.map((u) => u.description).join('; ')}.${res.skipped.length ? ` Skipped: ${res.skipped[0].reason}` : ''}`
        : res.skipped[0]?.reason || 'Nothing available to undo.';
      addReceipt({ tool: 'undo_last_action', status: res.ok ? 'verified' : 'failed', summary: msg });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(msg, speak);
      return { status: res.ok ? 'success' : 'failed', summary: msg, ...res };
    }

    if (plan.intent === 'redo') {
      const res = await undoManager.redoLast({ adapter });
      const msg = res.ok ? `Redid ${res.description}.` : res.reason;
      addReceipt({ tool: 'redo_last_action', status: res.ok ? 'verified' : 'failed', summary: msg });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(msg, speak);
      return { status: res.ok ? 'success' : 'failed', summary: msg };
    }

    if (plan.intent === 'confirm_yes') {
      return confirmPending(pendingConfirmation?.confirmationId, { speak });
    }

    if (plan.intent === 'confirm_no') {
      return denyPending(pendingConfirmation?.confirmationId, { speak });
    }

    if (plan.intent === 'clarify') {
      addReceipt({ tool: 'clarify', status: 'info', summary: plan.question });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(plan.question, speak);
      return { status: 'needs_clarification', summary: plan.question };
    }

    if (plan.intent === 'unsupported') {
      addReceipt({ tool: 'unsupported', status: 'unsupported', summary: plan.reason });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(plan.reason, speak);
      return { status: 'unsupported', summary: plan.reason };
    }

    if (plan.intent === 'invalid') {
      eventBus.emit('agent.plan.rejected', { reason: plan.reason }, { sessionId, taskId });
      addReceipt({ tool: 'schema_validator', status: 'failed', summary: plan.reason });
      setState(AGENT_STATES.IDLE);
      speakIfEnabled(plan.reason, speak);
      return { status: 'failed', summary: plan.reason };
    }

    if (plan.intent === 'llm_fallback') {
      setState(AGENT_STATES.IDLE);
      if (deferFallback) {
        return { status: 'delegated_llm', text: plan.text, notes: plan.notes || [], summary: '' };
      }
      if (onFallbackToLlm) {
        const res = await onFallbackToLlm(plan.text, { source, speak });
        return { status: 'delegated_llm', summary: res || 'Sent to Physics Copilot.' };
      }
      return { status: 'unhandled', summary: 'No LLM handler configured for general questions.' };
    }

    // Supersede any stale pending confirmation when a new mutating command is issued
    const hasMutation = plan.steps.some((s) => s.risk !== 'read_only');
    if (hasMutation && pendingConfirmation) {
      const prevCfm = pendingConfirmation;
      pendingConfirmation = null;
      eventBus.emit('agent.confirmation.resolved', { confirmationId: prevCfm.confirmationId, approved: false }, { sessionId, taskId: prevCfm.taskId });
    }

    const res = await evaluateAndExecuteSteps(plan.steps, {
      taskId,
      epoch,
      signal,
      speak,
      notes: plan.notes,
      followUpQuestion: plan.followUpQuestion,
      deferFallback,
      snapshot,
    });
    lastTimings = { ...lastTimings, totalMs: Number((nowMs() - tStart).toFixed(2)) };
    recordLatencySample(
      lastTimings.totalMs,
      lastTimings.intentPlanMs,
      lastTimings.executeMs,
      lastTimings.verifyMs
    );
    notifyListeners();
    return res;
  }

  async function runSteps(rawSteps, { label = 'Workflow', speak = false } = {}) {
    if (state === AGENT_STATES.DISPOSING) {
      return { status: 'cancelled', summary: 'Agent runtime is shutting down.' };
    }
    if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
      return { status: 'empty', summary: 'No workflow steps provided.' };
    }
    const validatedSteps = [];
    for (let i = 0; i < rawSteps.length; i++) {
      const check = validateToolCall(rawSteps[i].tool, rawSteps[i].arguments || {});
      if (!check.ok) {
        return { status: 'failed', summary: `Rejected workflow step "${rawSteps[i].tool}": ${check.reason}` };
      }
      validatedSteps.push({
        id: `step-${i + 1}`,
        tool: check.tool.name,
        arguments: check.args,
        risk: check.tool.risk,
        requiresConfirmationByDefault: check.tool.requiresConfirmationByDefault,
      });
    }
    const epoch = ++sessionEpoch;
    if (activeAbortController) activeAbortController.abort();
    activeAbortController = new AbortController();
    const taskId = `wf_${++taskSeq}`;
    currentTaskId = taskId;
    const snapshot = adapter?.getSnapshot?.() || null;
    if (pendingConfirmation) {
      const prevCfm = pendingConfirmation;
      pendingConfirmation = null;
      eventBus.emit('agent.confirmation.resolved', { confirmationId: prevCfm.confirmationId, approved: false }, { sessionId, taskId: prevCfm.taskId });
    }
    const res = await evaluateAndExecuteSteps(validatedSteps, {
      taskId,
      epoch,
      signal: activeAbortController.signal,
      speak,
      notes: [`${label}:`],
      snapshot,
    });
    notifyListeners();
    return res;
  }

  async function confirmPending(confirmationId, { taskId = null, speak = false } = {}) {
    const currentRevision = adapter?.getSnapshot?.()?.revision ?? null;
    const check = validateConfirmation(pendingConfirmation, {
      confirmationId,
      taskId: taskId || pendingConfirmation?.taskId,
      currentRevision,
      proposedSteps: pendingConfirmation?.steps,
    });
    if (!check.ok) {
      if (check.code === 'stale_state' || check.reason?.includes('expired')) {
        pendingConfirmation = null;
        if (state === AGENT_STATES.WAITING_FOR_CONFIRMATION) setState(AGENT_STATES.IDLE);
      }
      addReceipt({ tool: 'confirmation', status: 'failed', summary: check.reason });
      return { status: check.code || 'invalid_confirmation', summary: check.reason };
    }

    const record = pendingConfirmation;
    pendingConfirmation = null;
    eventBus.emit('agent.confirmation.resolved', { confirmationId: record.confirmationId, approved: true }, { sessionId, taskId: record.taskId });

    const epoch = ++sessionEpoch;
    activeAbortController = new AbortController();
    return executeValidatedSteps(record.steps, {
      taskId: record.taskId,
      epoch,
      signal: activeAbortController.signal,
      speak,
    });
  }

  function denyPending(confirmationId, { speak = false } = {}) {
    if (!pendingConfirmation) {
      return { status: 'no_pending', summary: 'No pending confirmation to cancel.' };
    }
    if (confirmationId && pendingConfirmation.confirmationId !== confirmationId) {
      return { status: 'invalid_confirmation', summary: 'Confirmation ID mismatch.' };
    }
    const denied = pendingConfirmation;
    pendingConfirmation = null;
    eventBus.emit('agent.confirmation.resolved', { confirmationId: denied.confirmationId, approved: false }, { sessionId, taskId: denied.taskId });
    addReceipt({ tool: denied.steps[0]?.tool || 'action', status: 'cancelled', summary: 'User declined pending action.' });
    setState(AGENT_STATES.IDLE);
    speakIfEnabled('Cancelled.', speak);
    return { status: 'cancelled', summary: 'Pending action cancelled.' };
  }

  async function executeDirectTool(name, rawArgs = {}, { speak = false } = {}) {
    if (state === AGENT_STATES.DISPOSING) {
      return { status: 'cancelled', summary: 'Agent runtime is shutting down.' };
    }
    const check = validateToolCall(name, rawArgs);
    if (!check.ok) {
      return { status: 'failed', summary: check.reason };
    }
    const tool = check.tool;
    const epoch = ++sessionEpoch;
    if (activeAbortController) activeAbortController.abort();
    activeAbortController = new AbortController();
    const taskId = `direct_${++taskSeq}`;
    currentTaskId = taskId;
    const snapshot = adapter?.getSnapshot?.() || null;
    if (pendingConfirmation) {
      const prevCfm = pendingConfirmation;
      pendingConfirmation = null;
      eventBus.emit('agent.confirmation.resolved', { confirmationId: prevCfm.confirmationId, approved: false }, { sessionId, taskId: prevCfm.taskId });
    }
    return evaluateAndExecuteSteps(
      [{
        id: 'step-1',
        tool: tool.name,
        arguments: check.args,
        risk: tool.risk,
        requiresConfirmationByDefault: tool.requiresConfirmationByDefault,
      }],
      { taskId, epoch, signal: activeAbortController.signal, speak, snapshot }
    );
  }

  function interrupt(reason = 'barge_in') {
    sessionEpoch++;
    lastCancelReason = reason;
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    pendingConfirmation = null;
    onStopSpeech?.();
    eventBus.emit('voice.user_interrupted', { reason }, { sessionId, taskId: currentTaskId });
    if (state !== AGENT_STATES.DISPOSING) {
      setState(AGENT_STATES.INTERRUPTED, reason);
      setState(AGENT_STATES.IDLE, 'recovered_from_interrupt');
    }
  }

  function setMode(nextMode) {
    if (!Object.values(EXECUTION_MODES).includes(nextMode)) return false;
    mode = nextMode;
    notifyListeners();
    return true;
  }

  function notifyVoiceState(voiceState, partialText = '') {
    if (state === AGENT_STATES.DISPOSING) return;
    if (voiceState === 'listening') {
      if (state === AGENT_STATES.SPEAKING) interrupt('barge_in');
      setState(AGENT_STATES.LISTENING);
    } else if (voiceState === 'transcribing') {
      eventBus.emit('voice.partial_transcript', { length: partialText.length }, { sessionId, taskId: currentTaskId });
      if (state === AGENT_STATES.LISTENING || state === AGENT_STATES.IDLE) {
        setState(AGENT_STATES.TRANSCRIBING);
      }
    } else if (voiceState === 'idle' && (state === AGENT_STATES.LISTENING || state === AGENT_STATES.TRANSCRIBING)) {
      setState(AGENT_STATES.IDLE);
    } else if (voiceState === 'error') {
      lastError = partialText || 'Voice error.';
      eventBus.emit('agent.error', { message: lastError }, { sessionId, taskId: currentTaskId });
      setState(AGENT_STATES.ERROR, lastError);
    }
  }

  function undo(count = 1) {
    return undoManager.undoLast(count, { adapter });
  }

  function dispose() {
    setState(AGENT_STATES.DISPOSING);
    sessionEpoch++;
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    pendingConfirmation = null;
    onStopSpeech?.();
    eventBus.emit('voice.session.stopped', { reason: 'dispose' }, { sessionId });
    setState(AGENT_STATES.OFF);
    stateListeners.clear();
  }

  function subscribe(listener) {
    stateListeners.add(listener);
    listener(getStatus());
    return () => stateListeners.delete(listener);
  }

  return {
    eventBus,
    getStatus,
    subscribe,
    processInput,
    runSteps,
    confirmPending,
    denyPending,
    executeDirectTool,
    interrupt,
    setMode,
    notifyVoiceState,
    notifySpeechFinished,
    undo,
    redo: () => undoManager.redoLast({ adapter }),
    dispose,
    getHistory: (n) => eventBus.getHistory(n),
    getUndoList: () => undoManager.list(),
  };
}
