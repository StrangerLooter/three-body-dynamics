/**
 * Browser Web Speech API TTS fallback with accent-matched voice selection
 * aligned to the Kokoro preset metadata (en-GB / en-US).
 * Zero external APIs or network calls.
 */

import { clampSpeechRate, getVoicePreset } from '../config/speechVoices.js';

function selectMatchingVoice(voices, preset) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const langPrefix = preset.accent.toLowerCase(); // 'en-gb' or 'en-us'

  const exactLocale = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(langPrefix));
  const pool = exactLocale.length > 0 ? exactLocale : voices.filter((v) => String(v.lang || '').toLowerCase().startsWith('en'));
  if (pool.length === 0) return null;

  const preferredNames =
    preset.gender === 'masculine'
      ? ['george', 'daniel', 'oliver', 'arthur', 'ryan', 'guy', 'michael', 'david', 'mark', 'natural']
      : ['serena', 'kate', 'sonia', 'emma', 'samantha', 'zira', 'aria', 'natural'];

  for (const hint of preferredNames) {
    const match = pool.find((v) => String(v.name || '').toLowerCase().includes(hint));
    if (match) return match;
  }
  return pool[0];
}

export function createBrowserTtsFallback() {
  let paused = false;

  const isSupported = () =>
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  return {
    id: 'browser-tts',
    label: 'Browser Speech Synthesis (Device Built-in)',
    isSupported,

    async speakChunks(chunks, { voiceId, rate, isCurrent, onStart, onEnd, onError }) {
      if (!isSupported()) {
        onError?.(new Error('Speech synthesis is not supported in this browser.'));
        return;
      }
      window.speechSynthesis.cancel();
      paused = false;

      if (!Array.isArray(chunks) || chunks.length === 0) {
        onEnd?.();
        return;
      }

      const preset = getVoicePreset(voiceId);
      const clampedRate = clampSpeechRate(rate);
      const voices = window.speechSynthesis.getVoices?.() || [];
      const selectedVoice = selectMatchingVoice(voices, preset);

      onStart?.();

      for (let i = 0; i < chunks.length; i++) {
        if (isCurrent && !isCurrent()) return;
        const text = chunks[i];
        await new Promise((resolve) => {
          try {
            const utt = new window.SpeechSynthesisUtterance(text);
            utt.rate = clampedRate;
            utt.pitch = preset.gender === 'masculine' ? 0.96 : 1.0;
            utt.volume = 1.0;
            utt.lang = preset.accent;
            if (selectedVoice) utt.voice = selectedVoice;
            utt.onend = () => resolve();
            utt.onerror = () => resolve();
            window.speechSynthesis.speak(utt);
          } catch (_e) {
            resolve();
          }
        });
      }

      if (!isCurrent || isCurrent()) {
        onEnd?.();
      }
    },

    pause() {
      if (isSupported() && window.speechSynthesis.speaking && !paused) {
        window.speechSynthesis.pause();
        paused = true;
      }
    },

    resume() {
      if (isSupported() && paused) {
        window.speechSynthesis.resume();
        paused = false;
      }
    },

    stop() {
      paused = false;
      if (isSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch (_e) {
          /* ignore */
        }
      }
    },
  };
}
