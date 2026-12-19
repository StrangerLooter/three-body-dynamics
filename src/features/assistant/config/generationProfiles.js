/**
 * Named generation parameter profiles and capability-aware parameter resolver.
 */

import { getModelById, DEFAULT_MODEL_ID } from './modelRegistry.js';

export const RESPONSE_STYLES = {
  concise: {
    id: 'concise',
    label: 'Concise',
    maxOutputTokens: 280,
    instruction: 'Keep the response brief, focused, and under 150 words unless a derivation is required.',
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced',
    maxOutputTokens: 650,
    instruction: 'Give a clear, well-structured answer with key equations and simulation context where relevant.',
  },
  detailed: {
    id: 'detailed',
    label: 'Detailed',
    maxOutputTokens: 1200,
    instruction: 'Provide a thorough scientific explanation with explicit equations, caveats, and structured formatting.',
  },
};

export const GENERATION_PROFILES = {
  normal: { temperature: 0.25, topP: 0.9, responseStyle: 'balanced' },
  quick: { temperature: 0.15, topP: 0.85, responseStyle: 'concise' },
  learn: { temperature: 0.3, topP: 0.9, responseStyle: 'balanced' },
  math: { temperature: 0.1, topP: 0.85, responseStyle: 'detailed' },
  research: { temperature: 0.15, topP: 0.85, responseStyle: 'detailed' },
  code: { temperature: 0.15, topP: 0.85, responseStyle: 'detailed' },
  experiment: { temperature: 0.2, topP: 0.9, responseStyle: 'detailed' },
  report: { temperature: 0.15, topP: 0.85, responseStyle: 'detailed' },
  quiz: { temperature: 0.35, topP: 0.9, responseStyle: 'concise' },
  judge: { temperature: 0.25, topP: 0.9, responseStyle: 'concise' },
  narrate: { temperature: 0.45, topP: 0.9, responseStyle: 'concise' },
};

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Resolve validated generation parameters constrained by model capabilities.
 */
export function resolveGenerationParams({
  mode = 'normal',
  responseStyle = null,
  modelId = DEFAULT_MODEL_ID,
  overrides = {},
} = {}) {
  const profile = GENERATION_PROFILES[mode] || GENERATION_PROFILES.normal;
  const styleId = responseStyle && RESPONSE_STYLES[responseStyle] ? responseStyle : profile.responseStyle;
  const style = RESPONSE_STYLES[styleId] || RESPONSE_STYLES.balanced;
  const model = getModelById(modelId);
  const caps = model?.capabilities || { temperature: true, topP: true };
  const constraints = model?.parameterConstraints || {
    temperature: { min: 0, max: 2 },
    topP: { min: 0.05, max: 1 },
    maxOutputTokens: { min: 64, max: 2048 },
  };

  const maxCap = Math.min(2048, constraints.maxOutputTokens?.max || 2048);
  const minCap = constraints.maxOutputTokens?.min || 64;
  const rawMaxTokens = overrides.maxOutputTokens ?? style.maxOutputTokens;
  const maxOutputTokens = Math.round(clamp(Number(rawMaxTokens) || style.maxOutputTokens, minCap, maxCap));

  const out = { maxOutputTokens, responseStyle: styleId };

  if (caps.temperature) {
    const rawTemp = overrides.temperature ?? profile.temperature;
    out.temperature = Number(
      clamp(
        Number.isFinite(Number(rawTemp)) ? Number(rawTemp) : profile.temperature,
        constraints.temperature?.min ?? 0,
        constraints.temperature?.max ?? 2
      ).toFixed(2)
    );
  }

  if (caps.topP && overrides.topP != null) {
    out.topP = Number(
      clamp(
        Number.isFinite(Number(overrides.topP)) ? Number(overrides.topP) : profile.topP,
        constraints.topP?.min ?? 0.05,
        constraints.topP?.max ?? 1
      ).toFixed(2)
    );
  }

  return out;
}
