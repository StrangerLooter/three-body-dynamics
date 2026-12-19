/**
 * Backwards-compatible speech facade delegating to the modular speechManager.
 */
import { speechManager } from './speech/index.js';

export function speakText(text, options) {
  speechManager.speak(text, options);
}

export function stopSpeech() {
  speechManager.stop();
}

export { speechManager };
