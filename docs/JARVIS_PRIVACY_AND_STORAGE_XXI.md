# Project JARVIS Privacy & Storage Model (Master Prompt XXI)

1. **Zero Database Guarantee:** Project JARVIS creates **no** IndexedDB store, **no** server database, **no** conversation log, and **no** analytics upload of voice content.
2. **Zero Chat Transcript Pollution:** JARVIS voice/workflow commands **never** invoke `appendLocalTurn()` or `sendMessage()` and **never** enter the Physics Copilot message list or `conversationRepository`.
3. **Ephemeral RAM Only:** Partial transcripts, status states, and bounded action receipts (for undo/diagnostics) live strictly in React/runtime memory and disappear when the page reloads or closes.
4. **No Raw Audio Retention:** Microphone streams are never recorded, saved, or uploaded by application code.
5. **Cloud Fallback Transparency:** The active browser `SpeechRecognition` backend is explicitly labeled `Browser STT · may use cloud` in the standalone JARVIS panel.
6. **Non-Sensitive Settings Only:** Only UI preferences (voice ID, rate, language mode) are saved in `localStorage` via `speechManager`.
