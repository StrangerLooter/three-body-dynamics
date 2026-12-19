/**
 * Provider-neutral SpeechManager orchestrating lazy Kokoro-82M neural TTS (Web Worker)
 * with browser speechSynthesis fallback, voice typing (STT), non-sensitive settings
 * persistence, and privacy controls. Never downloads weights on initial page load.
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
import { createKokoroTtsEngine } from './tts/kokoroTtsEngine.js';
import { createBrowserTtsFallback } from './tts/browserTtsFallback.js';
import { createWebSpeechFallback } from './stt/webSpeechFallback.js';

const STORAGE_KEY = 'tbd_voice_settings_v1';

const DEFAULT_SETTINGS = {
  voiceId: DEFAULT_VOICE_ID,
  rate: DEFAULT_SPEECH_RATE,
  autoRead: false, // Always OFF by default
  ttsEngine: 'kokoro', // 'kokoro' (neural local worker) | 'browser'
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
      ttsEngine: parsed?.ttsEngine === 'browser' ? 'browser' : 'kokoro',
      ttsModelId: DEFAULT_TTS_MODEL_ID,
      sttModelId: ALLOWED_STT_MODEL_IDS.has(parsed?.sttModelId)
        ? parsed.sttModelId
        : DEFAULT_STT_MODEL_ID,
      sttLang:
        parsed?.sttLang === 'en-US' || parsed?.sttLang === 'en-GB' || parsed?.sttLang === 'hi-IN'
          ? parsed.sttLang
          : 'en-IN',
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
  const hasWorker = typeof Worker !== 'undefined';
  const hasWebGpu = typeof navigator !== 'undefined' && Boolean(navigator.gpu);
  return {
    ttsSupported: hasWorker || hasBrowserTts,
    neuralTtsSupported: hasWorker,
    sttSupported: hasBrowserStt,
    webGpuAvailable: hasWebGpu,
    activeTtsBackend: hasWorker ? 'kokoro-neural' : 'browser-tts',
    activeSttBackend: hasBrowserStt ? 'browser-stt' : 'none',
    sttMayUseCloud: true,
  };
}

const sessionCtrl = createSpeechSessionController();
const kokoroEngine = createKokoroTtsEngine();
const ttsFallback = createBrowserTtsFallback();
const sttFallback = createWebSpeechFallback();

let settings = loadSettings();
let speakingMessageId = null;
let ttsState = 'idle'; // 'idle' | 'loading' | 'speaking' | 'paused'
let ttsProgress = 0;
let ttsStatusText = '';
let activeEngineUsed = 'kokoro'; // 'kokoro' | 'browser'
let activeBackendDevice = null;
const listeners = new Set();

function emit() {
  const snapshot = {
    settings: { ...settings },
    ttsState,
    ttsProgress,
    ttsStatusText,
    activeEngineUsed,
    activeBackendDevice,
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
      ttsProgress,
      ttsStatusText,
      activeEngineUsed,
      activeBackendDevice,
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
    if (patch.ttsEngine === 'kokoro' || patch.ttsEngine === 'browser') {
      next.ttsEngine = patch.ttsEngine;
    }
    if (patch.sttModelId !== undefined && ALLOWED_STT_MODEL_IDS.has(patch.sttModelId)) {
      next.sttModelId = patch.sttModelId;
    }
    if (
      patch.sttLang === 'en-IN' ||
      patch.sttLang === 'en-GB' ||
      patch.sttLang === 'en-US' ||
      patch.sttLang === 'hi-IN'
    ) {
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
      ttsProgress,
      ttsStatusText,
      activeEngineUsed,
      activeBackendDevice,
      speakingMessageId,
      capabilities: getSpeechCapabilities(),
    };
  },

  speak(rawText, { messageId = null, readCode = false, voiceId = null, rate = null } = {}) {
    const sanitized = sanitizeTextForSpeech(rawText, { readCode });
    const chunks = chunkTextForSpeech(sanitized);
    if (chunks.length === 0) return;

    // Stop any previous playback first
    kokoroEngine.stop();
    ttsFallback.stop();

    const sessionId = sessionCtrl.nextSession();
    const targetVoice = isValidVoiceId(voiceId) ? voiceId : settings.voiceId;
    const targetRate = rate != null ? clampSpeechRate(rate) : settings.rate;
    const useKokoro = settings.ttsEngine !== 'browser' && kokoroEngine.isSupported();

    speakingMessageId = messageId;
    ttsProgress = 0;

    if (!useKokoro) {
      activeEngineUsed = 'browser';
      ttsState = 'speaking';
      ttsStatusText = 'Speaking via browser voice';
      emit();
      ttsFallback.speakChunks(chunks, {
        voiceId: targetVoice,
        rate: targetRate,
        isCurrent: () => sessionCtrl.isCurrent(sessionId),
        onStart: () => {
          if (!sessionCtrl.isCurrent(sessionId)) return;
          ttsState = 'speaking';
          emit();
        },
        onEnd: () => {
          if (!sessionCtrl.isCurrent(sessionId)) return;
          ttsState = 'idle';
          ttsStatusText = '';
          speakingMessageId = null;
          emit();
        },
        onError: () => {
          if (!sessionCtrl.isCurrent(sessionId)) return;
          ttsState = 'idle';
          ttsStatusText = '';
          speakingMessageId = null;
          emit();
        },
      });
      return;
    }

    activeEngineUsed = 'kokoro';
    ttsState = 'loading';
    ttsStatusText = kokoroEngine.isReady ? 'Synthesizing neural voice…' : 'Loading Kokoro neural voice…';
    emit();

    kokoroEngine.speakChunks(chunks, {
      voiceId: targetVoice,
      rate: targetRate,
      modelId: settings.ttsModelId,
      isCurrent: () => sessionCtrl.isCurrent(sessionId),
      onProgress: (pct, _file, device) => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        activeBackendDevice = device || activeBackendDevice;
        ttsProgress = pct;
        ttsState = 'loading';
        ttsStatusText =
          pct > 0 && pct < 100
            ? `Downloading JARVIS neural voice… ${pct}%`
            : 'Synthesizing neural voice…';
        emit();
      },
      onStart: (device) => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        activeBackendDevice = device || activeBackendDevice;
        ttsProgress = 100;
        ttsState = 'speaking';
        ttsStatusText = `Kokoro-82M (${activeBackendDevice || 'wasm'})`;
        emit();
      },
      onEnd: () => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        ttsState = 'idle';
        ttsProgress = 0;
        ttsStatusText = '';
        speakingMessageId = null;
        emit();
      },
      onError: () => {
        if (!sessionCtrl.isCurrent(sessionId)) return;
        // Graceful fallback to browser TTS if neural worker fails
        activeEngineUsed = 'browser';
        ttsState = 'speaking';
        ttsProgress = 0;
        ttsStatusText = 'Neural voice unavailable — using browser fallback';
        emit();
        ttsFallback.speakChunks(chunks, {
          voiceId: targetVoice,
          rate: targetRate,
          isCurrent: () => sessionCtrl.isCurrent(sessionId),
          onEnd: () => {
            if (!sessionCtrl.isCurrent(sessionId)) return;
            ttsState = 'idle';
            ttsStatusText = '';
            speakingMessageId = null;
            emit();
          },
          onError: () => {
            if (!sessionCtrl.isCurrent(sessionId)) return;
            ttsState = 'idle';
            ttsStatusText = '';
            speakingMessageId = null;
            emit();
          },
        });
      },
    });
  },

  previewVoice(voiceId) {
    this.speak(VOICE_SAMPLE_TEXT, { messageId: '__preview__', voiceId });
  },

  pause() {
    if (ttsState === 'speaking') {
      if (activeEngineUsed === 'kokoro') kokoroEngine.pause();
      else ttsFallback.pause();
      ttsState = 'paused';
      emit();
    }
  },

  resume() {
    if (ttsState === 'paused') {
      if (activeEngineUsed === 'kokoro') kokoroEngine.resume();
      else ttsFallback.resume();
      ttsState = 'speaking';
      emit();
    }
  },

  stop() {
    sessionCtrl.invalidate();
    kokoroEngine.stop();
    ttsFallback.stop();
    ttsState = 'idle';
    ttsProgress = 0;
    ttsStatusText = '';
    speakingMessageId = null;
    emit();
  },

  startVoiceInput({ preservePlayback = false, ...callbacks } = {}) {
    if (!preservePlayback) {
      this.stop(); // Never play TTS while dictating mic unless caller enables full-duplex barge-in
    }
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
      kokoroEngine.dispose();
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
