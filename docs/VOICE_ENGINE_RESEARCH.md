# Voice Engine Research & License Audit (Master Prompt XVI)

**Research Date:** 2026-12-19  
**Base Commit Inspected:** `1f4e4c2d8d9e5a4bceedf0a319a4c27d62186531` (`main`)  
**Isolation Policy:** All upstream repositories were shallow-cloned into `%TEMP%\voice-research` outside the production repo, inspected read-only without executing unknown install scripts, and removed immediately after inspection.

---

## 1. Upstream Repositories Cloned & Audited

| Repository | Exact Commit SHA | Commit Date | License File Verified | Key Findings |
| :--- | :--- | :--- | :--- | :--- |
| [`hexgrad/kokoro`](https://github.com/hexgrad/kokoro) | `dfb907a02bba8152ca444717ca5d78747ccb4bec` | 2025-08-06 | **Apache-2.0** | `kokoro-js@1.2.1` package; verified voice IDs in `kokoro.js/src/voices.js` (`bm_george`, `bm_lewis`, `bm_daniel`, `bm_fable`, `am_michael`, `am_fenrir`, `bf_emma`, `af_heart`). |
| [`xenova/kokoro-web`](https://github.com/xenova/kokoro-web) | `721fa984482f19683032dfe015831f47d22f376a` | 2025-02-14 | **Apache-2.0** | Browser React/Vite worker architecture using `kokoro-js` and Transformers.js. |
| [`met4citizen/HeadTTS`](https://github.com/met4citizen/HeadTTS) | `22e44d43584000f5eb7af155d0f3b43a91d6f8d9` | 2026-12-18 | **MIT** (`Copyright (c) 2025 Mika Suominen`) | Worker-based Kokoro synthesis with WebGPU/WASM fallback and audio queueing. Viseme/lip-sync code intentionally excluded as out of scope. |
| [`tanpreetjolly/browser-whisper`](https://github.com/tanpreetjolly/browser-whisper) | `12eacdafa464f82c07fb658c2363b60ed72e60a8` | 2026-10-30 | **MIT** (`Copyright (c) 2026 Tanpreet Singh Jolly`) | Hybrid ONNX quantization (`encoder_model: 'fp32', decoder_model_merged: 'q4'`) for `onnx-community/whisper-tiny`, `whisper-base`, `whisper-small`, and `moonshine-tiny-ONNX` (`q4`) via `@huggingface/transformers`. |

---

## 2. Verified Model & Voice Matrix

### TTS (Primary: Kokoro-82M via `kokoro-js` + Fallback: Browser `speechSynthesis`)
- **Primary Model ID:** `onnx-community/Kokoro-82M-v1.0-ONNX` (`q8` / `fp32` WebGPU/WASM; ~80–300 MB depending on quantization, Apache-2.0).
- **Verified Voice IDs** (from `hexgrad/kokoro/kokoro.js/src/voices.js`):
  - `bm_george` — **British Masculine** (Initial preset: *JARVIS-inspired · British English*)
  - `bm_fable` — British Masculine (alternative warm narrative cadence)
  - `bm_lewis` — British Masculine (clear formal delivery)
  - `am_michael` — **American Masculine** (*Natural · American English* alternative)
  - `am_fenrir` — American Masculine (deeper resonant option)
  - `bf_emma` — British Feminine (clear neutral British)
  - `af_heart` — American Feminine (expressive natural American)
- **Honest Note:** Kokoro voice IDs are speaker/style embeddings (not actor impersonations or prompt-based cloning). Speaking rate is controlled natively in `0.85×–1.15×` without extreme pitch shifting.

### STT (Primary: Local ONNX Whisper/Moonshine Interface + Explicit Browser Fallback)
| Model ID | Quantization | Est. Download | Role |
| :--- | :--- | :--- | :--- |
| `onnx-community/whisper-tiny` | `encoder: fp32, decoder: q4` | ~75–80 MB | Fast default local STT candidate |
| `onnx-community/whisper-base` | `encoder: fp32, decoder: q4` | ~145–150 MB | Higher accuracy option for technical/accented English |
| `onnx-community/moonshine-tiny-ONNX` | `q4` | ~30–100+ MB | Ultra-compact edge alternative |
- **Browser Fallback:** `SpeechRecognition` / `webkitSpeechRecognition` — **explicitly labelled as potentially cloud-backed** in UI and settings. Never silently presented as local inference.

---

## 3. Architecture & Dependency Decision
- **Zero-bloat main bundle:** No heavy ML packages (`kokoro-js`, `@huggingface/transformers`) are bundled into `/` or initial `/app` chunks. The provider-neutral `src/services/speech/` layer runs inference in dedicated Web Workers when optional local engines are enabled, and degrades cleanly to the upgraded British/American `speechSynthesis` fallback and explicitly labelled browser-native STT fallback when unavailable.
- **No paid TTS/STT API** is included as default or fallback.
- **Zero copied upstream source code:** All modules in `src/services/speech/` and `src/components/chat/` are original implementations inspired by the architectural patterns audited above.
- **Security & Headers:** `vercel.json` updates `Permissions-Policy` narrowly from `microphone=()` to `microphone=(self)` (keeping `camera=()` and `geolocation=()` blocked) and preserves strict `script-src 'self'`.
