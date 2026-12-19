# Project JARVIS Upstream Speech & ASR Research (Master Prompt XXI)

**Date:** 2026-12-20  
**Method:** Architectural evaluation per Master Prompt XXI §7 & §22. No external repositories were cloned or large model weights downloaded into the production bundle during this pass.

| Candidate | Benefits | Risks / Limitations | Integration Decision |
|---|---|---|---|
| **Browser `SpeechRecognition`** (`webSpeechFallback.js`) | Zero download, fast startup, built-in `en-IN` / `hi-IN` support | May route audio through browser/OS cloud services; limited N-best/control | **Active fallback (explicitly labeled `browser-uncertain`)** |
| **`tanpreetjolly/browser-whisper`** (Whisper Tiny/Base WebGPU/WASM) | Local, multilingual, worker-based, OPFS caching | 120–206+ MB download; Hinglish accuracy needs empirical WER test | **Primary local-first candidate (consent-gated download — future pass)** |
| **`bhartimadhav10/hinglish-asr`** | Whisper-base fine-tuned for Hindi-English code-switching | ~290 MB; separate model-weight license; no word timestamps | **Optional benchmark experiment (verify weight license first)** |
| **`AI4Bharat/IndicConformerASR`** | Strong 22-language Indian ASR | 600M NeMo/PyTorch stack; too heavy for mobile browser | **Desktop/offline benchmark only** |
| **`Dhruvy0804/BharatSTT`** | Silero VAD + language routing + dual-model fusion | Python/CUDA/NeMo; high reported CPU latency (~33s / 14.6s clip) | **Architecture inspiration only** |
| **`ricky0123/vad` / `snakers4/silero-vad`** | Lightweight speech/silence detection | Requires ONNX runtime & tuning; no intent understanding | **Planned Phase 6 VAD enhancement** |

*Important:* Local Whisper / Moonshine / IndicConformer weights are **not** bundled or claimed active in this commit (`1a7caff` + XXI). The provider registry explicitly reports `browser-whisper-local` as `available: false` until the user opts in and the adapter/weights are verified.
