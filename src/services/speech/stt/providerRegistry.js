/**
 * Provider-neutral Speech-To-Text (STT) provider registry (Master Prompt XXI).
 * Exposes explicit privacy labels so the UI NEVER mislabels cloud-backed browser STT as local,
 * and does NOT bundle/download multi-hundred-MB local weights without explicit user consent.
 */

import { createWebSpeechFallback } from './webSpeechFallback.js';

const PROVIDERS = new Map();

export function registerSttProvider(descriptor) {
  if (!descriptor || typeof descriptor.id !== 'string' || !descriptor.id.trim()) {
    throw new Error('STT provider descriptor must include a non-empty string id.');
  }
  PROVIDERS.set(descriptor.id, Object.freeze({ ...descriptor }));
}

export function listSttProviders() {
  return Array.from(PROVIDERS.values()).map((p) => ({
    id: p.id,
    label: p.label,
    privacy: p.privacy,
    supportedLanguages: [...(p.supportedLanguages || [])],
    supportsPartials: Boolean(p.supportsPartials),
    supportsNBest: Boolean(p.supportsNBest),
    available: typeof p.isSupported === 'function' ? Boolean(p.isSupported()) : Boolean(p.available),
    note: p.note || '',
  }));
}

export function getSttProvider(id) {
  return PROVIDERS.get(id) || PROVIDERS.get('browser-stt') || null;
}

// Active fallback: browser-native SpeechRecognition (honestly labeled 'browser-uncertain')
registerSttProvider({
  id: 'browser-stt',
  label: 'Browser Speech Recognition',
  privacy: 'browser-uncertain',
  supportedLanguages: ['en-IN', 'hi-IN', 'en-US', 'en-GB'],
  supportsPartials: true,
  supportsNBest: false,
  note: 'May route audio through browser/OS cloud services. Zero model download.',
  isSupported: () => {
    if (typeof window === 'undefined') return false;
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  },
  create: () => createWebSpeechFallback(),
});

// Honest descriptor for future consent-gated local Whisper WebGPU/WASM worker
registerSttProvider({
  id: 'browser-whisper-local',
  label: 'Local Whisper (WebGPU / WASM — not yet bundled)',
  privacy: 'local',
  supportedLanguages: ['en', 'hi', 'auto'],
  supportsPartials: false,
  supportsNBest: false,
  available: false,
  note: 'Planned optional download (~120–206 MB). Requires user consent and Hinglish WER benchmark before enabling.',
  isSupported: () => false,
  create: () => null,
});
