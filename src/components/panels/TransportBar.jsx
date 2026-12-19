import React from 'react';
import { SmallBtn } from '../common/Button.jsx';

export function TransportBar({
  running,
  simTime,
  simBacklog = 0,
  speed,
  analysisOpen,
  panelLeft,
  panelRight,
  onTogglePlay,
  onReset,
  onStepOnce,
  onToggleAnalysis,
  onToggleLeft,
  onToggleRight,
}) {
  return (
    <div data-agent-id="transport-bar" className="absolute bottom-0 left-0 right-0 z-30 bg-[#040812]/95 border-t-2 border-cyan-400/30 pt-1.5 pb-[calc(0.375rem+var(--safe-bottom)+var(--overscan))] pl-[calc(0.5rem+var(--safe-left)+var(--overscan))] pr-[calc(0.5rem+var(--safe-right)+var(--overscan))] text-xs text-slate-200 font-mono shadow-[0_-4px_20px_rgba(0,0,0,0.6)] select-none">
      <div className="max-w-[1800px] mx-auto w-full flex items-center gap-1.5 sm:gap-2.5">
        <SmallBtn onClick={onReset} label="Reset simulation to initial conditions (R)" className="min-h-[38px] sm:min-h-0 min-w-[38px] sm:min-w-0">
          ⟲
        </SmallBtn>
        <SmallBtn
          onClick={onTogglePlay}
          active={running}
          label={running ? 'Pause simulation (Space)' : 'Play simulation (Space)'}
          className="min-h-[38px] sm:min-h-0 min-w-[42px] sm:min-w-0"
        >
          {running ? '❚❚' : '▶'}
        </SmallBtn>
        <SmallBtn onClick={onStepOnce} label="Step one frame forward" className="min-h-[38px] sm:min-h-0 min-w-[38px] sm:min-w-0">
          ⏭
        </SmallBtn>

        {onToggleLeft && (
          <SmallBtn
            onClick={onToggleLeft}
            active={panelLeft}
            label="Toggle simulation controls sheet"
            className="md:hidden min-h-[38px] px-2"
          >
            CTRL
          </SmallBtn>
        )}
        {onToggleRight && (
          <SmallBtn
            onClick={onToggleRight}
            active={panelRight}
            label="Toggle telemetry and inspector sheet"
            className="md:hidden min-h-[38px] px-2"
          >
            DATA
          </SmallBtn>
        )}
        <SmallBtn onClick={onToggleAnalysis} active={analysisOpen} label="Toggle analysis drawer (A)" className="min-h-[38px] sm:min-h-0">
          <span className="sm:hidden">PLOT</span>
          <span className="hidden sm:inline">ANALYSIS</span>
        </SmallBtn>

        {/* Honest Elapsed Simulation Time & Backlog Readout */}
        <div className="flex-1 flex items-center justify-end sm:justify-between px-1 sm:px-2 gap-2 min-w-0">
          <span className="hidden lg:inline text-[10px] text-slate-400 tracking-wider uppercase truncate">
            {running ? 'INTEGRATING' : 'PAUSED'} · ELAPSED SIMULATION TIME
          </span>
          <div className="flex items-center gap-2 tabular-nums">
            {simBacklog > 1e-3 && (
              <span
                className="text-[10px] text-amber-300 border border-amber-400/40 bg-amber-950/40 px-1.5 py-0.5 hidden sm:inline"
                title="Unprocessed simulation time queued behind per-frame substep budget"
              >
                BACKLOG +{simBacklog.toFixed(3)}s
              </span>
            )}
            <span className="text-slate-200 text-[11px] font-medium whitespace-nowrap">
              {simTime.toFixed(1)}<span className="hidden sm:inline">{simTime.toFixed(3).slice(simTime.toFixed(1).length)}</span>s
            </span>
          </div>
        </div>

        <span className="text-cyan-300 font-semibold text-[11px] min-w-[2rem] text-right tabular-nums hidden xs:inline sm:inline">
          {speed}×
        </span>
      </div>
    </div>
  );
}
