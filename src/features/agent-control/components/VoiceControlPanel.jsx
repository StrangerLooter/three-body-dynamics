import React, { useState } from 'react';
import { EXECUTION_MODES } from '../core/policyEngine.js';
import { WORKFLOW_RECIPES } from '../planner/workflows.js';
import { listTools } from '../tools/toolRegistry.js';

const STATE_BADGE_STYLES = {
  OFF: 'text-slate-400 border-slate-600/40 bg-slate-900/50',
  IDLE: 'text-slate-300 border-white/15 bg-white/5',
  LISTENING: 'text-cyan-200 border-cyan-400/60 bg-cyan-500/15',
  TRANSCRIBING: 'text-cyan-300 border-cyan-300/60 bg-cyan-500/20',
  UNDERSTANDING: 'text-sky-200 border-sky-400/60 bg-sky-500/15',
  PLANNING: 'text-indigo-200 border-indigo-400/60 bg-indigo-500/15',
  WAITING_FOR_CONFIRMATION: 'text-amber-200 border-amber-400/70 bg-amber-500/20',
  EXECUTING: 'text-emerald-200 border-emerald-400/60 bg-emerald-500/15',
  VERIFYING: 'text-emerald-300 border-emerald-300/60 bg-emerald-500/20',
  SPEAKING: 'text-violet-200 border-violet-400/60 bg-violet-500/15',
  INTERRUPTED: 'text-amber-300 border-amber-400/60 bg-amber-500/15',
  PAUSED: 'text-slate-300 border-slate-500/40 bg-slate-800/40',
  ERROR: 'text-red-200 border-red-400/60 bg-red-950/40',
};

const RECEIPT_COLORS = {
  verified: 'text-emerald-300 border-emerald-500/30 bg-emerald-950/20',
  needs_confirmation: 'text-amber-300 border-amber-500/40 bg-amber-950/25',
  failed: 'text-red-300 border-red-500/35 bg-red-950/25',
  blocked: 'text-amber-200 border-amber-500/30 bg-amber-950/20',
  cancelled: 'text-slate-300 border-white/15 bg-white/5',
  unsupported: 'text-slate-300 border-white/15 bg-white/5',
  info: 'text-cyan-200 border-cyan-500/30 bg-cyan-950/20',
};

export function VoiceControlPanel({
  status,
  voiceState,
  onStartVoice,
  onStopVoice,
  onToggleMute,
  onToggleContinuous,
  onBargeIn,
  onSetMode,
  onConfirm,
  onDeny,
  onUndo,
  onRunWorkflow,
}) {
  const [diagOpen, setDiagOpen] = useState(false);
  const [workflowsOpen, setWorkflowsOpen] = useState(false);

  if (!status) return null;
  const badgeStyle = STATE_BADGE_STYLES[status.state] || STATE_BADGE_STYLES.IDLE;
  const isActive = Boolean(voiceState?.active);
  const isSpeaking = status.state === 'SPEAKING';

  return (
    <div
      className="border-b border-[#24242E] bg-[#0B0D14] px-3 py-2 space-y-2 text-[10px] font-mono shrink-0"
      role="region"
      aria-label="JARVIS Voice Control Engine"
    >
      {/* Top Status Row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              isActive
                ? voiceState?.muted
                  ? 'bg-slate-500'
                  : 'bg-cyan-400 shadow-[0_0_10px_#22d3ee] motion-safe:animate-pulse'
                : 'bg-slate-600'
            }`}
            aria-hidden="true"
          />
          <span className="text-[#E5E7EB] font-semibold tracking-wider">JARVIS</span>
          <span className={`px-1.5 py-0.5 rounded border text-[9px] uppercase tracking-wider ${badgeStyle}`}>
            {status.state.replace(/_/g, ' ')}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <select
            aria-label="Agent execution mode"
            value={status.mode}
            onChange={(e) => onSetMode?.(e.target.value)}
            className="bg-[#08090F] border border-[#2C2C38] text-cyan-200 px-1.5 py-0.5 text-[9px] rounded focus:border-cyan-400 focus:outline-none"
          >
            <option value={EXECUTION_MODES.OBSERVE}>OBSERVE</option>
            <option value={EXECUTION_MODES.GUIDED}>GUIDED</option>
            <option value={EXECUTION_MODES.ASSIST}>ASSIST</option>
            <option value={EXECUTION_MODES.FAST}>FAST</option>
          </select>

          {!isActive ? (
            <button
              type="button"
              onClick={() => onStartVoice?.({ continuousMode: true })}
              className="px-2 py-0.5 rounded border border-cyan-400/60 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 font-semibold"
            >
              Start Voice
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={Boolean(voiceState?.muted)}
                className={`px-1.5 py-0.5 rounded border ${
                  voiceState?.muted
                    ? 'border-amber-400/60 text-amber-300 bg-amber-500/10'
                    : 'border-white/20 text-slate-200 hover:border-cyan-400/50'
                }`}
              >
                {voiceState?.muted ? 'Unmute' : 'Mute'}
              </button>
              <button
                type="button"
                onClick={onStopVoice}
                className="px-2 py-0.5 rounded border border-red-400/60 bg-red-500/20 text-red-200 hover:bg-red-500/30 font-semibold"
              >
                Stop
              </button>
            </>
          )}
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex items-center justify-between gap-2 text-[9px] text-slate-400 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(voiceState?.continuous)}
              onChange={(e) => onToggleContinuous?.(e.target.checked)}
              className="accent-cyan-400"
            />
            <span>Continuous</span>
          </label>
          {(isSpeaking || isActive) && (
            <button
              type="button"
              onClick={onBargeIn}
              className="px-1.5 py-0.5 rounded border border-amber-400/40 text-amber-300 hover:bg-amber-500/10"
            >
              Take Control
            </button>
          )}
          {status.undoCount > 0 && (
            <button
              type="button"
              onClick={onUndo}
              title={status.lastUndoLabel || 'Undo last agent action'}
              className="px-1.5 py-0.5 rounded border border-white/15 text-slate-200 hover:border-cyan-400/50"
            >
              ↶ Undo ({status.undoCount})
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWorkflowsOpen((v) => !v)}
            className="text-[#C7A46A] hover:underline"
          >
            Workflows
          </button>
          <button
            type="button"
            onClick={() => setDiagOpen((v) => !v)}
            className="text-slate-400 hover:text-white"
          >
            {diagOpen ? 'Hide diag' : 'Diag'}
          </button>
        </div>
      </div>

      {/* Live Transcript / Error */}
      {(voiceState?.partialText || voiceState?.errorMsg) && (
        <div
          role="status"
          aria-live="polite"
          className={`px-2 py-1 rounded border text-[10px] ${
            voiceState.errorMsg
              ? 'border-amber-400/50 bg-amber-950/30 text-amber-200'
              : 'border-cyan-400/40 bg-cyan-950/20 text-cyan-200'
          }`}
        >
          {voiceState.errorMsg
            ? voiceState.errorMsg
            : `Listening: "${voiceState.partialText}"`}
        </div>
      )}

      {/* Bound Confirmation Dialog */}
      {status.pendingConfirmation && (
        <div
          role="alertdialog"
          aria-label="Confirm agent action"
          className="p-2 rounded border border-amber-400/70 bg-amber-950/35 space-y-1.5"
        >
          <div className="text-[10px] text-amber-200 font-semibold">
            Confirmation Required (rev {status.pendingConfirmation.expectedRevision})
          </div>
          <div className="text-[9px] text-amber-100/90 break-words">
            {status.pendingConfirmation.summary}
          </div>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onConfirm?.(status.pendingConfirmation.confirmationId)}
              className="px-2.5 py-0.5 rounded border border-emerald-400/70 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30 font-semibold"
            >
              Confirm
            </button>
            <button
              type="button"
              onClick={() => onDeny?.(status.pendingConfirmation.confirmationId)}
              className="px-2.5 py-0.5 rounded border border-white/25 text-slate-200 hover:bg-white/10"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Quick Declarative Workflows */}
      {workflowsOpen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 border-t border-white/10">
          {WORKFLOW_RECIPES.map((wf) => (
            <button
              key={wf.id}
              type="button"
              onClick={() => {
                setWorkflowsOpen(false);
                onRunWorkflow?.(wf);
              }}
              className="text-left px-2 py-1 rounded border border-white/10 bg-black/40 hover:border-cyan-400/50 text-slate-200"
              title={wf.description}
            >
              ▸ {wf.title}
            </button>
          ))}
        </div>
      )}

      {/* Compact Action Receipts Feed */}
      {status.receipts?.length > 0 && (
        <div className="space-y-1 max-h-24 overflow-y-auto custom-scrollbar pt-1 border-t border-white/10">
          {status.receipts.slice(0, 4).map((r) => (
            <div
              key={r.id}
              className={`px-2 py-0.5 rounded border text-[9px] flex items-center justify-between gap-2 ${
                RECEIPT_COLORS[r.status] || RECEIPT_COLORS.info
              }`}
            >
              <span className="truncate">
                <strong className="uppercase mr-1">{r.status}</strong>
                {r.summary}
              </span>
              {r.durationMs != null && (
                <span className="text-[8px] opacity-75 shrink-0 tabular-nums">{r.durationMs}ms</span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Developer Diagnostics (no secrets, no raw audio) */}
      {diagOpen && (
        <div className="p-2 rounded border border-white/10 bg-black/50 text-[9px] text-slate-300 space-y-0.5 tabular-nums">
          <div>Rev: {status.revision} | Tools: {listTools().length} | Task: {status.currentTaskId || 'none'}</div>
          <div>
            Timing: plan={status.lastTimings?.intentPlanMs ?? '—'}ms · exec={status.lastTimings?.executeMs ?? '—'}ms · verify={status.lastTimings?.verifyMs ?? '—'}ms
          </div>
          <div>Cancel reason: {status.lastCancelReason || 'none'} | STT cloud fallback: {voiceState?.sttMayUseCloud ? 'possible' : 'no'}</div>
          <div className="text-slate-500 leading-tight pt-0.5">
            Privacy: Local Kokoro-82M TTS; browser SpeechRecognition may use vendor cloud. Zero raw audio logged.
          </div>
        </div>
      )}
    </div>
  );
}
