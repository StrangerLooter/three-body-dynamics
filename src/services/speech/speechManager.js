/**
 * Provider-neutral SpeechManager orchestrating lazy TTS playback,
 * voice typing (STT), non-sensitive settings persistence, and privacy controls.
 * Never downloads weights or requests mic permission on initial page load.
 */

import {
  DEFAULT_SPEECH_RATE,
  DEFAULT_VOICE_ID,
  VOICE_SAMPLE_TEXT,
  clampSpeechRate,
  isValidVoiceId,
} from './config/speechVoices.js';
import {
  ALLOWED_STT_MODEL_IDS,
  DEFAULT_STT_MODEL_ID,
  DEFAULT_TTS_MODEL_ID,
} from './config/speechModels.js';
import { sanitizeTextForSpeech, chunkTextForSpeech } from './audio/textSanitizer.js';
import { createSpeechSessionController } from './audio/audioQueue.js';
import { createBrowserTtsFallback } from './tts/browserTtsFallback.js';
import { createWebSpeechFallback } from './stt/webSpeechFallback.js';

const STORAGE_KEY = 'tbd_voice_settings_v1';

const DEFAULT_SETTINGS = {
  voiceId: DEFAULT_VOICE_ID,
  rate: DEFAULT_SPEECH_RATE,
  autoRead: false, // Always OFF by default
  ttsModelId: DEFAULT_TTS_MODEL_ID,
  sttModelId: DEFAULT_STT_MODEL_ID,
  sttLang: 'en-IN',
};

function loadSettings() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      voiceId: isValidVoiceId(parsed?.voiceId) ? parsed.voiceId : DEFAULT_VOICE_ID,
      rate: clampSpeechRate(parsed?.rate),
      autoRead: Boolean(parsed?.autoRead),
      ttsModelId: DEFAULT_TTS_MODEL_ID,
      sttModelId: ALLOWED_STT_MODEL_IDS.has(parsed?.sttModelId)
        ? parsed.sttModelId
        : DEFAULT_STT_MODEL_ID,
      sttLang: parsed?.sttLang === 'en-US' || parsed?.sttLang === 'en-GB' ? parsed.sttLang : 'en-IN',
    };
  } catch (_e) {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  } catch (_e) {
    /* ignore storage quota failures */
  }
}

export function getSpeechCapabilities() {
  const hasBrowserTts =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  const hasBrowserStt =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const hasWebGpu = typeof navigator !== 'undefined' && Boolean(navigator.gpu);
  return {
    ttsSupported: hasBrowserTts,
    sttSupported: hasBrowserStt,
    webGpuAvailable: hasWebGpu,
    activeTtsBackend: 'browser-tts',
    activeSttBackend: hasBrowserStt ? 'browser-stt' : 'none',
    sttMayUseCloud: true,
  };
}

const sessionCtrl = createSpeechSessionController();
const ttsFallback = createBrowserTtsFallback();
const sttFallback = createWebSpeechFallback();

let settings = loadSettings();
let speakingMessageId = null;
let ttsState = 'idle'; // 'idle' | 'speaking' | 'paused'
const listeners = new Set();

function emit() {
  const snapshot = {
    settings: { ...settings },
    ttsState,
    speakingMessageId,
    capabilities: getSpeechCapabilities(),
  };
  for (const fn of listeners) {
    try { fn(snapshot); } catch (_e) { /* ignore listener errors */ }
  }
}

export const speechManager = {
  subscribe(listener) {
    listeners.add(listener);
    listener({
      settings: { ...settings },
      ttsState,
      speakingMessageId,
      capabilities: getSpeechCapabilities(),
    });
    return () => listeners.delete(listener);
  },

  getSettings() {
    return { ...settings };
  },

  updateSettings(patch = {}) {
    const next = { ...settings };
    if (patch.voiceId !== undefined && isValidVoiceId(patch.voiceId)) {
      next.voiceId = patch.voiceId;
    }
    if (patch.rate !== undefined) {
      next.rate = clampSpeechRate(patch.rate);
    }
    if (typeof patch.autoRead === 'boolean') {
      next.autoRead = patch.autoRead;
    }
    if (patch.sttModelId !== undefined && ALLOWED_STT_MODEL_IDS.has(patch.sttModelId)) {
      next.sttModelId = patch.sttModelId;
    }
    if (patch.sttLang === 'en-IN' || patch.sttLang === 'en-GB' || patch.sttLang === 'en-US') {
      next.sttLang = patch.sttLang;
    }
    settings = next;
    saveSettings(settings);
    emit();
    return { ...settings };
  },

  resetSettings() {
    settings = { ...DEFAULT_SETTINGS };
    saveSettings(settings);
    emit();
    return { ...settings };
  },

  getState() {
    return {
      ttsState,
      speakingMessageId,
      capabilities: getSpeechCapabilities(),
    };
  },

  speak(rawText, { messageId = null, readCode = false, voiceId = null, rate = null } = {}) {
    const sanitized = sanitizeTextForSpeech(rawText, { readCode });
    const chunks = chunkTextForSpeech(sanitized);
    if (chunks.length === 0) return;

    const sessionId = sessionCtrl.nextSession();
    speakingMessageId = messageId;
    ttsState = 'speaking';
    emit();

    ttsFallback.speakChunks(chunks, {
      voiceId: isValidVoiceId(voiceId) ? voiceId : settings.voiceId,
      rate: rate != null ? clampSpeechRate(rate) : settings.rate,
      isCurrent: () => sessionCtrl.isCurrent(sessionId),
      onStart: () => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        ttsState = 'speaking';
        emit();
      },
      onEnd: () => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        ttsState = 'idle';
        speakingMessageId = null;
        emit();
      },
      onError: () => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        ttsState = 'idle';
        speakingMessageId = null;
        emit();
      },
    });
  },

  previewVoice(voiceId) {
    this.speak(VOICE_SAMPLE_TEXT, { messageId: '__preview__', voiceId });
  },

  pause() {
    if (ttsState === 'speaking') {
      ttsFallback.pause();
      ttsState = 'paused';
      emit();
    }
  },

  resume() {
    if (ttsState === 'paused') {
      ttsFallback.resume();
      ttsState = 'speaking';
      emit();
    }
  },

  stop() {
    sessionCtrl.invalidate();
    ttsFallback.stop();
    ttsState = 'idle';
    speakingMessageId = null;
    emit();
  },

  startVoiceInput(callbacks = {}) {
    this.stop(); // Never play TTS while recording mic
    return sttFallback.start({
      lang: settings.sttLang || 'en-IN',
      ...callbacks,
    });
  },

  stopVoiceInput() {
    sttFallback.stop();
  },

  cancelVoiceInput() {
    sttFallback.cancel();
  },

  async clearCachedModels() {
    try {
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        const speechCaches = keys.filter((k) => /kokoro|whisper|transformers|onnx/i.test(k));
        await Promise.all(speechCaches.map((k) => caches.delete(k)));
      }
      return { ok: true };
    } catch (_e) {
      return { ok: false };
    }
  },
};
