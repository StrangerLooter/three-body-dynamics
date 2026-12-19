export { speechManager, getSpeechCapabilities } from './speechManager.js';
export {
  VOICE_PRESETS,
  ALLOWED_VOICE_IDS,
  DEFAULT_VOICE_ID,
  DEFAULT_SPEECH_RATE,
  MIN_SPEECH_RATE,
  MAX_SPEECH_RATE,
  isValidVoiceId,
  getVoicePreset,
  clampSpeechRate,
  VOICE_SAMPLE_TEXT,
} from './config/speechVoices.js';
export {
  TTS_MODELS,
  STT_MODELS,
  DEFAULT_TTS_MODEL_ID,
  DEFAULT_STT_MODEL_ID,
} from './config/speechModels.js';
export { sanitizeTextForSpeech, chunkTextForSpeech } from './audio/textSanitizer.js';
export { mapMicError } from './stt/webSpeechFallback.js';
