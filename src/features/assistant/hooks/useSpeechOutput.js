import { useEffect, useState, useCallback } from 'react';
import { speechManager } from '../../../services/speech/index.js';

export function useSpeechOutput() {
  const [state, setState] = useState(() => ({
    settings: speechManager.getSettings(),
    ...speechManager.getState(),
  }));

  useEffect(() => {
    const unsubscribe = speechManager.subscribe((snapshot) => {
      setState(snapshot);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const speak = useCallback((text, options = {}) => {
    speechManager.speak(text, options);
  }, []);

  const pause = useCallback(() => speechManager.pause(), []);
  const resume = useCallback(() => speechManager.resume(), []);
  const stop = useCallback(() => speechManager.stop(), []);
  const previewVoice = useCallback((voiceId) => speechManager.previewVoice(voiceId), []);
  const updateSettings = useCallback((patch) => speechManager.updateSettings(patch), []);
  const resetSettings = useCallback(() => speechManager.resetSettings(), []);
  const clearCachedModels = useCallback(() => speechManager.clearCachedModels(), []);

  return {
    settings: state.settings,
    ttsState: state.ttsState,
    ttsProgress: state.ttsProgress || 0,
    ttsStatusText: state.ttsStatusText || '',
    activeEngineUsed: state.activeEngineUsed || 'kokoro',
    activeBackendDevice: state.activeBackendDevice || null,
    speakingMessageId: state.speakingMessageId,
    capabilities: state.capabilities,
    speak,
    pause,
    resume,
    stop,
    previewVoice,
    updateSettings,
    resetSettings,
    clearCachedModels,
  };
}
