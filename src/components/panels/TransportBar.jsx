import React from 'react';
import { SmallBtn } from '../common/Button.jsx';

export function TransportBar({
  running,
  simTime,
  simBacklog = 0,
  speed,
  analysisOpen,
  onTogglePlay,
  onReset,
  onStepOnce,
  onToggleAnalysis,
}) {
  return (
    <div className="absolute bottom-0 left-0 right-0 z-30 bg-[#040812] border-t-2 border-cyan-400/30 px-3 sm:px-4 py-2 flex items-center gap-2 sm:gap-3 text-xs text-slate-200 font-mono shadow-[0_-4px_20px_rgba(0,0,0,0.6)] select-none">
      <SmallBtn onClick={onReset} label="Reset simulation to initial conditions (R)">
        ⟲
      </SmallBtn>
      <SmallBtn
        onClick={onTogglePlay}
        active={running}
        label={running ? 'Pause simulation (Space)' : 'Play simulation (Space)'}
      >
        {running ? '❚❚' : '▶'}
      </SmallBtn>
      <SmallBtn onClick={onStepOnce} label="Step one frame forward">
        ⏭
      </SmallBtn>
      <SmallBtn onClick={onToggleAnalysis} active={analysisOpen} label="Toggle analysis drawer (A)">
        ANALYSIS
      </SmallBtn>

      {/* Honest Elapsed Simulation Time & Backlog Readout */}
      <div className="flex-1 flex items-center justify-end sm:justify-between px-2 gap-3 min-w-0">
        <span className="hidden md:inline text-[10px] text-slate-400 tracking-wider uppercase truncate">
          {running ? 'INTEGRATING' : 'PAUSED'} · ELAPSED SIMULATION TIME
        </span>
        <div className="flex items-center gap-3 tabular-nums">
          {simBacklog > 1e-3 && (
            <span
              className="text-[10px] text-amber-300 border border-amber-400/40 bg-amber-950/40 px-1.5 py-0.5"
              title="Unprocessed simulation time queued behind per-frame substep budget"
            >
              BACKLOG +{simBacklog.toFixed(3)}s
            </span>
          )}
          <span className="text-slate-200 text-[11px] font-medium">
            T = {simTime.toFixed(3)}s
          </span>
        </div>
      </div>

      <span className="text-cyan-300 font-semibold text-[11px] min-w-[2.5rem] text-right tabular-nums">
        {speed}×
      </span>
    </div>
  );
}
