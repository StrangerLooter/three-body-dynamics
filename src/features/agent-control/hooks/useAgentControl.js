import { useEffect, useRef, useState, useCallback } from 'react';
import { createAgentRuntime } from '../core/runtime.js';
import { createVoiceSessionController } from '../voice/voiceSessionController.js';
import { speechManager, getSpeechCapabilities } from '../../../services/speech/index.js';

/**
 * React hook owning a single Project JARVIS AgentRuntime & VoiceSessionController
 * scoped cleanly to the mounted ChatPanel lifecycle (full resource cleanup on unmount).
 */
export function useAgentControl({ adapter, onFallbackToLlm, onTranscriptTurn }) {
  const runtimeRef = useRef(null);
  const voiceRef = useRef(null);
  const onFallbackRef = useRef(onFallbackToLlm);
  const onTranscriptRef = useRef(onTranscriptTurn);
  onFallbackRef.current = onFallbackToLlm;
  onTranscriptRef.current = onTranscriptTurn;

  const [status, setStatus] = useState(null);
  const [voiceState, setVoiceState] = useState(() => ({
    active: false,
    muted: false,
    continuous: true,
    partialText: '',
    errorMsg: '',
    isSupported: getSpeechCapabilities().sttSupported,
    sttMayUseCloud: getSpeechCapabilities().sttMayUseCloud,
  }));

  useEffect(() => {
    if (!adapter) return undefined;

    const runtime = createAgentRuntime({
      adapter,
      onSpeak: (text) => speechManager.speak(text, { messageId: '__jarvis__' }),
      onStopSpeech: () => speechManager.stop(),
      onFallbackToLlm: (text, meta) => onFallbackRef.current?.(text, meta),
    });
    const voice = createVoiceSessionController({
      runtime,
      onTranscriptMessage: (text, source, replyText) => onTranscriptRef.current?.(text, source, replyText),
      onUiUpdate: (next) => setVoiceState(next),
    });

    runtimeRef.current = runtime;
    voiceRef.current = voice;
    const unsub = runtime.subscribe((next) => setStatus(next));

    return () => {
      unsub();
      voice.dispose();
      runtime.dispose();
      voiceRef.current = null;
      runtimeRef.current = null;
    };
  }, [adapter]);

  const submitCommand = useCallback(async (text, opts = {}) => {
    if (!runtimeRef.current) return null;
    return runtimeRef.current.processInput(text, opts);
  }, []);

  const startVoice = useCallback((opts) => voiceRef.current?.start(opts), []);
  const stopVoice = useCallback(() => voiceRef.current?.stop(), []);
  const toggleMute = useCallback(() => {
    const cur = voiceRef.current?.getState()?.muted;
    voiceRef.current?.setMuted(!cur);
  }, []);
  const toggleContinuous = useCallback((next) => voiceRef.current?.setContinuous(next), []);
  const bargeIn = useCallback(() => voiceRef.current?.bargeIn(), []);
  const setMode = useCallback((m) => runtimeRef.current?.setMode(m), []);
  const confirmPending = useCallback(
    (id) => runtimeRef.current?.confirmPending(id, { speak: voiceRef.current?.getState()?.active }),
    []
  );
  const denyPending = useCallback(
    (id) => runtimeRef.current?.denyPending(id, { speak: voiceRef.current?.getState()?.active }),
    []
  );
  const undo = useCallback(() => runtimeRef.current?.undo(1), []);

  const runWorkflow = useCallback(async (wf) => {
    if (!runtimeRef.current || !wf?.steps) return null;
    const res = await runtimeRef.current.runSteps(wf.steps, {
      label: wf.title,
      speak: Boolean(voiceRef.current?.getState()?.active),
    });
    const finalSummary = res?.summary || `${wf.title} completed.`;
    onTranscriptRef.current?.(`Run workflow: ${wf.title}`, 'workflow', finalSummary);
    return finalSummary;
  }, []);

  return {
    runtime: runtimeRef.current,
    status,
    voiceState,
    submitCommand,
    startVoice,
    stopVoice,
    toggleMute,
    toggleContinuous,
    bargeIn,
    setMode,
    confirmPending,
    denyPending,
    undo,
    runWorkflow,
  };
}
