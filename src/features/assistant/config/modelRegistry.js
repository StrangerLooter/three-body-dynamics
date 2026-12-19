/**
 * Normalized Provider-Neutral Model Registry (Groq-first).
 * Server enforces this allowlist; browser uses it for capability-aware UI.
 */

export const DEFAULT_MODEL_ID = 'llama-3.3-70b-versatile';

export const MODEL_REGISTRY = [
  {
    id: 'llama-3.3-70b-versatile',
    provider: 'groq',
    displayName: 'Llama 3.3 70B Versatile',
    category: 'Balanced',
    description: 'Strong general physics reasoning, derivations, and structured outputs',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    capabilities: {
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      vision: false,
      temperature: true,
      topP: true,
    },
    status: 'available',
    defaultParameters: { temperature: 0.2, topP: 0.9 },
    parameterConstraints: {
      temperature: { min: 0, max: 2, step: 0.05 },
      topP: { min: 0.05, max: 1, step: 0.05 },
      maxOutputTokens: { min: 64, max: 4096 },
    },
  },
  {
    id: 'llama-3.1-8b-instant',
    provider: 'groq',
    displayName: 'Llama 3.1 8B Instant',
    category: 'Fast',
    description: 'Ultra-low latency responses for quick checks and live narration',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    capabilities: {
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      vision: false,
      temperature: true,
      topP: true,
    },
    status: 'available',
    defaultParameters: { temperature: 0.2, topP: 0.9 },
    parameterConstraints: {
      temperature: { min: 0, max: 2, step: 0.05 },
      topP: { min: 0.05, max: 1, step: 0.05 },
      maxOutputTokens: { min: 64, max: 4096 },
    },
  },
  {
    id: 'openai/gpt-oss-120b',
    provider: 'groq',
    displayName: 'GPT-OSS 120B',
    category: 'Advanced reasoning',
    description: 'High-capacity reasoning model for derivations and deep analysis',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    capabilities: {
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      vision: false,
      temperature: true,
      topP: true,
    },
    status: 'available',
    defaultParameters: { temperature: 0.15, topP: 0.85 },
    parameterConstraints: {
      temperature: { min: 0, max: 2, step: 0.05 },
      topP: { min: 0.05, max: 1, step: 0.05 },
      maxOutputTokens: { min: 64, max: 4096 },
    },
  },
  {
    id: 'openai/gpt-oss-20b',
    provider: 'groq',
    displayName: 'GPT-OSS 20B',
    category: 'Fast',
    description: 'Compact reasoning model with fast time-to-first-token',
    contextWindow: 131072,
    maxOutputTokens: 4096,
    capabilities: {
      streaming: true,
      toolCalling: true,
      structuredOutput: true,
      vision: false,
      temperature: true,
      topP: true,
    },
    status: 'available',
    defaultParameters: { temperature: 0.2, topP: 0.9 },
    parameterConstraints: {
      temperature: { min: 0, max: 2, step: 0.05 },
      topP: { min: 0.05, max: 1, step: 0.05 },
      maxOutputTokens: { min: 64, max: 4096 },
    },
  },
];

export const AVAILABLE_MODELS = MODEL_REGISTRY.map((m) => ({
  id: m.id,
  label: m.id === DEFAULT_MODEL_ID ? `${m.displayName} (Default)` : m.displayName,
  description: m.description,
  category: m.category,
  capabilities: m.capabilities,
  status: m.status,
}));

export function getModelById(modelId) {
  return MODEL_REGISTRY.find((m) => m.id === modelId) || null;
}

export function isModelAllowed(modelId) {
  const m = getModelById(modelId);
  return Boolean(m && m.status === 'available');
}
