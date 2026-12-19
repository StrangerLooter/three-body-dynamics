/**
 * Browser-native SpeechRecognition / webkitSpeechRecognition fallback.
 * NOTE: Many browsers route SpeechRecognition audio through browser/OS cloud services.
 * This fallback is always explicitly labelled in the UI as potentially cloud-backed.
 */

export function mapMicError(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'permission-denied':
      return 'Microphone permission was denied. Allow microphone access in browser settings and retry.';
    case 'audio-capture':
    case 'no-device':
      return 'No microphone device was detected or the device is busy.';
    case 'network':
      return 'Browser speech service failed due to a network error.';
    case 'no-speech':
      return 'No speech detected. Please speak clearly and try again.';
    case 'aborted':
      return '';
    default:
      return 'Voice typing failed. You can continue typing manually.';
  }
}

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function createWebSpeechFallback() {
  let recognition = null;
  let active = false;

  const isSupported = () => Boolean(getSpeechRecognitionCtor());

  return {
    id: 'browser-stt',
    isCloudBackedWarning: true,
    label: 'Browser Speech Recognition (may use browser/OS cloud service)',
    isSupported,

    start({ lang = 'en-IN', onPartial, onFinal, onError, onStateChange }) {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        onError?.('Voice typing is not supported in this browser. Please type your message manually.');
        return false;
      }
      if (recognition) {
        try { recognition.abort(); } catch (_e) { /* ignore */ }
        recognition = null;
      }

      try {
        recognition = new Ctor();
        recognition.lang = lang;
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        active = true;
        onStateChange?.('listening');

        let finalBuffer = '';
        recognition.onresult = (event) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const seg = event.results[i][0]?.transcript || '';
            if (event.results[i].isFinal) {
              finalBuffer += (finalBuffer ? ' ' : '') + seg.trim();
            } else {
              interim += seg;
            }
          }
          if (interim.trim()) {
            onPartial?.(interim.trim());
          }
          if (finalBuffer.trim()) {
            onFinal?.(finalBuffer.trim());
            finalBuffer = '';
          }
        };

        recognition.onerror = (event) => {
          const msg = mapMicError(event?.error);
          active = false;
          if (msg) {
            onError?.(msg);
          } else {
            onStateChange?.('idle');
          }
        };

        recognition.onend = () => {
          active = false;
          recognition = null;
          onStateChange?.('idle');
        };

        recognition.start();
        return true;
      } catch (err) {
        active = false;
        recognition = null;
        onError?.(mapMicError(err?.name || 'unknown'));
        return false;
      }
    },

    stop() {
      if (recognition && active) {
        try { recognition.stop(); } catch (_e) { /* ignore */ }
      }
    },

    cancel() {
      active = false;
      if (recognition) {
        try { recognition.abort(); } catch (_e) { /* ignore */ }
        recognition = null;
      }
    },
  };
}
