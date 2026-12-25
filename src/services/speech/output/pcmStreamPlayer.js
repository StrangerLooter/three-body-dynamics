/**
 * Clean-room Web Audio PCM16 mono streaming playback scheduler.
 * Plays back 16-bit little-endian PCM chunks (default 24 kHz for Gemini Live / TTS)
 * seamlessly back-to-back with click-free fade-in/fade-out and live RMS metering.
 * No external dependencies, zero disk/database storage.
 */

const DEFAULT_LEAD_SEC = 0.08;
const FADE_IN_SEC = 0.03;
const FADE_OUT_SEC = 0.04;
const MAX_TRACKED_DONE = 24;

export function decodeBase64Pcm16ToFloat32(base64) {
  if (!base64 || typeof base64 !== 'string') return new Float32Array(0);
  let binary;
  if (typeof atob === 'function') {
    binary = atob(base64);
  } else {
    binary = Buffer.from(base64, 'base64').toString('binary');
  }
  const sampleCount = binary.length >> 1;
  const out = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    let s = binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8);
    if (s > 32767) s -= 65536;
    out[i] = s / 32768;
  }
  return out;
}

export function createPcmStreamPlayer({ defaultSampleRate = 24000 } = {}) {
  let audioCtx = null;
  let gainNode = null;
  let analyser = null;
  let meterBuf = null;
  let currentReplyId = null;
  let scheduledEnd = 0;
  let activeSources = [];
  let smoothedLevel = 0;
  let disposed = false;
  const completedIds = new Set();

  function markCompleted(id) {
    if (!id) return;
    completedIds.add(id);
    if (completedIds.size > MAX_TRACKED_DONE) {
      const oldest = completedIds.values().next().value;
      completedIds.delete(oldest);
    }
  }

  function ensureContext() {
    if (disposed || typeof window === 'undefined') return null;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    if (!audioCtx) {
      try {
        audioCtx = new AudioCtor({ sampleRate: defaultSampleRate, latencyHint: 'interactive' });
      } catch {
        audioCtx = new AudioCtor({ latencyHint: 'interactive' });
      }
      gainNode = audioCtx.createGain();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      meterBuf = new Float32Array(analyser.fftSize);
      gainNode.connect(analyser);
      analyser.connect(audioCtx.destination);
    }
    if (audioCtx.state !== 'running') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function stop() {
    if (currentReplyId) markCompleted(currentReplyId);
    currentReplyId = null;
    scheduledEnd = 0;
    smoothedLevel = 0;
    if (!audioCtx || activeSources.length === 0) return;

    const now = audioCtx.currentTime;
    const toStop = activeSources;
    activeSources = [];
    try {
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(0, now + FADE_OUT_SEC);
    } catch {
      /* ignore teardown race */
    }
    for (const src of toStop) {
      try {
        src.stop(now + FADE_OUT_SEC + 0.01);
      } catch {
        /* already ended or unstarted */
      }
    }
  }

  function enqueue({ id = 'default', pcm, sampleRate = defaultSampleRate }) {
    if (disposed || !pcm) return false;
    const ctx = ensureContext();
    if (!ctx) return false;

    const samples = pcm instanceof Float32Array ? pcm : decodeBase64Pcm16ToFloat32(pcm);
    if (!samples.length) return false;

    if (id !== currentReplyId) {
      stop();
      currentReplyId = id;
    }

    const buffer = ctx.createBuffer(1, samples.length, sampleRate || defaultSampleRate);
    buffer.getChannelData(0).set(samples);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(gainNode);

    const now = ctx.currentTime;
    if (activeSources.length === 0) {
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(0, now);
      gainNode.gain.linearRampToValueAtTime(1, now + FADE_IN_SEC);
    }

    const startAt = Math.max(scheduledEnd, now + DEFAULT_LEAD_SEC);
    src.start(startAt);
    scheduledEnd = startAt + buffer.duration;
    activeSources.push(src);

    src.onended = () => {
      activeSources = activeSources.filter((s) => s !== src);
    };
    return true;
  }

  function finishReply(id) {
    markCompleted(id || currentReplyId);
  }

  function isPlaying() {
    return Boolean(
      audioCtx &&
      audioCtx.state === 'running' &&
      activeSources.length > 0 &&
      audioCtx.currentTime < scheduledEnd + 0.05
    );
  }

  function isFinished(id) {
    return !isPlaying() && (!id || completedIds.has(id));
  }

  function getLevel() {
    if (!isPlaying() || !analyser || !meterBuf) {
      smoothedLevel *= 0.7;
      if (smoothedLevel < 0.01) smoothedLevel = 0;
      return smoothedLevel;
    }
    analyser.getFloatTimeDomainData(meterBuf);
    let sumSq = 0;
    for (let i = 0; i < meterBuf.length; i++) {
      sumSq += meterBuf[i] * meterBuf[i];
    }
    const rms = Math.min(1, Math.sqrt(sumSq / meterBuf.length) * 4);
    const alpha = rms > smoothedLevel ? 0.5 : 0.16;
    smoothedLevel += (rms - smoothedLevel) * alpha;
    return smoothedLevel;
  }

  function warm() {
    try {
      ensureContext();
    } catch {
      /* ignore autoplay block until user gesture */
    }
  }

  function dispose() {
    disposed = true;
    stop();
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
      gainNode = null;
      analyser = null;
      meterBuf = null;
    }
    completedIds.clear();
  }

  return {
    enqueue,
    finishReply,
    stop,
    isPlaying,
    isFinished,
    getLevel,
    warm,
    dispose,
  };
}
