/**
 * Clean-room 16 kHz mono Int16 PCM microphone capture using AudioWorkletNode.
 * Downsamples from the AudioContext native rate cleanly and emits ~60 ms frames
 * as base64 strings plus live RMS energy for optional local barge-in detection.
 * Always releases microphone tracks and closes AudioContext on stop().
 */

const WORKLET_PROCESSOR_CODE = `
class Pcm16CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._targetRate = 16000;
    this._buffer = [];
    this._frameSize = 1024; // ~64 ms @ 16 kHz
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const ch = input[0];
    const ratio = sampleRate / this._targetRate;
    for (let i = 0; i < ch.length; i += ratio) {
      const idx = Math.floor(i);
      if (idx < ch.length) this._buffer.push(ch[idx]);
    }
    while (this._buffer.length >= this._frameSize) {
      const chunk = this._buffer.splice(0, this._frameSize);
      const pcm16 = new Int16Array(chunk.length);
      let sumSq = 0;
      for (let i = 0; i < chunk.length; i++) {
        const s = Math.max(-1, Math.min(1, chunk[i]));
        sumSq += s * s;
        pcm16[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
      }
      const rms = Math.sqrt(sumSq / chunk.length);
      this.port.postMessage({ buffer: pcm16.buffer, rms }, [pcm16.buffer]);
    }
    return true;
  }
}
registerProcessor('tbd-pcm16-capture', Pcm16CaptureProcessor);
`;

export function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

export async function startMicPcmCapture({ onFrame, onError }) {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    onError?.(new Error('Microphone capture is not supported in this browser.'));
    return null;
  }

  let stream = null;
  let audioCtx = null;
  let sourceNode = null;
  let workletNode = null;
  let workletUrl = null;
  let stopped = false;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    try { workletNode?.disconnect(); } catch { /* ignore */ }
    try { sourceNode?.disconnect(); } catch { /* ignore */ }
    if (stream) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch { /* ignore */ }
      }
      stream = null;
    }
    if (workletUrl) {
      try { URL.revokeObjectURL(workletUrl); } catch { /* ignore */ }
      workletUrl = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtor({ latencyHint: 'interactive' });
    if (!audioCtx.audioWorklet) {
      throw new Error('AudioWorklet is unavailable in this browser.');
    }

    const blob = new Blob([WORKLET_PROCESSOR_CODE], { type: 'application/javascript' });
    workletUrl = URL.createObjectURL(blob);
    await audioCtx.audioWorklet.addModule(workletUrl);

    sourceNode = audioCtx.createMediaStreamSource(stream);
    workletNode = new AudioWorkletNode(audioCtx, 'tbd-pcm16-capture');
    workletNode.port.onmessage = (evt) => {
      if (stopped || !evt?.data?.buffer) return;
      onFrame?.({
        pcmBase64: arrayBufferToBase64(evt.data.buffer),
        rms: Number(evt.data.rms) || 0,
      });
    };

    sourceNode.connect(workletNode);
    // Keep graph alive without routing mic back to speakers
    if (audioCtx.state !== 'running') {
      await audioCtx.resume();
    }

    return { stop: cleanup };
  } catch (err) {
    cleanup();
    onError?.(err);
    return null;
  }
}
