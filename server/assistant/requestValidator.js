/**
 * Strict server-side request validator and trusted system prompt assembler.
 * Rejects forged system/tool roles, unallowlisted models, and oversized payloads.
 */

import { DEFAULT_MODEL_ID, isModelAllowed, getModelById } from '../../src/features/assistant/config/modelRegistry.js';
import { isModeAllowed } from '../../src/features/assistant/config/assistantModes.js';
import { resolveGenerationParams } from '../../src/features/assistant/config/generationProfiles.js';
import { buildSystemInstruction } from '../../src/features/assistant/config/systemInstructions.js';

export const REQUEST_LIMITS = {
  maxBodyBytes: 64 * 1024,
  maxMessages: 24,
  maxMessageChars: 8000,
  maxTotalChars: 32000,
  maxSnapshotChars: 2500,
  upstreamTimeoutMs: 25000,
};

export function validateChatRequest(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, code: 'INVALID_REQUEST', userMessage: 'Request body must be a JSON object.' };
  }

  const rawBytes = JSON.stringify(body).length;
  if (rawBytes > REQUEST_LIMITS.maxBodyBytes) {
    return { ok: false, status: 413, code: 'INVALID_REQUEST', userMessage: 'Request payload exceeds 64 KB limit.' };
  }

  const model = body.model || DEFAULT_MODEL_ID;
  if (typeof model !== 'string' || !isModelAllowed(model)) {
    return {
      ok: false,
      status: 404,
      code: 'MODEL_UNAVAILABLE',
      userMessage: `Model "${String(model).slice(0, 64)}" is not in the allowlisted model registry.`,
    };
  }

  const mode = body.mode || 'normal';
  if (typeof mode !== 'string' || !isModeAllowed(mode)) {
    return { ok: false, status: 400, code: 'INVALID_REQUEST', userMessage: `Unsupported assistant mode "${String(mode).slice(0, 32)}".` };
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return { ok: false, status: 400, code: 'INVALID_REQUEST', userMessage: 'Messages array must contain at least one message.' };
  }

  if (body.messages.length > REQUEST_LIMITS.maxMessages) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_REQUEST',
      userMessage: `Too many messages in request (max ${REQUEST_LIMITS.maxMessages}).`,
    };
  }

  let totalChars = 0;
  const cleanMessages = [];
  for (const m of body.messages) {
    if (!m || typeof m !== 'object') {
      return { ok: false, status: 400, code: 'INVALID_REQUEST', userMessage: 'Malformed message entry.' };
    }
    if (m.role !== 'user' && m.role !== 'assistant') {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_REQUEST',
        userMessage: `Disallowed message role "${String(m.role)}". Only user and assistant roles are permitted.`,
      };
    }
    if (typeof m.content !== 'string' || m.content.trim().length === 0) {
      return { ok: false, status: 400, code: 'INVALID_REQUEST', userMessage: 'Message content must be a non-empty string.' };
    }
    if (m.content.length > REQUEST_LIMITS.maxMessageChars) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_REQUEST',
        userMessage: `Message exceeds ${REQUEST_LIMITS.maxMessageChars} character limit.`,
      };
    }
    totalChars += m.content.length;
    cleanMessages.push({ role: m.role, content: m.content });
  }

  if (totalChars > REQUEST_LIMITS.maxTotalChars) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_REQUEST',
      userMessage: `Total transcript exceeds ${REQUEST_LIMITS.maxTotalChars} character limit.`,
    };
  }

  const includeSim = Boolean(body.context?.includeSimulation);
  const snapshotText =
    includeSim && typeof body.context?.snapshotText === 'string'
      ? body.context.snapshotText.slice(0, REQUEST_LIMITS.maxSnapshotChars)
      : '';

  const genOverrides = body.generation && typeof body.generation === 'object' ? body.generation : {};
  const resolvedGen = resolveGenerationParams({
    mode,
    responseStyle: body.responseStyle || genOverrides.responseStyle || null,
    modelId: model,
    overrides: genOverrides,
  });

  const systemInstruction = buildSystemInstruction({
    mode,
    responseStyle: resolvedGen.responseStyle,
    simulationSnapshot: snapshotText,
  });

  const modelDescriptor = getModelById(model);
  const upstreamBody = {
    model,
    messages: [{ role: 'system', content: systemInstruction }, ...cleanMessages],
    max_tokens: resolvedGen.maxOutputTokens,
  };
  if (modelDescriptor?.capabilities?.temperature && resolvedGen.temperature != null) {
    upstreamBody.temperature = resolvedGen.temperature;
  }
  if (modelDescriptor?.capabilities?.topP && resolvedGen.topP != null) {
    upstreamBody.top_p = resolvedGen.topP;
  }

  return {
    ok: true,
    model,
    mode,
    turnId: typeof body.turnId === 'string' ? body.turnId.slice(0, 64) : null,
    upstreamBody,
  };
}
