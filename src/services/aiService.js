/**
 * Facade over the modular Physics Copilot architecture in src/features/assistant/.
 * Preserves backward-compatible exports for tests and simulator integrations.
 */

import { DEFAULT_MODEL_ID, AVAILABLE_MODELS } from '../features/assistant/config/modelRegistry.js';
import { SYSTEM_PROMPTS, TEAM_LINE } from '../features/assistant/config/systemInstructions.js';
import { buildSimulationContext } from '../features/assistant/context/buildSimulationContext.js';
import { parseNaturalLanguageCommand } from '../features/assistant/commands/commandParser.js';
import { groqAdapter, stripThinkTags } from '../features/assistant/providers/groqAdapter.js';

export const GROQ_STORAGE_KEY = 'groq_api_key';
export { DEFAULT_MODEL_ID, AVAILABLE_MODELS, SYSTEM_PROMPTS, TEAM_LINE, stripThinkTags, parseNaturalLanguageCommand };

// Session-memory BYOK key (never persisted to localStorage by default)
let sessionApiKey = '';

export function hasLegacyStoredApiKey() {
  try {
    return Boolean(typeof window !== 'undefined' && window.localStorage.getItem(GROQ_STORAGE_KEY)?.trim());
  } catch (_e) {
    return false;
  }
}

export function clearLegacyStoredApiKey() {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(GROQ_STORAGE_KEY);
  } catch (_e) { /* ignore */ }
}

export function getStoredApiKey() {
  return sessionApiKey;
}

export function saveStoredApiKey(key, { persist = false } = {}) {
  const clean = typeof key === 'string' ? key.trim() : '';
  sessionApiKey = clean;
  try {
    if (typeof window !== 'undefined') {
      if (persist && clean) {
        window.localStorage.setItem(GROQ_STORAGE_KEY, clean);
      } else {
        window.localStorage.removeItem(GROQ_STORAGE_KEY);
      }
    }
  } catch (_e) { /* ignore */ }
}

export function buildSimSnapshot(sim, sysB = null) {
  return buildSimulationContext(sim, sysB).text;
}

export async function callGroqChat({
  apiKey,
  messages,
  mode = 'normal',
  responseStyle = 'balanced',
  simStateSnapshot = '',
  model = DEFAULT_MODEL_ID,
  generation = {},
  signal = null,
}) {
  const effectiveKey = apiKey || getStoredApiKey();
  const res = await groqAdapter.generate(
    {
      apiKey: effectiveKey,
      messages,
      mode,
      responseStyle,
      simulationSnapshot: simStateSnapshot,
      model,
      generation,
    },
    { signal }
  );
  return res.content || '(No response received)';
}

export function getLocalPhysicsAnswer(query, apiKeyPresent = false) {
  if (!query || typeof query !== 'string') return null;
  const q = query.toLowerCase().trim();

  if (
    q.includes('groq') ||
    q.includes('connected') ||
    q.includes('api key') ||
    q.includes('which ai') ||
    q.includes('which model') ||
    q.includes('llm')
  ) {
    if (!apiKeyPresent) {
      return (
        '🔌 **Groq AI Status: Local BYOK Key not configured**\n' +
        '• **Session BYOK Key:** not configured in this browser session.\n' +
        '• **Hosted Mode:** Requests use the validated `/api/chat/stream` server proxy when `GROQ_API_KEY` is configured on the server.\n' +
        '• **Offline Fallback:** Local command execution (`pause`, `play`, `load figure-8`, `integrator yoshida4`) works without a key.'
      );
    }
    return (
      '⚡ **Groq AI Status: Session BYOK Key configured locally**\n' +
      '• **Mode:** Session-memory BYOK (not persisted to `localStorage`).\n' +
      '• **Default Model:** `' + DEFAULT_MODEL_ID + '` (switchable in Settings).'
    );
  }

  return null;
}
