/**
 * Verified Kokoro-82M voice presets (IDs confirmed in hexgrad/kokoro kokoro.js/src/voices.js)
 * and speaking-rate constraints. Style direction only — never impersonates real actors.
 */

export const DEFAULT_VOICE_ID = 'bm_george';
export const DEFAULT_SPEECH_RATE = 0.98;
export const MIN_SPEECH_RATE = 0.85;
export const MAX_SPEECH_RATE = 1.15;

export const VOICE_PRESETS = [
  {
    id: 'bm_george',
    label: 'JARVIS-inspired · British English (George)',
    shortLabel: 'British · George',
    accent: 'en-GB',
    gender: 'masculine',
    description: 'Calm, articulate, slightly deep British delivery suited for physics explanations.',
  },
  {
    id: 'bm_lewis',
    label: 'Formal · British English (Lewis)',
    shortLabel: 'British · Lewis',
    accent: 'en-GB',
    gender: 'masculine',
    description: 'Clear formal British voice for equations and structured summaries.',
  },
  {
    id: 'bm_fable',
    label: 'Warm Narrative · British English (Fable)',
    shortLabel: 'British · Fable',
    accent: 'en-GB',
    gender: 'masculine',
    description: 'Smooth narrative British delivery for orbital walkthroughs.',
  },
  {
    id: 'am_michael',
    label: 'Natural · American English (Michael)',
    shortLabel: 'American · Michael',
    accent: 'en-US',
    gender: 'masculine',
    description: 'Balanced natural American English alternative.',
  },
  {
    id: 'am_fenrir',
    label: 'Resonant · American English (Fenrir)',
    shortLabel: 'American · Fenrir',
    accent: 'en-US',
    gender: 'masculine',
    description: 'Deeper American delivery with clear consonant pacing.',
  },
  {
    id: 'bf_emma',
    label: 'Clear · British English (Emma)',
    shortLabel: 'British · Emma',
    accent: 'en-GB',
    gender: 'feminine',
    description: 'Crisp neutral British feminine voice.',
  },
  {
    id: 'af_heart',
    label: 'Expressive · American English (Heart)',
    shortLabel: 'American · Heart',
    accent: 'en-US',
    gender: 'feminine',
    description: 'Warm, expressive American feminine voice.',
  },
];

export const ALLOWED_VOICE_IDS = new Set(VOICE_PRESETS.map((v) => v.id));

export function isValidVoiceId(voiceId) {
  return typeof voiceId === 'string' && ALLOWED_VOICE_IDS.has(voiceId);
}

export function getVoicePreset(voiceId) {
  return VOICE_PRESETS.find((v) => v.id === voiceId) || VOICE_PRESETS[0];
}

export function clampSpeechRate(rate) {
  const num = Number(rate);
  if (!Number.isFinite(num)) return DEFAULT_SPEECH_RATE;
  return Math.min(MAX_SPEECH_RATE, Math.max(MIN_SPEECH_RATE, Number(num.toFixed(2))));
}

export const VOICE_SAMPLE_TEXT =
  'Greetings. The three-body system is initialized. Total energy and angular momentum are monitored continuously.';
