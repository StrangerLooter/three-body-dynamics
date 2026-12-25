/**
 * Clean-room bridge mapping Gemini Live function calls strictly onto the existing
 * Three-Body Dynamics allowlisted 70-tool registry + policyEngine + appAdapter.
 *
 * Guarantees:
 * - No tool outside toolRegistry.js can ever execute.
 * - High-risk mutations (e.g., reset_simulation) NEVER auto-execute; they raise the
 *   existing bound confirmation card via runtime.runSteps() and reply to Live voice.
 * - toolCallCancellation aborts in-flight calls and suppresses stale responses.
 */

import { listTools, getTool, validateToolCall } from '../tools/toolRegistry.js';
import { RISK_LEVELS, evaluateToolPolicy } from '../core/policyEngine.js';

export const LIVE_SYSTEM_INSTRUCTION = [
  'You are JARVIS, the voice control assistant for Three-Body Dynamics, a classical Newtonian three-body gravitational simulator.',
  'Everything you say is spoken out loud in real time. Keep answers to 1 to 2 short, plain-spoken sentences with contractions.',
  'Never output Markdown, LaTeX, bullet lists, code, file paths, emoji, or bracketed cues.',
  'Always use the provided allowlisted simulator tools to change presets, integrators, camera, visuals, or transport.',
  'If a tool says it is waiting for user confirmation on screen, politely ask the user to click Confirm.',
  'Reply in the same language the user speaks (English, Hindi, or Hinglish). Never claim General Relativity or full ephemeris accuracy.',
].join(' ');

const SLOW_TOOL_NAMES = new Set([
  'run_validation_benchmark',
  'run_batch_sweep',
  'export_csv',
  'export_json',
]);

function stripNullFields(value) {
  if (Array.isArray(value)) return value.map(stripNullFields);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== null && v !== undefined) out[k] = stripNullFields(v);
    }
    return out;
  }
  return value;
}

/**
 * Convert allowlisted tools from toolRegistry.js to Gemini Live functionDeclarations.
 */
export function buildLiveFunctionDeclarations(registry = null) {
  const list = registry
    ? Array.isArray(registry)
      ? registry
      : registry instanceof Map
      ? Array.from(registry.values())
      : Object.values(registry)
    : listTools();
  const declarations = [];
  for (const tool of list) {
    const schema = tool.inputSchema || tool.schema;
    if (!tool?.name || !schema) continue;
    declarations.push({
      name: tool.name,
      description: tool.description || tool.name,
      parameters: schema,
      ...(SLOW_TOOL_NAMES.has(tool.name) ? { behavior: 'NON_BLOCKING' } : {}),
    });
  }
  return declarations;
}

/**
 * Create an abortable Live tool executor bound to the existing AgentRuntime + adapter.
 */
export function createLiveToolBridge({
  runtime,
  adapter,
  onReceipt = null,
  respond = null,
} = {}) {
  const inFlight = new Map(); // callId -> AbortController

  async function executeOne({ id, name, args }) {
    const ac = new AbortController();
    inFlight.set(id, ac);

    try {
      const tool = getTool(name);
      if (!tool) {
        return { id, name, response: { error: `Tool "${name}" is not allowlisted.` } };
      }

      const cleanedArgs = stripNullFields(args || {});
      const validation = validateToolCall(name, cleanedArgs);
      if (!validation?.ok) {
        return {
          id,
          name,
          response: { error: validation?.reason || `Invalid arguments for ${name}.` },
        };
      }

      const mode = runtime?.getStatus?.()?.mode || 'assist';
      const policy = evaluateToolPolicy({
        mode,
        risk: tool.risk || RISK_LEVELS.DISALLOWED,
        requiresConfirmationByDefault: Boolean(tool.requiresConfirmationByDefault),
        explicitlyRequested: true,
      });

      if (policy.decision === 'deny') {
        return { id, name, response: { error: policy.reason } };
      }

      if (ac.signal.aborted) return null;

      // Delegate execution to runtime.runSteps so bound confirmations, undo stack,
      // event bus, and postcondition verification stay strictly unified.
      const validArgs = validation.args ?? cleanedArgs;
      const res = await runtime?.runSteps?.(
        [{ id: `live_${id}`, tool: name, arguments: validArgs }],
        { label: `Voice: ${name}`, speak: false }
      );

      if (ac.signal.aborted) return null;

      if (res?.status === 'needs_confirmation' || res?.status === 'awaiting_confirmation') {
        onReceipt?.({ heard: name, status: res.summary || 'Waiting for confirmation on screen.' });
        return {
          id,
          name,
          response: {
            output: 'Waiting for user confirmation on screen. Ask the user to confirm before proceeding.',
          },
        };
      }

      if (res?.status === 'completed' || res?.status === 'ok' || res?.executed?.length > 0) {
        const msg = res?.summary || `${name} completed.`;
        onReceipt?.({ heard: name, status: msg });
        return { id, name, response: { output: msg } };
      }

      const errMsg = res?.summary || res?.failed?.[0]?.reason || `${name} did not complete.`;
      onReceipt?.({ heard: name, status: errMsg });
      return { id, name, response: { error: errMsg } };
    } catch (err) {
      if (ac.signal.aborted) return null;
      return { id, name, response: { error: err?.message || 'Tool execution failed.' } };
    } finally {
      inFlight.delete(id);
    }
  }

  async function handleToolCalls(calls = []) {
    if (!Array.isArray(calls) || calls.length === 0) return [];
    const quick = calls.filter((c) => !SLOW_TOOL_NAMES.has(c.name));
    const slow = calls.filter((c) => SLOW_TOOL_NAMES.has(c.name));

    const runGroup = async (group) => {
      if (group.length === 0) return [];
      const results = (await Promise.all(group.map(executeOne))).filter(Boolean);
      if (results.length > 0) {
        respond?.(results);
      }
      return results;
    };

    const [quickRes, slowRes] = await Promise.all([runGroup(quick), runGroup(slow)]);
    return [...quickRes, ...slowRes];
  }

  function cancelCalls(ids = []) {
    for (const id of ids) {
      const ac = inFlight.get(id);
      if (ac) {
        ac.abort();
        inFlight.delete(id);
      }
    }
  }

  function cancelAll() {
    for (const ac of inFlight.values()) {
      ac.abort();
    }
    inFlight.clear();
  }

  return {
    handleToolCalls,
    cancelCalls,
    cancelAll,
    getInFlightCount: () => inFlight.size,
  };
}
