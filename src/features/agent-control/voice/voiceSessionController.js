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
  let suppressSpeechRestart = false;
  let voiceEpoch = 0;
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

  async function flushPendingFinal(expectedEpoch = voiceEpoch) {
    if (expectedEpoch !== voiceEpoch || disposed) return;
    const text = pendingFinalText.trim();
    pendingFinalText = '';
    if (!text) return;
    partialText = '';
    emitUi();
    try {
      const res = await runtime?.processInput(text, { source: 'voice', speak: true });
      if (expectedEpoch !== voiceEpoch || disposed) return;
      if (res && res.status !== 'delegated_llm' && res.status !== 'empty') {
        onTranscriptMessage?.(text, 'voice', res.summary || '');
      }
    } catch (_e) {
      /* errors emitted through runtime event bus */
    }
    if (expectedEpoch === voiceEpoch && active && continuous && !muted && !disposed && (listenDuringSpeech || !sessionSpeaking)) {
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
    const listenEpoch = voiceEpoch;
    const started = speechManager.startVoiceInput({
      preservePlayback: listenDuringSpeech,
      onStateChange: (next) => {
        if (disposed || listenEpoch !== voiceEpoch) return;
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
        if (disposed || listenEpoch !== voiceEpoch) return;
        // Barge-in if TTS was speaking when user begins speaking (when full-duplex enabled)
        if (sessionSpeaking && text && text.trim().length > 1) {
          bargeIn();
        }
        partialText = text || '';
        runtime?.notifyVoiceState('transcribing', partialText);
        emitUi();
      },
      onFinal: (text) => {
        if (disposed || listenEpoch !== voiceEpoch || !text || !text.trim()) return;
        pendingFinalText = pendingFinalText ? `${pendingFinalText} ${text.trim()}` : text.trim();
        partialText = pendingFinalText;
        emitUi();
        if (endpointTimer) clearTimeout(endpointTimer);
        endpointTimer = setTimeout(() => {
          endpointTimer = null;
          flushPendingFinal(listenEpoch);
        }, endpointSilenceMs);
      },
      onError: (msg) => {
        if (disposed || listenEpoch !== voiceEpoch) return;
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
    voiceEpoch += 1;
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
    voiceEpoch += 1;
    active = false;
    clearTimers();
    pendingFinalText = '';
    partialText = '';
    suppressSpeechRestart = true;
    speechManager.cancelVoiceInput();
    speechManager.stop();
    suppressSpeechRestart = false;
    sessionSpeaking = false;
    const sessionId = runtime?.getStatus?.()?.sessionId || null;
    runtime?.interrupt('session_stop');
    runtime?.eventBus?.emit('voice.session.stopped', { reason: 'user_stop' }, { sessionId });
    emitUi();
  }

  function bargeIn() {
    voiceEpoch += 1;
    clearTimers();
    pendingFinalText = '';
    sessionSpeaking = false;
    suppressSpeechRestart = true;
    speechManager.stop();
    suppressSpeechRestart = false;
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

  // Track TTS state for echo/barge-in awareness & real speech completion
  const unsubSpeech = speechManager.subscribe((snap) => {
    const isNowSpeaking = snap.ttsState === 'speaking' || snap.ttsState === 'loading';
    if (sessionSpeaking && !isNowSpeaking) {
      sessionSpeaking = false;
      runtime?.notifySpeechFinished?.('completed');
      if (!suppressSpeechRestart && active && continuous && !muted && !disposed) {
        scheduleRestart(300);
      }
    } else {
      sessionSpeaking = isNowSpeaking;
    }
  });

  function dispose() {
    voiceEpoch += 1;
    disposed = true;
    active = false;
    clearTimers();
    suppressSpeechRestart = true;
    unsubSpeech();
    speechManager.cancelVoiceInput();
    speechManager.stop();
    suppressSpeechRestart = false;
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
