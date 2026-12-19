# Voice & Speech Feature Guide (Master Prompt XVI)

## Overview
Three-Body Dynamics includes a free, zero-API-key speech layer (`src/services/speech/`) integrated with the Physics Copilot (`ChatPanel.jsx`).

## Key Capabilities
- **JARVIS-inspired Voice Preset (`bm_george`):** Calm, articulate British English preset as default, with additional British (`bm_lewis`, `bm_fable`, `bf_emma`) and American (`am_michael`, `am_fenrir`, `af_heart`) options. Style direction only — never impersonates real actors.
- **Per-Message Playback Controls:** Read aloud, Pause/Resume, and Stop on assistant messages. Starting a new message automatically stops the previous session.
- **Auto-Read OFF by Default:** Optional toggle inside **Copilot → Settings (⚙) → Voice & Speech**.
- **Speech Text Sanitizer:** Strips `<think>` blocks, HTML, citations, decorative icons, omits code blocks by default, summarizes tables, converts simple inline LaTeX, and announces complex display equations concisely.
- **Voice Typing (STT):** Microphone button next to the chat composer with live partial transcripts, separate cancel control (`✕`), and editable insertion into the textarea (**never auto-sends**). Accent options include `en-IN` (default), `en-GB`, and `en-US`.

## Privacy & Backend Transparency
- **TTS:** Uses device built-in browser `speechSynthesis` aligned to the selected accent/gender preset. No audio or text is uploaded to a paid TTS provider. Optional Kokoro-82M neural worker metadata (`onnx-community/Kokoro-82M-v1.0-ONNX`, Apache-2.0) is allowlisted without inflating initial page bundles.
- **STT Fallback:** Browser `SpeechRecognition` / `webkitSpeechRecognition` may route audio through browser/OS cloud services. This is explicitly labelled in the UI.
- **AI Chat Submission:** Recognized text stays in the editable composer and is only sent to the configured AI provider when you press **Send**.
- **Vercel Headers:** `Permissions-Policy` is narrowly scoped to `camera=(), microphone=(self), geolocation=()`.

## Verification
Run `npm run test:voice` (included in `npm test`) to verify voice ID validation, rate clamping, speech sanitization, chunking, stale-session cancellation, mic error mapping, and `vercel.json` headers.
