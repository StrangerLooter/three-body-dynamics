/**
 * Main-thread controller for Kokoro-82M neural TTS running inside ttsWorker.js.
 * Plays returned 24kHz PCM via Web Audio API with look-ahead sentence synthesis,
 * instant Pause/Resume/Stop, progress reporting, and clean disposal.
 */

import { DEFAULT_TTS_MODEL_ID } from '../config/speechModels.js';
import { clampSpeechRate, getVoicePreset } from '../config/speechVoices.js';

export function createKokoroTtsEngine() {
  let worker = null;
  let audioCtx = null;
  let currentSource = null;
  let reqCounter = 0;
  let activeDevice = null;
  let modelReady = false;
  const pending = new Map();

  const isSupported = () =>
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    (typeof AudioContext !== 'undefined' || typeof webkitAudioContext !== 'undefined');

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('./ttsWorker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (event) => {
      const msg = event.data || {};
      const entry = pending.get(msg.requestId);

      if (msg.type === 'progress' || msg.type === 'status') {
        const pct = typeof msg.progress === 'number' ? msg.progress : 0;
        if (entry?.onProgress) {
          entry.onProgress(pct, msg.file || '', msg.device || activeDevice);
        }
        return;
      }

      if (msg.type === 'ready') {
        modelReady = true;
        activeDevice = msg.device || activeDevice;
        if (entry?.isWarmup) {
          pending.delete(msg.requestId);
          entry.resolve({ device: activeDevice });
        }
        return;
      }

      if (msg.type === 'audio') {
        modelReady = true;
        activeDevice = msg.device || activeDevice;
        if (entry) {
          pending.delete(msg.requestId);
          entry.resolve({
            pcm: new Float32Array(msg.pcm),
            samplingRate: msg.samplingRate || 24000,
            device: activeDevice,
          });
        }
        return;
      }

      if (msg.type === 'error') {
        if (entry) {
          pending.delete(msg.requestId);
          entry.reject(new Error(msg.message || 'Neural TTS worker error'));
        }
        return;
      }

      if (msg.type === 'disposed') {
        if (entry) {
          pending.delete(msg.requestId);
          entry.resolve(true);
        }
      }
    };
    worker.onerror = (err) => {
      const error = new Error(err?.message || 'Neural TTS worker failed to start');
      for (const [, entry] of pending) {
        entry.reject(error);
      }
      pending.clear();
      worker?.terminate();
      worker = null;
      modelReady = false;
    };
    return worker;
  }

  function ensureAudioCtx() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function synthesizeChunk(text, { voiceId, rate, modelId, onProgress }) {
    const w = ensureWorker();
    const requestId = ++reqCounter;
    const preset = getVoicePreset(voiceId);
    const clampedRate = clampSpeechRate(rate);

    return new Promise((resolve, reject) => {
      pending.set(requestId, { resolve, reject, onProgress, isWarmup: false });
      w.postMessage({
        type: 'synthesize',
        requestId,
        modelId: modelId || DEFAULT_TTS_MODEL_ID,
        text,
        voice: preset.id,
        speed: clampedRate,
      });
    });
  }

  function playBuffer(pcm, samplingRate, isCurrent) {
    return new Promise((resolve) => {
      if (isCurrent && !isCurrent()) {
        resolve();
        return;
      }
      const ctx = ensureAudioCtx();
      const buffer = ctx.createBuffer(1, pcm.length, samplingRate);
      buffer.copyToChannel(pcm, 0);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      currentSource = source;

      source.onended = () => {
        if (currentSource === source) currentSource = null;
        resolve();
      };
      source.start(0);
    });
  }

  return {
    id: 'kokoro-neural',
    label: 'Kokoro-82M Neural (Local Worker)',
    isSupported,
    get isReady() {
      return modelReady;
    },
    get device() {
      return activeDevice;
    },

    async speakChunks(
      chunks,
      { voiceId, rate, modelId, isCurrent, onProgress, onStart, onEnd, onError }
    ) {
      if (!isSupported()) {
        onError?.(new Error('Web Worker or Web Audio API is unavailable.'));
        return;
      }
      if (!Array.isArray(chunks) || chunks.length === 0) {
        onEnd?.();
        return;
      }

      try {
        // Synthesize first chunk first (triggers one-time model download/cache if needed)
        let nextPromise = synthesizeChunk(chunks[0], { voiceId, rate, modelId, onProgress });
        let started = false;

        for (let i = 0; i < chunks.length; i++) {
          if (isCurrent && !isCurrent()) return;
          const result = await nextPromise;
          if (isCurrent && !isCurrent()) return;

          // Kick off look-ahead synthesis for chunk i+1 while chunk i plays
          if (i + 1 < chunks.length) {
            nextPromise = synthesizeChunk(chunks[i + 1], { voiceId, rate, modelId });
          }

          if (!started) {
            started = true;
            onStart?.(result.device);
          }

          await playBuffer(result.pcm, result.samplingRate, isCurrent);
        }

        if (!isCurrent || isCurrent()) {
          onEnd?.();
        }
      } catch (err) {
        if (err?.message === 'Cancelled') return;
        if (!isCurrent || isCurrent()) {
          onError?.(err);
        }
      }
    },

    pause() {
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
    },

    resume() {
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    },

    stop() {
      if (currentSource) {
        try {
          currentSource.onended = null;
          currentSource.stop();
          currentSource.disconnect();
        } catch (_e) {
          /* ignore */
        }
        currentSource = null;
      }
      if (worker && pending.size > 0) {
        const cancelledIds = Array.from(pending.keys());
        for (const id of cancelledIds) {
          const entry = pending.get(id);
          pending.delete(id);
          if (!entry?.isWarmup) {
            entry?.reject?.(new Error('Cancelled'));
          }
        }
        try {
          worker.postMessage({ type: 'cancel', requestIds: cancelledIds });
        } catch (_e) { /* ignore */ }
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
    },

    dispose() {
      this.stop();
      for (const [, entry] of pending) {
        entry.reject(new Error('Disposed'));
      }
      pending.clear();
      if (worker) {
        worker.terminate();
        worker = null;
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
        audioCtx = null;
      }
      modelReady = false;
      activeDevice = null;
    },
  };
}
