/**
 * Groq AIProviderAdapter implementation.
 * Supports same-origin backend (/api/chat/stream & /api/chat) by default,
 * plus optional session-memory BYOK direct requests. Never silently swaps models.
 */

import { MODEL_REGISTRY, DEFAULT_MODEL_ID, getModelById } from '../config/modelRegistry.js';
import { resolveGenerationParams } from '../config/generationProfiles.js';
import { buildSystemInstruction } from '../config/systemInstructions.js';
import { applyContextBudget } from '../context/buildSimulationContext.js';
import { parseSSEStream } from '../api/streamParser.js';
import {
  ERROR_CODES,
  createNormalizedError,
  mapHttpStatusToError,
} from '../core/errorMapper.js';

async function fetchWithBackoff(url, init, signal) {
  let res = await fetch(url, init);
  if ((res.status === 429 || res.status === 503) && !signal?.aborted) {
    const retryAfterSec = Number(res.headers?.get?.('Retry-After'));
    const waitMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
      ? Math.min(2500, retryAfterSec * 1000)
      : 600;
    await new Promise((r) => setTimeout(r, waitMs));
    if (!signal?.aborted) {
      res = await fetch(url, init);
    }
  }
  return res;
}

export function stripThinkTags(text) {
  if (!text) return '';
  return text
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s+/, '')
    .trim();
}

export const groqAdapter = {
  id: 'groq',

  async listModels() {
    return MODEL_REGISTRY;
  },

  validateParameters(modelId, parameters = {}) {
    const model = getModelById(modelId);
    if (!model || model.status !== 'available') {
      return { valid: false, reason: `Model "${modelId}" is not available.` };
    }
    return { valid: true, model };
  },

  /**
   * Stream response events from /api/chat/stream (or direct Groq SSE if session BYOK key is active).
   */
  async *stream(request, { signal = null } = {}) {
    const {
      apiKey = '',
      model = DEFAULT_MODEL_ID,
      mode = 'normal',
      responseStyle = 'balanced',
      messages = [],
      simulationSnapshot = '',
      generation = {},
      conversationId = null,
      turnId = null,
    } = request;

    const resolved = resolveGenerationParams({
      mode,
      responseStyle,
      modelId: model,
      overrides: generation,
    });

    const budgetedMessages = applyContextBudget(messages);
    const hasSessionKey = Boolean(apiKey && apiKey.trim());

    if (hasSessionKey) {
      // Optional direct browser BYOK SSE stream
      const systemContent = buildSystemInstruction({ mode, responseStyle: resolved.responseStyle, simulationSnapshot });
      const payload = {
        model,
        messages: [{ role: 'system', content: systemContent }, ...budgetedMessages],
        max_tokens: resolved.maxOutputTokens,
        stream: true,
      };
      if (resolved.temperature != null) payload.temperature = resolved.temperature;
      if (resolved.topP != null) payload.top_p = resolved.topP;

      const res = await fetchWithBackoff(
        'https://api.groq.com/openai/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey.trim()}`,
          },
          body: JSON.stringify(payload),
          signal: signal || undefined,
        },
        signal
      );

      if (!res.ok) {
        let errJson = {};
        try { errJson = await res.json(); } catch (_e) { /* ignore */ }
        const retryAfter = res.headers?.get?.('Retry-After');
        throw mapHttpStatusToError(res.status, errJson, {
          model,
          retryAfterMs: retryAfter ? Number(retryAfter) * 1000 : null,
        });
      }

      if (!res.body) {
        throw createNormalizedError({
          code: ERROR_CODES.STREAM_INTERRUPTED,
          category: 'network',
          userMessage: 'Streaming body unavailable from provider.',
          retryable: true,
        });
      }

      yield { type: 'message_start', model, turnId };
      let usage = null;
      for await (const evt of parseSSEStream(res.body)) {
        if (evt.type === 'stream_done') break;
        const delta = evt.choices?.[0]?.delta?.content;
        if (delta) yield { type: 'content_delta', delta };
        if (evt.x_groq?.usage || evt.usage) {
          const u = evt.x_groq?.usage || evt.usage;
          usage = { inputTokens: u.prompt_tokens ?? null, outputTokens: u.completion_tokens ?? null };
        }
      }
      if (usage) yield { type: 'usage', ...usage };
      yield { type: 'message_complete', finishReason: 'stop' };
      return;
    }

    // Default hosted path: same-origin validated streaming proxy
    const res = await fetchWithBackoff(
      '/api/chat/stream',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          turnId,
          model,
          mode,
          responseStyle: resolved.responseStyle,
          messages: budgetedMessages,
          context: {
            includeSimulation: Boolean(simulationSnapshot),
            snapshotText: simulationSnapshot || '',
          },
          generation: resolved,
        }),
        signal: signal || undefined,
      },
      signal
    );

    if (!res.ok) {
      let errJson = {};
      try { errJson = await res.json(); } catch (_e) { /* ignore */ }
      const retryAfter = res.headers?.get?.('Retry-After');
      throw mapHttpStatusToError(res.status, errJson, {
        model,
        retryAfterMs: retryAfter ? Number(retryAfter) * 1000 : null,
      });
    }

    if (!res.body) {
      throw createNormalizedError({
        code: ERROR_CODES.STREAM_INTERRUPTED,
        category: 'network',
        userMessage: 'Streaming response body unavailable.',
        retryable: true,
      });
    }

    for await (const evt of parseSSEStream(res.body)) {
      if (evt.type === 'stream_done') break;
      if (evt.type === 'message_error') {
        throw createNormalizedError(evt.error);
      }
      yield evt;
    }
  },

  /**
   * Non-streaming completion (used by live narration or fallback).
   */
  async generate(request, { signal = null } = {}) {
    let fullText = '';
    let usage = null;
    let modelUsed = request.model || DEFAULT_MODEL_ID;
    for await (const evt of this.stream(request, { signal })) {
      if (evt.type === 'message_start' && evt.model) modelUsed = evt.model;
      else if (evt.type === 'content_delta' && evt.delta) fullText += evt.delta;
      else if (evt.type === 'usage') usage = { inputTokens: evt.inputTokens, outputTokens: evt.outputTokens };
    }
    return {
      content: stripThinkTags(fullText),
      model: modelUsed,
      usage,
    };
  },
};
