import React, { useState, useRef, useCallback } from 'react';
import { useAgentControl } from '../hooks/useAgentControl.js';
import { VoiceControlPanel } from './VoiceControlPanel.jsx';
import { ReactiveJarvisOrb } from './ReactiveJarvisOrb.jsx';
import { useLiveVoiceSession } from '../voice/useLiveVoiceSession.js';
import { DEFAULT_VOICE_MODE, LIVE_VOICE_OPTIONS, DEFAULT_LIVE_VOICE } from '../voice/voiceModeConfig.js';
import { speechManager } from '../../../services/speech/index.js';
import { getSttProvider } from '../../../services/speech/stt/providerRegistry.js';

const LANGUAGE_MODES = Object.freeze([
  { id: 'auto', label: 'Auto (IN)', sttLang: 'en-IN' },
  { id: 'en', label: 'English', sttLang: 'en-US' },
  { id: 'hi', label: 'हिन्दी (Hindi)', sttLang: 'hi-IN' },
  { id: 'hinglish', label: 'Hinglish', sttLang: 'en-IN' },
]);

/**
 * Standalone Project JARVIS Dock (Master Prompt XXI).
 * Mounted once at the /app root as an independent sibling of ChatPanel:
 * - Closing/opening Physics Copilot NEVER stops, resets, or unmounts JARVIS.
 * - JARVIS commands NEVER enter Copilot chat messages or conversationRepository (IndexedDB).
 * - Only ephemeral RAM-only status/receipts are displayed; no JARVIS database exists.
 */
export function StandaloneJarvisDock({ adapter }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [langMode, setLangMode] = useState('auto');
  const [voiceMode, setVoiceMode] = useState(DEFAULT_VOICE_MODE);
  const [liveVoice, setLiveVoice] = useState(DEFAULT_LIVE_VOICE);
  const [cmdInput, setCmdInput] = useState('');
  const [lastActivity, setLastActivity] = useState(null); // ephemeral RAM only
  const inputRef = useRef(null);

  const agent = useAgentControl({
    adapter,
    onFallbackToLlm: null, // Strict separation: JARVIS control mode never sends to Copilot chat
    onTranscriptTurn: null, // Strict separation: never calls appendLocalTurn or IndexedDB
  });

  const handleFallbackToClassic = useCallback((msg) => {
    setVoiceMode('classic');
    setLastActivity({ heard: 'Live mode', status: msg || 'Switched to Classic mode.' });
  }, []);

  const live = useLiveVoiceSession({
    runtime: agent.runtime,
    adapter,
    onFallbackToClassic: handleFallbackToClassic,
    onReceipt: setLastActivity,
  });

  const activeProvider = getSttProvider('browser-stt');
  const isClassicActive = Boolean(agent.voiceState?.active);
  const isActive = isClassicActive || live.isLiveActive;
  const isMuted = Boolean(agent.voiceState?.muted);
  const hasPendingConfirm = Boolean(agent.status?.pendingConfirmation);
  const showPanel = panelOpen || hasPendingConfirm;

  const orbState = hasPendingConfirm
    ? 'confirm'
    : live.liveError && voiceMode === 'live'
    ? 'error'
    : live.isLiveActive
    ? live.liveState
    : isClassicActive && !isMuted
    ? 'listening'
    : 'idle';

  const handleLanguageChange = (modeId) => {
    setLangMode(modeId);
    const chosen = LANGUAGE_MODES.find((m) => m.id === modeId) || LANGUAGE_MODES[0];
    speechManager.updateSettings({ sttLang: chosen.sttLang });
  };

  const handleCommandSubmit = async (e) => {
    e?.preventDefault?.();
    const text = cmdInput.trim();
    if (!text) return;
    setCmdInput('');
    setLastActivity({ heard: text, status: 'Understanding…' });
    const res = await agent.submitCommand(text, {
      source: 'text',
      speak: isActive,
      deferFallback: true,
    });
    if (!res || res.status === 'empty') {
      setLastActivity(null);
    } else if (res.status === 'delegated_llm') {
      setLastActivity({
        heard: text,
        status: 'Control mode only — open Copilot for open-ended physics Q&A.',
      });
    } else {
      setLastActivity({
        heard: text,
        status: res.summary || res.status || 'Done.',
      });
    }
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleStopAndClear = () => {
    agent.stopVoice?.();
    live.stopLive?.();
    setLastActivity(null);
  };

  const handleVoiceModeChange = (nextMode) => {
    if (nextMode === voiceMode) return;
    if (nextMode === 'live') {
      agent.stopVoice?.();
    } else {
      live.stopLive?.();
    }
    setVoiceMode(nextMode);
  };

  if (!adapter) return null;

  return (
    <>
      {/* Dedicated Left-Side Floating JARVIS Orb Button (always visible when /app is mounted) */}
      <button
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        aria-label={
          isActive
            ? isMuted
              ? 'Open JARVIS voice control panel (listening muted)'
              : 'Open JARVIS voice control panel (actively listening)'
            : 'Open standalone JARVIS voice control panel'
        }
        aria-expanded={showPanel}
        title={isActive ? 'JARVIS Active — Click to open control panel' : 'Project JARVIS — Standalone Voice Control'}
        data-testid="standalone-jarvis-button"
        className={`fixed left-2.5 sm:left-3 bottom-[calc(var(--transport-h)+var(--safe-bottom)+0.75rem+var(--overscan))] z-40 flex items-center gap-1.5 px-2.5 py-2 rounded-full border font-mono text-[10px] tracking-wider shadow-[0_8px_28px_rgba(0,0,0,0.85)] backdrop-blur-md transition-all focus:outline-none focus:ring-2 focus:ring-cyan-400/80 ${
          hasPendingConfirm
            ? 'border-amber-400/80 bg-amber-950/90 text-amber-200'
            : isActive && !isMuted
            ? 'border-cyan-400/85 bg-[#08202B]/95 text-cyan-200 shadow-[0_0_20px_rgba(34,211,238,0.45)]'
            : panelOpen
            ? 'border-cyan-400/60 bg-[#0D1320]/95 text-cyan-100'
            : 'border-white/20 bg-[#0A0D14]/90 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-100'
        }`}
      >
        <ReactiveJarvisOrb
          state={orbState}
          getLevel={live.isLiveActive ? live.getOutputLevel : null}
          size={20}
        />
        <span className="font-semibold hidden sm:inline">
          {live.isLiveActive ? 'JARVIS LIVE' : 'JARVIS'}
        </span>
      </button>

      {/* Independent Standalone JARVIS Control Panel (NOT a chatbot, zero chat history) */}
      {showPanel && (
        <div
          role="region"
          aria-label="Standalone Project JARVIS Control Panel"
          data-testid="standalone-jarvis-panel"
          className="fixed left-2.5 sm:left-3 bottom-[calc(var(--transport-h)+var(--safe-bottom)+3.5rem+var(--overscan))] z-40 w-[min(22rem,calc(100vw-1.25rem))] max-h-[min(32rem,calc(var(--app-height)-var(--topbar-h)-var(--transport-h)-4.5rem))] bg-[#090B11]/95 backdrop-blur-md border border-cyan-500/35 rounded-lg shadow-[0_18px_50px_rgba(0,0,0,0.92)] flex flex-col overflow-hidden font-mono text-[10px]"
        >
          {/* Header with distinct Hide Panel vs Stop Listening controls */}
          <div className="px-3 py-2 border-b border-[#242938] bg-[#0E121C] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-cyan-300 font-semibold tracking-wider truncate">
                JARVIS CONTROL
              </span>
              <span
                className="px-1.5 py-0.5 rounded border border-white/15 bg-white/5 text-[8px] text-slate-300 shrink-0"
                title={
                  voiceMode === 'live'
                    ? 'Gemini Live streams microphone audio over WebSocket via ephemeral token.'
                    : activeProvider?.note || 'Browser STT may use cloud services'
                }
              >
                {voiceMode === 'live'
                  ? 'GEMINI LIVE · CLOUD'
                  : activeProvider?.privacy === 'local'
                  ? 'LOCAL STT'
                  : 'BROWSER STT · CLOUD?'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              title="Hide panel (keeps listening active if started)"
              aria-label="Hide JARVIS panel"
              className="px-1.5 py-0.5 rounded border border-white/15 text-slate-300 hover:text-white hover:border-cyan-400/50 text-[9px]"
            >
              Hide
            </button>
          </div>

          {/* Voice Mode & Language Selector */}
          <div className="px-3 py-1.5 border-b border-[#1D2230] bg-[#0A0D15] flex items-center justify-between gap-2 shrink-0 flex-wrap">
            <div className="flex items-center gap-1" role="group" aria-label="JARVIS voice mode">
              <button
                type="button"
                onClick={() => handleVoiceModeChange('classic')}
                className={`px-1.5 py-0.5 rounded text-[9px] border ${
                  voiceMode === 'classic'
                    ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                onClick={() => handleVoiceModeChange('live')}
                className={`px-1.5 py-0.5 rounded text-[9px] border ${
                  voiceMode === 'live'
                    ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                Live{live.liveAvailable === false ? ' (n/a)' : ''}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] text-slate-400">Lang:</span>
              <select
                aria-label="JARVIS speech language mode"
                value={langMode}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="bg-[#07090F] border border-[#2C3346] text-cyan-200 px-1.5 py-0.5 rounded text-[9px] focus:border-cyan-400 focus:outline-none"
              >
                {LANGUAGE_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Gemini Live Controls */}
          {voiceMode === 'live' && (
            <div className="px-3 py-2 border-b border-[#1D2230] bg-[#071216] space-y-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ReactiveJarvisOrb state={orbState} getLevel={live.getOutputLevel} size={24} />
                  <span className="text-[9px] text-emerald-200 uppercase tracking-wider">
                    {live.liveState}
                  </span>
                </div>
                <select
                  aria-label="Gemini Live voice"
                  value={liveVoice}
                  onChange={(e) => setLiveVoice(e.target.value)}
                  disabled={live.isLiveActive}
                  className="bg-[#07090F] border border-[#2C3346] text-slate-200 px-1.5 py-0.5 rounded text-[9px]"
                >
                  {LIVE_VOICE_OPTIONS.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.id} ({v.style})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                {!live.isLiveActive ? (
                  <button
                    type="button"
                    onClick={() => live.startLive({ voice: liveVoice })}
                    disabled={live.liveAvailable === false}
                    className="flex-1 px-2 py-1 rounded border border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 disabled:opacity-40 text-[9px] font-semibold"
                  >
                    {live.liveAvailable === false ? 'Live Key Not Configured' : 'Start Live Call'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={live.stopLive}
                    className="flex-1 px-2 py-1 rounded border border-rose-400/70 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30 text-[9px] font-semibold"
                  >
                    Hang Up Live Call
                  </button>
                )}
                <label
                  className="flex items-center gap-1 text-[8px] text-slate-400 cursor-pointer"
                  title="Local RMS barge-in works best with headphones"
                >
                  <input
                    type="checkbox"
                    checked={live.localCutInEnabled}
                    onChange={(e) => live.setLocalCutInEnabled(e.target.checked)}
                    className="accent-emerald-400"
                  />
                  Cut-in
                </label>
              </div>
              {live.liveCaption && (
                <div className="text-[9px] text-slate-200 leading-snug max-h-14 overflow-y-auto">
                  {live.liveCaption}
                </div>
              )}
              {live.liveError && (
                <div className="text-[8px] text-amber-300 leading-snug">{live.liveError}</div>
              )}
            </div>
          )}

          {/* Reused Governed VoiceControlPanel */}
          <div className="overflow-y-auto custom-scrollbar">
            <VoiceControlPanel
              status={agent.status}
              voiceState={agent.voiceState}
              onStartVoice={agent.startVoice}
              onStopVoice={handleStopAndClear}
              onToggleMute={agent.toggleMute}
              onToggleContinuous={agent.toggleContinuous}
              onBargeIn={agent.bargeIn}
              onSetMode={agent.setMode}
              onConfirm={agent.confirmPending}
              onDeny={agent.denyPending}
              onUndo={agent.undo}
              onRunWorkflow={agent.runWorkflow}
            />
          </div>

          {/* Ephemeral RAM-only status line (never saved to Copilot or IndexedDB) */}
          {lastActivity && (
            <div
              role="status"
              aria-live="polite"
              className="px-3 py-1.5 border-t border-[#1D2230] bg-[#0A0F18] text-[9px] space-y-0.5 shrink-0"
            >
              <div className="text-slate-400 truncate">Heard: “{lastActivity.heard}”</div>
              <div className="text-emerald-300 break-words">{lastActivity.status}</div>
            </div>
          )}

          {/* Direct ephemeral command input (no Copilot transcript writes) */}
          <form
            onSubmit={handleCommandSubmit}
            className="p-2 border-t border-[#242938] bg-[#0C1019] flex items-center gap-1.5 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
              placeholder='Try: "analysis kholo" or "load figure eight"'
              aria-label="JARVIS direct command input"
              className="flex-1 min-w-0 bg-[#07090F] border border-[#2C3346] rounded px-2 py-1 text-[10px] text-slate-100 placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!cmdInput.trim()}
              className="px-2 py-1 rounded border border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 disabled:opacity-40 text-[9px] font-semibold"
            >
              Run
            </button>
          </form>

          {/* Privacy disclaimer footer */}
          <div className="px-3 py-1 border-t border-[#1A1F2B] bg-[#07090E] text-[8px] text-slate-500 shrink-0">
            Control only &bull; Not saved to Copilot chat or database &bull; In-RAM session
          </div>
        </div>
      )}
    </>
  );
}
