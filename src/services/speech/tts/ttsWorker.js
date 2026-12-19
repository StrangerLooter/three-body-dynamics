/**
 * Dedicated Web Worker for local-first Kokoro-82M neural TTS synthesis.
 * Keeps model download, tokenization, and ONNX inference completely off the main thread.
 */
import { KokoroTTS } from 'kokoro-js';

let ttsInstance = null;
let loadedModelId = null;
let loadedDevice = null;
let loadPromise = null;
let loadingModelId = null;
const cancelledIds = new Set();

function markCancelled(id) {
  cancelledIds.add(id);
  if (cancelledIds.size > 200) {
    const oldest = cancelledIds.values().next().value;
    cancelledIds.delete(oldest);
  }
}

async function detectDevice(timeoutMs = 1500) {
  try {
    if (typeof navigator !== 'undefined' && navigator.gpu) {
      const adapterPromise = navigator.gpu.requestAdapter();
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('WebGPU adapter timeout')), timeoutMs)
      );
      const adapter = await Promise.race([adapterPromise, timeoutPromise]);
      if (adapter) return 'webgpu';
    }
  } catch (_e) {
    // WebGPU unavailable, timed out, or blocked; fall back to WASM
  }
  return 'wasm';
}

async function ensureLoaded(modelId, requestId) {
  if (ttsInstance && loadedModelId === modelId) {
    return { tts: ttsInstance, device: loadedDevice };
  }
  if (loadPromise && loadingModelId === modelId) {
    return loadPromise;
  }

  loadingModelId = modelId;
  loadPromise = (async () => {
    try {
      const preferredDevice = await detectDevice();
      const attempts =
        preferredDevice === 'webgpu'
          ? [
              { device: 'webgpu', dtype: 'fp32' },
              { device: 'wasm', dtype: 'q8' },
            ]
          : [{ device: 'wasm', dtype: 'q8' }];

      let lastErr = null;
      for (const cfg of attempts) {
        try {
          self.postMessage({
            type: 'status',
            requestId,
            status: 'loading',
            device: cfg.device,
            dtype: cfg.dtype,
            progress: 0,
          });

          const tts = await KokoroTTS.from_pretrained(modelId, {
            device: cfg.device,
            dtype: cfg.dtype,
            progress_callback: (info) => {
              if (info && typeof info.progress === 'number') {
                self.postMessage({
                  type: 'progress',
                  requestId,
                  file: info.file || '',
                  progress: Math.round(info.progress),
                  status: info.status || 'downloading',
                });
              }
            },
          });

          ttsInstance = tts;
          loadedModelId = modelId;
          loadedDevice = cfg.device;
          self.postMessage({
            type: 'ready',
            requestId,
            device: cfg.device,
            dtype: cfg.dtype,
          });
          return { tts: ttsInstance, device: loadedDevice };
        } catch (err) {
          lastErr = err;
        }
      }

      throw lastErr || new Error('Failed to load Kokoro-82M neural voice model.');
    } finally {
      loadPromise = null;
      loadingModelId = null;
    }
  })();

  return loadPromise;
}

self.onmessage = async (event) => {
  const msg = event.data || {};
  const { type, requestId, modelId, text, voice, speed } = msg;

  try {
    if (type === 'warmup') {
      await ensureLoaded(modelId, requestId);
      return;
    }

    if (type === 'cancel') {
      if (Array.isArray(msg.requestIds)) {
        for (const id of msg.requestIds) markCancelled(id);
      }
      return;
    }

    if (type === 'synthesize') {
      if (cancelledIds.has(requestId)) {
        cancelledIds.delete(requestId);
        return;
      }
      const { tts, device } = await ensureLoaded(modelId, requestId);
      if (cancelledIds.has(requestId)) {
        cancelledIds.delete(requestId);
        return;
      }
      const audioObj = await tts.generate(text, {
        voice: voice || 'bm_george',
        speed: typeof speed === 'number' ? speed : 0.98,
      });
      if (cancelledIds.has(requestId)) {
        cancelledIds.delete(requestId);
        return;
      }

      const pcm = audioObj.audio instanceof Float32Array
        ? audioObj.audio
        : new Float32Array(audioObj.audio);
      const samplingRate = audioObj.sampling_rate || 24000;

      // Transfer underlying ArrayBuffer with zero-copy
      const transferBuf = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength);
      self.postMessage(
        {
          type: 'audio',
          requestId,
          device,
          samplingRate,
          pcm: transferBuf,
        },
        [transferBuf]
      );
      return;
    }

    if (type === 'dispose') {
      ttsInstance = null;
      loadedModelId = null;
      loadedDevice = null;
      self.postMessage({ type: 'disposed', requestId });
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      requestId,
      message: err?.message || String(err),
    });
  }
};
