/**
 * Clean-room Gemini Live WebSocket client (browser-side, ephemeral token only).
 * Never handles API keys; connects via short-lived token issued by POST /api/voice/token.
 * Emits normalized lifecycle events:
 *   state | audio | audioEnd | caption | interrupted | toolCall | toolCancel | error
 */

import {
  DEFAULT_LIVE_MODEL,
  DEFAULT_LIVE_VOICE,
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
} from '../../../features/agent-control/voice/voiceModeConfig.js';

const WS_BASE =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained';
const MAX_RECONNECT_ATTEMPTS = 3;

export function classifyLiveError(message) {
  const s = String(message || '');
  if (/api[ _-]?key|token|unauthori[sz]ed|permission|40[13]/i.test(s)) return 'auth';
  if (/quota|resource[ _-]?exhausted|rate[ -]?limit|429/i.test(s)) return 'quota';
  if (/not[ _-]?configured|501/i.test(s)) return 'unconfigured';
  return 'network';
}

export function createLiveSessionClient({
  emit,
  fetchToken,
  WebSocketImpl = typeof WebSocket !== 'undefined' ? WebSocket : null,
  model = DEFAULT_LIVE_MODEL,
  voice = DEFAULT_LIVE_VOICE,
  systemInstruction = '',
  tools = [],
} = {}) {
  let ws = null;
  let gen = 0;
  let stopped = true;
  let resumptionHandle = null;
  let reconnects = 0;
  let state = 'closed';
  let turnIndex = 0;
  let heardText = '';
  let saidText = '';
  let turnHasAudio = false;

  const setState = (next) => {
    if (state === next) return;
    state = next;
    emit?.({ type: 'state', state: next });
  };

  const closeSocket = () => {
    const old = ws;
    ws = null;
    if (old) {
      try { old.close(); } catch { /* ignore */ }
    }
  };

  const fail = (reason, message) => {
    stopped = true;
    gen += 1;
    closeSocket();
    emit?.({ type: 'error', reason, message: String(message || reason) });
    setState('closed');
  };

  const flushTurnEnd = () => {
    if (heardText) emit?.({ type: 'caption', who: 'user', text: heardText, done: true });
    if (saidText) emit?.({ type: 'caption', who: 'jarvis', text: saidText, done: true });
    if (turnHasAudio) emit?.({ type: 'audioEnd', id: `live_${turnIndex}` });
    heardText = '';
    saidText = '';
    turnHasAudio = false;
    turnIndex += 1;
  };

  const sendJson = (payload) => {
    if (!ws || ws.readyState !== 1 || stopped) return false;
    ws.send(JSON.stringify(payload));
    return true;
  };

  const sendSetup = () => {
    const setup = {
      model: `models/${model}`,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
      systemInstruction: {
        parts: [{ text: typeof systemInstruction === 'function' ? systemInstruction() : systemInstruction }],
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      contextWindowCompression: { slidingWindow: {} },
      sessionResumption: resumptionHandle ? { handle: resumptionHandle } : {},
      realtimeInputConfig: { automaticActivityDetection: { disabled: false } },
    };
    const decls = typeof tools === 'function' ? tools() : tools;
    if (Array.isArray(decls) && decls.length > 0) {
      setup.tools = [{ functionDeclarations: decls }];
    }
    sendJson({ setup });
  };

  const handleServerMessage = (msg) => {
    if (!msg || typeof msg !== 'object') return;
    reconnects = 0;

    if (msg.sessionResumptionUpdate?.resumable && msg.sessionResumptionUpdate.newHandle) {
      resumptionHandle = msg.sessionResumptionUpdate.newHandle;
    }

    if (msg.goAway) {
      if (resumptionHandle) {
        open(true);
      }
      return;
    }

    if (msg.toolCall?.functionCalls?.length) {
      setState('thinking');
      emit?.({
        type: 'toolCall',
        calls: msg.toolCall.functionCalls.map((c) => ({
          id: c.id,
          name: c.name,
          args: c.args && typeof c.args === 'object' ? c.args : {},
        })),
      });
    }

    if (msg.toolCallCancellation?.ids?.length) {
      emit?.({ type: 'toolCancel', ids: msg.toolCallCancellation.ids });
    }

    const content = msg.serverContent;
    if (!content) return;

    if (content.interrupted) {
      emit?.({ type: 'interrupted' });
      turnHasAudio = false;
      saidText = '';
      turnIndex += 1;
      setState('listening');
    }

    if (content.inputTranscription?.text) {
      heardText += content.inputTranscription.text;
      emit?.({ type: 'caption', who: 'user', text: heardText, done: false });
    }

    const parts = content.modelTurn?.parts || [];
    for (const part of parts) {
      const inline = part?.inlineData;
      if (!inline?.data || !/^audio\//i.test(inline.mimeType || '')) continue;
      const rateMatch = String(inline.mimeType).match(/rate=(\d+)/i);
      const sampleRate = rateMatch ? Number(rateMatch[1]) : LIVE_OUTPUT_SAMPLE_RATE;
      turnHasAudio = true;
      setState('speaking');
      emit?.({
        type: 'audio',
        id: `live_${turnIndex}`,
        sampleRate,
        pcm: inline.data,
      });
    }

    if (state === 'listening' && (parts.length > 0 || content.outputTranscription?.text)) {
      setState('thinking');
    }

    if (content.outputTranscription?.text) {
      saidText += content.outputTranscription.text;
      emit?.({ type: 'caption', who: 'jarvis', text: saidText, done: false });
    }

    if (content.turnComplete) {
      flushTurnEnd();
      setState('listening');
    }
  };

  async function open(resuming = false) {
    if (resuming) {
      reconnects += 1;
      if (reconnects > MAX_RECONNECT_ATTEMPTS) {
        return fail('dropped', 'Live voice connection kept dropping. Switched to Classic mode.');
      }
    }
    if (!WebSocketImpl) {
      return fail('network', 'WebSocket is unavailable in this environment.');
    }

    const myGen = ++gen;
    closeSocket();
    if (!resuming) setState('connecting');

    let tokenInfo;
    try {
      tokenInfo = await fetchToken({ model });
    } catch (err) {
      if (myGen !== gen || stopped) return;
      return fail(classifyLiveError(err?.code || err?.message), err?.message || 'Failed to obtain Live voice token.');
    }

    if (myGen !== gen || stopped) return;
    if (!tokenInfo?.token) {
      return fail('unconfigured', 'Gemini Live is not configured on this server.');
    }

    const url = `${WS_BASE}?access_token=${encodeURIComponent(tokenInfo.token)}`;
    const socket = new WebSocketImpl(url);
    ws = socket;

    socket.onopen = () => {
      if (myGen !== gen || stopped) {
        try { socket.close(); } catch { /* ignore */ }
        return;
      }
      sendSetup();
      setState('listening');
    };

    socket.onmessage = async (event) => {
      if (myGen !== gen || stopped) return;
      try {
        const raw =
          typeof event.data === 'string'
            ? event.data
            : event.data instanceof Blob
            ? await event.data.text()
            : String(event.data || '');
        const parsed = JSON.parse(raw);
        handleServerMessage(parsed);
      } catch {
        /* ignore malformed non-JSON frame */
      }
    };

    socket.onerror = () => {
      /* onclose follows and handles recovery/error reporting */
    };

    socket.onclose = (evt) => {
      if (myGen !== gen || stopped) return;
      const reasonText = evt?.reason || '';
      if (/api[ _-]?key|token|unauthori|40[13]/i.test(reasonText)) {
        return fail('auth', reasonText || 'Live session token rejected.');
      }
      if (/quota|429|exhausted/i.test(reasonText)) {
        return fail('quota', reasonText || 'Gemini Live quota reached.');
      }
      if (resumptionHandle) {
        open(true);
      } else {
        fail('dropped', reasonText || `Live voice closed (code ${evt?.code ?? 'unknown'}).`);
      }
    };
  }

  return {
    getState: () => state,
    async start() {
      if (!stopped) return;
      stopped = false;
      resumptionHandle = null;
      reconnects = 0;
      turnIndex = 0;
      heardText = '';
      saidText = '';
      turnHasAudio = false;
      await open(false);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      gen += 1;
      closeSocket();
      setState('closed');
    },
    pushAudio(pcmBase64) {
      if (!pcmBase64) return;
      sendJson({
        realtimeInput: {
          audio: {
            data: pcmBase64,
            mimeType: `audio/pcm;rate=${LIVE_INPUT_SAMPLE_RATE}`,
          },
        },
      });
    },
    respond(functionResponses) {
      if (!Array.isArray(functionResponses) || functionResponses.length === 0) return;
      sendJson({ toolResponse: { functionResponses } });
    },
  };
}
