/**
 * Ordered TTS playback queue with single-active-session semantics
 * and stale-session cancellation protection.
 */

export function createSpeechSessionController() {
  let activeSessionId = 0;

  return {
    nextSession() {
      activeSessionId += 1;
      return activeSessionId;
    },
    isCurrent(sessionId) {
      return sessionId === activeSessionId;
    },
    invalidate() {
      activeSessionId += 1;
      return activeSessionId;
    },
    get currentId() {
      return activeSessionId;
    },
  };
}
