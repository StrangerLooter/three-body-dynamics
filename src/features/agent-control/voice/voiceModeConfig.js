/**
 * Voice Mode Configuration for Project JARVIS.
 * Default is always 'classic' (zero API key required, instant local deterministic parser).
 * 'live' enables opt-in Gemini Live WebSocket full-duplex speech-to-speech when configured.
 */

export const VOICE_MODES = Object.freeze(['classic', 'live']);
export const DEFAULT_VOICE_MODE = 'classic';
export const DEFAULT_LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-09-2025';
export const DEFAULT_LIVE_VOICE = 'Charon';

export const LIVE_INPUT_SAMPLE_RATE = 16000;
export const LIVE_OUTPUT_SAMPLE_RATE = 24000;

export const LIVE_VOICE_OPTIONS = Object.freeze([
  { id: 'Charon', style: 'Informative' },
  { id: 'Orus', style: 'Firm' },
  { id: 'Iapetus', style: 'Clear' },
  { id: 'Aoede', style: 'Breezy' },
  { id: 'Kore', style: 'Firm' },
  { id: 'Puck', style: 'Upbeat' },
]);

export function normalizeVoiceMode(value) {
  return value === 'live' ? 'live' : DEFAULT_VOICE_MODE;
}

export function isValidLiveVoice(voiceId) {
  return LIVE_VOICE_OPTIONS.some((v) => v.id === voiceId);
}
