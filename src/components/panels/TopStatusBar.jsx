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
  workspaceOpen = false,
  qualityTier = 'auto',
  effectiveQuality = 'balanced',
  tvMode = false,
  onToggleDemoMode,
  onToggleAudio,
  onTakeScreenshot,
  onToggleFullscreen,
  onToggleHelp,
  onToggleChat,
  onToggleWorkspace,
  onOpenApiKeyModal,
  onSetQualityTier,
  onToggleTvMode,
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentCamLabel =
    CAMERA_MODES.find((m) => m.key === camMode)?.label || camMode.toUpperCase();

  return (
    <div data-agent-id="top-status-bar" className="absolute top-0 left-0 right-0 flex items-center justify-between pt-[calc(0.45rem+var(--safe-top))] pb-2 pl-[calc(0.75rem+var(--safe-left)+var(--overscan))] pr-[calc(0.75rem+var(--safe-right)+var(--overscan))] bg-[#080d16]/95 backdrop-blur-sm border-b border-slate-400/15 text-xs text-slate-300 z-30 font-mono select-none">
      {/* Title & Status Indicator */}
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
        <span className="tracking-[0.10em] sm:tracking-[0.20em] text-slate-100 font-semibold truncate text-[11px] sm:text-xs">
          <span className="sm:hidden">THREE-BODY</span>
          <span className="hidden sm:inline">THREE-BODY DYNAMICS</span>
        </span>
        <span
          className={`flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[10px] tracking-wider ${
            running
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-500/30 bg-slate-800/40 text-slate-300'
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              running ? 'bg-emerald-400 motion-safe:animate-pulse' : 'bg-slate-400'
            }`}
          />
          <span className="font-medium">
            {running ? 'RUNNING' : 'PAUSED'}
          </span>
        </span>
        {showLagrange && (
          <span className="hidden sm:inline-block px-1.5 py-0.5 border border-sky-400/30 bg-sky-950/40 text-sky-300 text-[9px] font-medium tracking-wider rounded-sm">
            L₁–L₅
          </span>
        )}
      </div>

      {/* Scientific Telemetry Strip & Action Buttons */}
      <div className="hidden md:flex items-center gap-3.5 text-slate-400 text-[10px]">
        <div className="flex items-center gap-2.5 px-2.5 py-0.5 rounded-sm border border-slate-400/15 bg-[#0b1019]/80">
          <span title="Elapsed physical simulation time">
            T<sub className="text-[8px] text-slate-500">sim</sub> <span className="text-slate-100 tabular-nums font-medium">{simTime.toFixed(3)}s</span>
          </span>
          <span className="text-slate-700">|</span>
          <span title="Active gravitational bodies">
            N <span className="text-slate-100 tabular-nums font-medium">3</span>
          </span>
          <span className="text-slate-700">|</span>
          <span title="Active numerical integrator" className="text-sky-300 font-semibold">
            {integrator.toUpperCase()}
          </span>
          <span className="text-slate-700">|</span>
          <span title="Integration timestep">
            Δt <span className="text-slate-100 tabular-nums">{dt.toExponential(1)}</span>
          </span>
          <span className="text-slate-700">|</span>
          <span title="Browser WebGL render frame rate (distinct from physics integration rate)">
            RENDER <span className="text-slate-100 tabular-nums">{fps}</span> FPS
          </span>
        </div>
        <span className="text-slate-400 font-medium tracking-wider hidden lg:inline">{currentCamLabel}</span>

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

        <div className="flex items-center gap-2.5 pl-3 border-l border-white/15">
          {onToggleWorkspace && (
            <button
              type="button"
              onClick={onToggleWorkspace}
              aria-label="Toggle Scientific Workspace Dashboard"
              aria-pressed={workspaceOpen}
              className={`px-2 py-0.5 border text-[10px] tracking-wider transition-colors ${
                workspaceOpen
                  ? 'border-cyan-400/70 text-cyan-200 bg-cyan-400/20'
                  : 'border-white/15 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-200'
              }`}
            >
              WORKSPACE
            </button>
          )}
          {onSetQualityTier && (
            <select
              aria-label="Rendering quality tier"
              title={`Quality: ${qualityTier.toUpperCase()} (Active: ${effectiveQuality.toUpperCase()})`}
              value={qualityTier}
              onChange={(e) => onSetQualityTier(e.target.value)}
              className="bg-black/70 border border-white/15 text-cyan-200 px-1.5 py-0.5 text-[10px] font-mono focus:border-cyan-400 focus:outline-none"
            >
              <option value="auto">AUTO ({effectiveQuality.slice(0, 3).toUpperCase()})</option>
              <option value="low">LOW</option>
              <option value="balanced">BALANCED</option>
              <option value="high">HIGH</option>
            </select>
          )}
          {onToggleTvMode && (
            <button
              type="button"
              onClick={onToggleTvMode}
              title="Toggle 10-foot / TV display scaling"
              aria-label="Toggle TV Mode"
              aria-pressed={tvMode}
              className={`px-1.5 py-0.5 border text-[10px] transition-colors ${
                tvMode
                  ? 'border-cyan-400/60 text-cyan-200 bg-cyan-400/15'
                  : 'border-white/15 text-slate-400 hover:text-cyan-300'
              }`}
            >
              TV
            </button>
          )}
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
              {onToggleWorkspace && (
                <button
                  type="button"
                  onClick={() => { onToggleWorkspace(); setMobileMenuOpen(false); }}
                  className="col-span-2 px-2 py-1.5 border border-cyan-400/40 text-left text-cyan-200 hover:bg-cyan-400/15"
                >
                  ◫ Scientific Workspace
                </button>
              )}
            </div>
            {onSetQualityTier && (
              <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-400">QUALITY ({effectiveQuality.toUpperCase()})</span>
                <select
                  aria-label="Mobile rendering quality tier"
                  value={qualityTier}
                  onChange={(e) => onSetQualityTier(e.target.value)}
                  className="bg-black/80 border border-white/20 text-cyan-200 px-1.5 py-1 text-[10px]"
                >
                  <option value="auto">AUTO</option>
                  <option value="low">LOW</option>
                  <option value="balanced">BALANCED</option>
                  <option value="high">HIGH</option>
                </select>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
