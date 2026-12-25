import { useEffect, useRef, useState, useCallback } from 'react';
import { createLiveSessionClient } from '../../../services/speech/live/liveSessionClient.js';
import { startMicPcmCapture } from '../../../services/speech/live/micPcmWorklet.js';
import { createPcmStreamPlayer } from '../../../services/speech/output/pcmStreamPlayer.js';
import {
  LIVE_SYSTEM_INSTRUCTION,
  buildLiveFunctionDeclarations,
  createLiveToolBridge,
} from './liveToolBridge.js';
import { createReplyFilter } from './replyFilter.js';
import { DEFAULT_LIVE_MODEL, DEFAULT_LIVE_VOICE } from './voiceModeConfig.js';

const LOCAL_CUT_IN_RMS = 0.045;
const LOCAL_CUT_IN_HOLD_MS = 160;

/**
 * Self-contained React hook for opt-in Gemini Live full-duplex voice calls.
 * - Strictly ephemeral RAM state: zero IndexedDB writes, zero Copilot chat pollution.
 * - Automatically falls back to Classic mode on 501 (unconfigured), 429 (quota), or drop.
 * - All simulator mutations go strictly through liveToolBridge -> policyEngine -> appAdapter.
 */
export function useLiveVoiceSession({
  runtime,
  adapter,
  onFallbackToClassic = null,
  onReceipt = null,
} = {}) {
  const [liveState, setLiveState] = useState('closed'); // closed | connecting | listening | thinking | speaking
  const [liveError, setLiveError] = useState('');
  const [liveCaption, setLiveCaption] = useState('');
  const [liveAvailable, setLiveAvailable] = useState(null); // null=checking, true/false
  const [localCutInEnabled, setLocalCutInEnabled] = useState(false);

  const clientRef = useRef(null);
  const micRef = useRef(null);
  const playerRef = useRef(null);
  const bridgeRef = useRef(null);
  const filterRef = useRef(null);
  const loudMsRef = useRef(0);
  const activeSpeechIdRef = useRef(null);
  const cutSpeechIdRef = useRef(null);
  const cutInRef = useRef(localCutInEnabled);
  cutInRef.current = localCutInEnabled;

  // Check read-only capability flag once on mount (never exposes keys)
  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active) setLiveAvailable(Boolean(data?.liveVoiceConfigured));
      })
      .catch(() => {
        if (active) setLiveAvailable(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stopLive = useCallback(() => {
    loudMsRef.current = 0;
    activeSpeechIdRef.current = null;
    cutSpeechIdRef.current = null;
    try { micRef.current?.stop(); } catch { /* ignore */ }
    micRef.current = null;
    try { bridgeRef.current?.cancelAll(); } catch { /* ignore */ }
    bridgeRef.current = null;
    try { clientRef.current?.stop(); } catch { /* ignore */ }
    clientRef.current = null;
    try { playerRef.current?.stop(); } catch { /* ignore */ }
    filterRef.current = null;
    setLiveState('closed');
    setLiveCaption('');
  }, []);

  const startLive = useCallback(async ({ voice = DEFAULT_LIVE_VOICE } = {}) => {
    if (!runtime || !adapter) return false;
    stopLive();
    setLiveError('');
    setLiveState('connecting');

    if (!playerRef.current) {
      playerRef.current = createPcmStreamPlayer({ defaultSampleRate: 24000 });
    }
    playerRef.current.warm();
    filterRef.current = createReplyFilter();

    const bridge = createLiveToolBridge({
      runtime,
      adapter,
      onReceipt,
      respond: (responses) => clientRef.current?.respond(responses),
    });
    bridgeRef.current = bridge;

    const client = createLiveSessionClient({
      model: DEFAULT_LIVE_MODEL,
      voice,
      systemInstruction: LIVE_SYSTEM_INSTRUCTION,
      tools: () => buildLiveFunctionDeclarations(),
      fetchToken: async ({ model }) => {
        const resp = await fetch('/api/voice/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const err = new Error(data?.error?.userMessage || `Live token request failed (${resp.status}).`);
          err.code = data?.error?.code || String(resp.status);
          throw err;
        }
        return data;
      },
      emit: (evt) => {
        if (evt.type === 'state') {
          setLiveState(evt.state);
        } else if (evt.type === 'audio') {
          // Drop late chunks belonging to an utterance the user already cut in on
          if (cutSpeechIdRef.current && evt.id === cutSpeechIdRef.current) return;
          activeSpeechIdRef.current = evt.id;
          playerRef.current?.enqueue({
            id: evt.id,
            pcm: evt.pcm,
            sampleRate: evt.sampleRate,
          });
        } else if (evt.type === 'audioEnd') {
          if (activeSpeechIdRef.current === evt.id) activeSpeechIdRef.current = null;
          if (cutSpeechIdRef.current === evt.id) cutSpeechIdRef.current = null;
          playerRef.current?.finishReply(evt.id);
        } else if (evt.type === 'interrupted') {
          cutSpeechIdRef.current = activeSpeechIdRef.current;
          activeSpeechIdRef.current = null;
          playerRef.current?.stop();
          bridge.cancelAll();
          filterRef.current = createReplyFilter();
        } else if (evt.type === 'toolCall') {
          bridge.handleToolCalls(evt.calls);
        } else if (evt.type === 'toolCancel') {
          bridge.cancelCalls(evt.ids);
        } else if (evt.type === 'caption') {
          if (evt.who === 'jarvis') {
            const clean = filterRef.current ? filterRef.current.push(evt.text) : evt.text;
            if (clean) setLiveCaption(clean);
            if (evt.done) {
              filterRef.current?.flush();
            }
          } else if (evt.who === 'user' && evt.text) {
            onReceipt?.({ heard: evt.text, status: evt.done ? 'Processing…' : 'Listening…' });
          }
        } else if (evt.type === 'error') {
          const msg = evt.message || 'Live voice unavailable. Switched to Classic mode.';
          setLiveError(msg);
          stopLive();
          if (evt.reason === 'unconfigured') setLiveAvailable(false);
          onFallbackToClassic?.(msg, evt.reason);
        }
      },
    });
    clientRef.current = client;

    await client.start();
    if (client.getState() === 'closed') {
      return false;
    }

    const mic = await startMicPcmCapture({
      onFrame: ({ pcmBase64, rms }) => {
        if (!clientRef.current || clientRef.current.getState() === 'closed') return;
        clientRef.current.pushAudio(pcmBase64);
        // Optional local barge-in (best with headphones)
        if (cutInRef.current && playerRef.current?.isPlaying()) {
          if (rms >= LOCAL_CUT_IN_RMS) {
            loudMsRef.current += 64;
            if (loudMsRef.current >= LOCAL_CUT_IN_HOLD_MS) {
              loudMsRef.current = 0;
              cutSpeechIdRef.current = activeSpeechIdRef.current;
              activeSpeechIdRef.current = null;
              playerRef.current?.stop();
              bridgeRef.current?.cancelAll();
            }
          } else {
            loudMsRef.current = 0;
          }
        }
      },
      onError: (err) => {
        const msg = err?.message || 'Microphone permission denied. Switched to Classic mode.';
        setLiveError(msg);
        stopLive();
        onFallbackToClassic?.(msg, 'mic');
      },
    });

    if (!mic) return false;
    micRef.current = mic;
    return true;
  }, [runtime, adapter, stopLive, onFallbackToClassic, onReceipt]);

  const getOutputLevel = useCallback(() => {
    return playerRef.current ? playerRef.current.getLevel() : 0;
  }, []);

  useEffect(() => {
    return () => {
      stopLive();
      playerRef.current?.dispose();
      playerRef.current = null;
    };
  }, [stopLive]);

  return {
    liveState,
    liveError,
    liveCaption,
    liveAvailable,
    localCutInEnabled,
    setLocalCutInEnabled,
    startLive,
    stopLive,
    getOutputLevel,
    isLiveActive: liveState !== 'closed',
  };
}
