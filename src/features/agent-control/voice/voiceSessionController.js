/**
 * Voice Session Controller reusing Master Prompt XVI's speechManager.
 * Provides continuous listening or push-to-talk, silence endpointing debounce,
 * immediate barge-in interruption, and full resource cleanup on stop/dispose.
 * Never builds a second TTS/STT stack.
 */

import { speechManager, getSpeechCapabilities } from '../../../services/speech/index.js';

export function createVoiceSessionController({
  runtime,
  onTranscriptMessage = null,
  onUiUpdate = null,
  endpointSilenceMs = 350,
  listenDuringSpeech = false,
} = {}) {
  let active = false;
  let muted = false;
  let continuous = true;
  let partialText = '';
  let errorMsg = '';
  let restartTimer = null;
  let endpointTimer = null;
  let pendingFinalText = '';
  let sessionSpeaking = false;
  let disposed = false;

  const caps = getSpeechCapabilities();

  function emitUi() {
    onUiUpdate?.({
      active,
      muted,
      continuous,
      partialText,
      errorMsg,
      isSupported: caps.sttSupported,
      sttMayUseCloud: caps.sttMayUseCloud,
    });
  }

  function clearTimers() {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (endpointTimer) {
      clearTimeout(endpointTimer);
      endpointTimer = null;
    }
  }

  async function flushPendingFinal() {
    const text = pendingFinalText.trim();
    pendingFinalText = '';
    if (!text || disposed) return;
    partialText = '';
    emitUi();
    try {
      const res = await runtime?.processInput(text, { source: 'voice', speak: true });
      if (res && res.status !== 'delegated_llm' && res.status !== 'empty') {
        onTranscriptMessage?.(text, 'voice', res.summary || '');
      }
    } catch (_e) {
      /* errors emitted through runtime event bus */
    }
    if (active && continuous && !muted && !disposed && (listenDuringSpeech || !sessionSpeaking)) {
      scheduleRestart(450);
    }
  }

  function scheduleRestart(delayMs = 300) {
    if (disposed || !active || !continuous || muted) return;
    if (restartTimer) clearTimeout(restartTimer);
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (!disposed && active && continuous && !muted && (listenDuringSpeech || !sessionSpeaking)) {
        listenOnce();
      }
    }, delayMs);
  }

  function listenOnce() {
    if (disposed || !active || muted) return;
    if (!getSpeechCapabilities().sttSupported) {
      errorMsg = 'Browser speech recognition is unavailable in this browser. Type commands in Copilot below.';
      active = false;
      runtime?.notifyVoiceState('error', errorMsg);
      emitUi();
      return;
    }

    errorMsg = '';
    const started = speechManager.startVoiceInput({
      preservePlayback: listenDuringSpeech,
      onStateChange: (next) => {
        if (disposed) return;
        if (next === 'listening') {
          runtime?.notifyVoiceState('listening');
        } else if (next === 'idle' && !pendingFinalText) {
          runtime?.notifyVoiceState('idle');
          if (active && continuous && !muted && !disposed && (listenDuringSpeech || !sessionSpeaking)) {
            scheduleRestart(500);
          }
        }
        emitUi();
      },
      onPartial: (text) => {
        if (disposed) return;
        // Barge-in if TTS was speaking when user begins speaking (when full-duplex enabled)
        if (sessionSpeaking && text && text.trim().length > 1) {
          bargeIn();
        }
        partialText = text || '';
        runtime?.notifyVoiceState('transcribing', partialText);
        emitUi();
      },
      onFinal: (text) => {
        if (disposed || !text || !text.trim()) return;
        pendingFinalText = pendingFinalText ? `${pendingFinalText} ${text.trim()}` : text.trim();
        partialText = pendingFinalText;
        emitUi();
        if (endpointTimer) clearTimeout(endpointTimer);
        endpointTimer = setTimeout(() => {
          endpointTimer = null;
          flushPendingFinal();
        }, endpointSilenceMs);
      },
      onError: (msg) => {
        if (disposed) return;
        const message = msg || 'Voice recognition error.';
        // Treat silence timeout as benign in continuous mode rather than flashing ERROR
        if (/no speech detected/i.test(message)) {
          errorMsg = '';
          runtime?.notifyVoiceState('idle');
          if (active && continuous && !muted && (listenDuringSpeech || !sessionSpeaking)) {
            scheduleRestart(450);
          }
          emitUi();
          return;
        }
        errorMsg = message;
        if (/permission/i.test(errorMsg)) {
          active = false;
          clearTimers();
        }
        runtime?.notifyVoiceState('error', errorMsg);
        emitUi();
      },
    });

    if (!started) {
      active = false;
      errorMsg = 'Could not start microphone listening.';
      runtime?.notifyVoiceState('error', errorMsg);
      emitUi();
    }
  }

  function start({ continuousMode = true } = {}) {
    if (disposed) return;
    continuous = continuousMode;
    active = true;
    muted = false;
    errorMsg = '';
    const sessionId = runtime?.getStatus?.()?.sessionId || null;
    runtime?.eventBus?.emit('voice.session.started', { continuous: continuousMode }, { sessionId });
    emitUi();
    listenOnce();
  }

  function stop() {
    active = false;
    clearTimers();
    pendingFinalText = '';
    partialText = '';
    speechManager.cancelVoiceInput();
    speechManager.stop();
    sessionSpeaking = false;
    const sessionId = runtime?.getStatus?.()?.sessionId || null;
    runtime?.interrupt('session_stop');
    runtime?.eventBus?.emit('voice.session.stopped', { reason: 'user_stop' }, { sessionId });
    emitUi();
  }

  function bargeIn() {
    clearTimers();
    sessionSpeaking = false;
    speechManager.stop();
    runtime?.interrupt('barge_in');
    if (active && continuous && !muted && !disposed) {
      scheduleRestart(120);
    }
    emitUi();
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (muted) {
      clearTimers();
      speechManager.cancelVoiceInput();
      partialText = '';
      runtime?.notifyVoiceState('idle');
    } else if (active && !disposed) {
      listenOnce();
    }
    emitUi();
  }

  function setContinuous(next) {
    continuous = Boolean(next);
    emitUi();
  }

  // Track TTS state for echo/barge-in awareness
  const unsubSpeech = speechManager.subscribe((snap) => {
    const isNowSpeaking = snap.ttsState === 'speaking' || snap.ttsState === 'loading';
    if (sessionSpeaking && !isNowSpeaking && active && continuous && !muted && !disposed) {
      sessionSpeaking = false;
      scheduleRestart(300);
    } else {
      sessionSpeaking = isNowSpeaking;
    }
  });

  function dispose() {
    disposed = true;
    active = false;
    clearTimers();
    unsubSpeech();
    speechManager.cancelVoiceInput();
    speechManager.stop();
    sessionSpeaking = false;
  }

  return {
    start,
    stop,
    bargeIn,
    setMuted,
    setContinuous,
    dispose,
    getState: () => ({
      active,
      muted,
      continuous,
      partialText,
      errorMsg,
      isSupported: caps.sttSupported,
      sttMayUseCloud: caps.sttMayUseCloud,
    }),
  };
}
