import { useEffect, useState, useCallback, useRef } from 'react';
import { speechManager, getSpeechCapabilities } from '../../../services/speech/index.js';

/**
 * Voice typing hook with editable final transcript insertion (never auto-sends).
 * Clearly labels browser-native SpeechRecognition fallback as potentially cloud-backed.
 */
export function useVoiceInput({ onTranscript }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'error'
  const [partialText, setPartialText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const caps = getSpeechCapabilities();

  const stop = useCallback(() => {
    speechManager.stopVoiceInput();
  }, []);

  const cancel = useCallback(() => {
    speechManager.cancelVoiceInput();
    setPartialText('');
    setErrorMsg('');
    setStatus('idle');
  }, []);

  const start = useCallback(() => {
    setErrorMsg('');
    setPartialText('');
    const started = speechManager.startVoiceInput({
      onStateChange: (next) => {
        setStatus(next === 'listening' ? 'listening' : 'idle');
        if (next !== 'listening') {
          setPartialText('');
        }
      },
      onPartial: (text) => {
        setPartialText(text);
      },
      onFinal: (text) => {
        setPartialText('');
        if (text && typeof onTranscriptRef.current === 'function') {
          onTranscriptRef.current(text);
        }
      },
      onError: (msg) => {
        setPartialText('');
        setErrorMsg(msg || 'Voice typing error.');
        setStatus('error');
      },
    });
    if (!started) {
      setStatus('error');
    }
  }, []);

  const toggle = useCallback(() => {
    if (status === 'listening') {
      stop();
    } else {
      start();
    }
  }, [start, status, stop]);

  useEffect(() => {
    return () => {
      speechManager.cancelVoiceInput();
    };
  }, []);

  return {
    status,
    isListening: status === 'listening',
    partialText,
    errorMsg,
    isSupported: caps.sttSupported,
    sttMayUseCloud: caps.sttMayUseCloud,
    start,
    stop,
    cancel,
    toggle,
    clearError: () => setErrorMsg(''),
  };
}
