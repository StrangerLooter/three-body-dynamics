import React, { useState } from 'react';
import { CAMERA_MODES } from '../../constants/cameraModes.js';

export function TopStatusBar({
  simTime,
  running,
  fps,
  dt,
  integrator,
  camMode,
  demoMode,
  showLagrange,
  audioMuted,
  isFullscreen,
  chatOpen,
  onToggleDemoMode,
  onToggleAudio,
  onTakeScreenshot,
  onToggleFullscreen,
  onToggleHelp,
  onToggleChat,
  onOpenApiKeyModal,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentCamLabel =
    CAMERA_MODES.find((m) => m.key === camMode)?.label || camMode.toUpperCase();

  return (
    <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 py-2.5 bg-black/40 backdrop-blur-md border-b border-white/10 text-xs text-slate-300 z-20 font-mono select-none">
      {/* Title & Status Indicator */}
      <div className="flex items-center gap-4">
        <span className="tracking-[0.25em] text-slate-100 font-semibold">THREE-BODY DYNAMICS</span>
        <span className="flex items-center gap-1.5 text-[11px]">
          <span
            className={`w-2 h-2 rounded-full ${
              running ? 'bg-cyan-400 animate-pulse shadow-[0_0_8px_#22d3ee]' : 'bg-slate-500'
            }`}
          />
          <span className={running ? 'text-cyan-300 font-medium' : 'text-slate-400'}>
            {running ? 'RUNNING' : 'PAUSED'}
          </span>
        </span>
        {showLagrange && (
          <span className="hidden sm:inline-block px-1.5 py-0.2 border border-sky-400/40 bg-sky-950/40 text-sky-300 text-[9px] font-semibold tracking-wider rounded-xs">
            L₁-L₅ ACTIVE
          </span>
        )}
      </div>

      {/* Telemetry info & Action Buttons */}
      <div className="hidden md:flex items-center gap-5 text-slate-400 text-[11px]">
        <span>
          T = <span className="text-slate-200 tabular-nums">{simTime.toFixed(3)}s</span>
        </span>
        <span>
          FPS <span className="text-slate-200 tabular-nums">{fps}</span>
        </span>
        <span>
          DT <span className="text-slate-200 tabular-nums">{dt.toExponential(1)}</span>
        </span>
        <span className="text-cyan-300/90 font-medium">{integrator.toUpperCase()}</span>
        <span className="text-violet-300/90 font-medium">{currentCamLabel}</span>

        {!demoMode ? (
          <button
            onClick={onToggleDemoMode}
            className="text-slate-400 hover:text-amber-300 tracking-wider transition-colors"
          >
            DEMO MODE
          </button>
        ) : (
          <button
            onClick={onToggleDemoMode}
            className="text-amber-300 font-semibold tracking-wider hover:text-amber-200 animate-pulse transition-colors"
          >
            EXIT DEMO
          </button>
        )}

        <div className="flex items-center gap-3 pl-3 border-l border-white/15">
          <button
            onClick={onToggleAudio}
            title={audioMuted ? 'Unmute Gravitational Audio (M)' : 'Mute Gravitational Audio (M)'}
            aria-label="Toggle Audio"
            className={`text-sm transition-colors ${
              audioMuted ? 'text-slate-500 hover:text-slate-300' : 'text-cyan-300 hover:text-cyan-200'
            }`}
          >
            {audioMuted ? '🔇' : '🔊'}
          </button>
          <button
            onClick={onTakeScreenshot}
            title="Take high-res screenshot (PNG)"
            aria-label="Take screenshot"
            className="text-slate-400 hover:text-cyan-300 text-sm transition-colors"
          >
            ⌗
          </button>
          <button
            onClick={onToggleFullscreen}
            title="Toggle fullscreen view"
            aria-label="Toggle fullscreen"
            className="text-slate-400 hover:text-cyan-300 text-sm transition-colors"
          >
            {isFullscreen ? '⤡' : '⤢'}
          </button>
          <button
            onClick={onToggleHelp}
            title="Keyboard shortcuts (?)"
            aria-label="Show keyboard shortcuts"
            className="text-slate-400 hover:text-cyan-300 font-bold transition-colors"
          >
            ?
          </button>
          <button
            onClick={onOpenApiKeyModal}
            title="API Key Settings"
            aria-label="API Key Settings"
            className="text-slate-400 hover:text-cyan-300 transition-colors"
          >
            ⚙
          </button>
          <button
            type="button"
            onClick={onToggleChat}
            title="AI Physics Assistant"
            aria-label="Toggle AI assistant"
            aria-pressed={chatOpen}
            className={`transition-colors font-bold ${
              chatOpen ? 'text-cyan-300' : 'text-slate-400 hover:text-cyan-300'
            }`}
          >
            ◈
          </button>
        </div>
      </div>

      {/* Mobile Compact Action Bar + Overflow Menu */}
      <div className="flex md:hidden items-center gap-2 relative">
        <span className="text-[10px] text-slate-300 tabular-nums">
          {simTime.toFixed(1)}s
        </span>
        <button
          type="button"
          onClick={onToggleChat}
          aria-label="Toggle AI assistant"
          aria-pressed={chatOpen}
          className={`px-2 py-1 border text-xs ${
            chatOpen
              ? 'border-cyan-400/60 text-cyan-200 bg-cyan-400/15'
              : 'border-white/15 text-slate-300'
          }`}
        >
          ◈
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="More controls and telemetry"
          aria-expanded={mobileMenuOpen}
          className="px-2 py-1 border border-white/15 text-slate-300 hover:text-cyan-300 text-xs"
        >
          ⋯
        </button>

        {mobileMenuOpen && (
          <div className="absolute right-0 top-full mt-1.5 w-56 bg-[#060d1a]/95 border border-cyan-400/30 p-2.5 shadow-xl z-50 space-y-2 text-[11px]">
            <div className="grid grid-cols-2 gap-1 text-[10px] text-slate-400 border-b border-white/10 pb-2">
              <span>FPS: <strong className="text-slate-200 tabular-nums">{fps}</strong></span>
              <span>DT: <strong className="text-slate-200 tabular-nums">{dt.toExponential(1)}</strong></span>
              <span className="text-cyan-300">{integrator.toUpperCase()}</span>
              <span className="text-violet-300 truncate">{currentCamLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => { onToggleAudio(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-slate-200 hover:border-cyan-400/40"
              >
                {audioMuted ? '🔇 Unmute' : '🔊 Mute'}
              </button>
              <button
                type="button"
                onClick={() => { onTakeScreenshot(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-slate-200 hover:border-cyan-400/40"
              >
                ⌗ Capture
              </button>
              <button
                type="button"
                onClick={() => { onToggleFullscreen(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-slate-200 hover:border-cyan-400/40"
              >
                {isFullscreen ? '⤡ Exit Full' : '⤢ Fullscreen'}
              </button>
              <button
                type="button"
                onClick={() => { onToggleHelp(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-slate-200 hover:border-cyan-400/40"
              >
                ? Shortcuts
              </button>
              <button
                type="button"
                onClick={() => { onOpenApiKeyModal(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-slate-200 hover:border-cyan-400/40"
              >
                ⚙ API Key
              </button>
              <button
                type="button"
                onClick={() => { onToggleDemoMode(); setMobileMenuOpen(false); }}
                className="px-2 py-1.5 border border-white/15 text-left text-amber-300 hover:border-amber-400/40"
              >
                {demoMode ? 'Exit Demo' : 'Demo Mode'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
