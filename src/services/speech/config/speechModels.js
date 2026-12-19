/**
 * Allowlisted local-first TTS and STT model metadata.
 * No arbitrary external model URLs are permitted at runtime.
 */

export const TTS_MODELS = [
  {
    id: 'onnx-community/Kokoro-82M-v1.0-ONNX',
    label: 'Kokoro-82M Neural (Local Worker)',
    license: 'Apache-2.0',
    defaultDtype: 'q8',
    approxSizeMb: 86,
    devices: ['webgpu', 'wasm'],
  },
];

export const STT_MODELS = [
  {
    id: 'onnx-community/whisper-tiny',
    label: 'Whisper Tiny (Fast · ~80 MB)',
    license: 'MIT',
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
    approxSizeMb: 80,
    language: 'en',
  },
  {
    id: 'onnx-community/whisper-base',
    label: 'Whisper Base (Accurate · ~150 MB)',
    license: 'MIT',
    dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' },
    approxSizeMb: 150,
    language: 'en',
  },
  {
    id: 'onnx-community/moonshine-tiny-ONNX',
    label: 'Moonshine Tiny (Compact Edge)',
    license: 'MIT',
    dtype: 'q4',
    approxSizeMb: 60,
    language: 'en',
  },
];

export const DEFAULT_TTS_MODEL_ID = TTS_MODELS[0].id;
export const DEFAULT_STT_MODEL_ID = STT_MODELS[0].id;

export const ALLOWED_TTS_MODEL_IDS = new Set(TTS_MODELS.map((m) => m.id));
export const ALLOWED_STT_MODEL_IDS = new Set(STT_MODELS.map((m) => m.id));

export function getSttModel(modelId) {
  return STT_MODELS.find((m) => m.id === modelId) || STT_MODELS[0];
}
