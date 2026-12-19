import React from 'react';
import { Section, Row, Telemetry } from '../common/Layout.jsx';
import { SmallBtn } from '../common/Button.jsx';
import { MiniInput } from '../common/Inputs.jsx';
import { BODY_HEX, BODY_NAMES } from '../../constants/bodies.js';

export function RightTelemetryPanel({
  open,
  energy,
  energyError,
  momentumMag,
  angMomentumMag,
  minDist,
  maxDist,
  com,
  pairDist,
  selected,
  masses,
  bodyData,
  jacobi,
  editMode,
  editVals,
  onSelectBody,
  onSetEditMode,
  onEditValChange,
  onApplyEditVals,
  onRevertEditVals,
  onClose,
}) {
  const fmt = (n, d = 4) => (Number.isFinite(n) ? n.toFixed(d) : '—');

  return (
    <div
      data-agent-id="right-telemetry-panel"
      className={`fixed md:absolute z-20 transition-transform duration-300 select-none font-mono
        left-[var(--safe-left)] right-[var(--safe-right)] bottom-[calc(var(--transport-h)+var(--safe-bottom))] max-h-[68vh]
        md:left-auto md:max-h-none md:top-[calc(var(--topbar-h)+var(--safe-top)+var(--overscan))] md:bottom-[calc(var(--transport-h)+var(--safe-bottom)+var(--overscan))] md:right-[calc(var(--safe-right)+var(--overscan))]
        ${open ? 'translate-y-0 md:translate-y-0 md:translate-x-0 pointer-events-auto' : 'translate-y-[110%] md:translate-y-0 md:translate-x-full pointer-events-none'}
      `}
      aria-hidden={!open}
    >
      <div className="w-full md:w-[var(--panel-w)] h-full max-h-[68vh] md:max-h-full overflow-y-auto bg-[#02050c]/90 md:bg-[#02050c]/75 hover:bg-[#02050c]/90 backdrop-blur-md border-t md:border-t-0 md:border-l border-white/15 md:border-white/10 rounded-t-xl md:rounded-none p-3 md:p-2.5 space-y-3 text-xs text-slate-300 custom-scrollbar transition-colors">
        <div className="flex md:hidden items-center justify-between pb-2 border-b border-white/10">
          <span className="text-[11px] font-semibold tracking-widest text-cyan-300">TELEMETRY &amp; INSPECTOR</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close telemetry sheet"
              className="min-w-[44px] min-h-[36px] flex items-center justify-center text-slate-300 hover:text-cyan-300 border border-white/15 rounded px-2"
            >
              ✕
            </button>
          )}
        </div>
        {/* CONSERVATION TELEMETRY */}
        <Section title="TELEMETRY" collapsible defaultOpen={true}>
          <Telemetry label="TOTAL ENERGY" value={fmt(energy.total)} />
          <Telemetry label="KINETIC" value={fmt(energy.KE)} color="text-cyan-300" />
          <Telemetry label="POTENTIAL" value={fmt(energy.PE)} color="text-violet-300" />
          <Telemetry
            label="ERROR"
            value={energyError.toExponential(2)}
            color={energyError > 1e-3 ? 'text-amber-400' : 'text-slate-300'}
          />
          <Telemetry label="|P| MOMENTUM" value={fmt(momentumMag)} />
          <Telemetry label="|L| ANGULAR" value={fmt(angMomentumMag)} />
          <Telemetry label="MIN SEP" value={fmt(minDist, 3)} />
          <Telemetry label="MAX SEP" value={fmt(maxDist, 3)} />
          {jacobi && jacobi.cj != null && (
            <Telemetry
              label={jacobi.isValidCR3BP ? 'JACOBI C_J' : 'JACOBI C_J (EST.)'}
              value={fmt(jacobi.cj, 4)}
              color={jacobi.isValidCR3BP ? 'text-emerald-300' : 'text-amber-300'}
            />
          )}
        </Section>

        {/* PAIRWISE DISTANCES */}
        <Section title="PAIRWISE DISTANCES" collapsible defaultOpen={true}>
          <Telemetry
            label={`${BODY_NAMES[0]} ↔ ${BODY_NAMES[1]}`}
            value={fmt(pairDist.d01, 3)}
            color="text-cyan-300"
          />
          <Telemetry
            label={`${BODY_NAMES[0]} ↔ ${BODY_NAMES[2]}`}
            value={fmt(pairDist.d02, 3)}
            color="text-violet-300"
          />
          <Telemetry
            label={`${BODY_NAMES[1]} ↔ ${BODY_NAMES[2]}`}
            value={fmt(pairDist.d12, 3)}
            color="text-amber-300"
          />
        </Section>

        {/* BODY DATA */}
        <Section title="BODY INSPECTOR" collapsible defaultOpen={true}>
          <div className="flex gap-1 mb-1.5">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                onClick={() => onSelectBody(i)}
                className={`flex-1 px-1 py-0.5 border text-[9px] tracking-wider transition-all ${
                  selected === i
                    ? 'border-white/50 bg-white/10 font-bold'
                    : 'border-white/10 text-slate-500 hover:text-slate-300'
                }`}
                style={selected === i ? { color: BODY_HEX[i] } : {}}
              >
                {BODY_NAMES[i]}
              </button>
            ))}
          </div>
          <Telemetry label="MASS" value={`${masses[selected].toFixed(3)} M`} />
          <Telemetry label="POS X" value={fmt(bodyData.pos[0], 3)} />
          <Telemetry label="POS Y" value={fmt(bodyData.pos[1], 3)} />
          <Telemetry label="POS Z" value={fmt(bodyData.pos[2], 3)} />
          <Telemetry label="SPEED" value={fmt(bodyData.speed, 3)} color="text-cyan-300" />
        </Section>

        {/* CENTER OF MASS */}
        <Section title="CENTER OF MASS" collapsible defaultOpen={false}>
          <Row label="X">
            <span className="text-slate-200 tabular-nums">{fmt(com[0], 4)}</span>
          </Row>
          <Row label="Y">
            <span className="text-slate-200 tabular-nums">{fmt(com[1], 4)}</span>
          </Row>
          <Row label="Z">
            <span className="text-slate-200 tabular-nums">{fmt(com[2], 4)}</span>
          </Row>
        </Section>

        {/* DIRECT COORDINATE EDITOR */}
        <Section title="COORDINATE EDITOR" collapsible defaultOpen={false}>
          <div className="flex gap-1 mb-1.5">
            <button
              onClick={() => onSetEditMode('live')}
              className={`flex-1 px-1 py-0.5 border text-[9px] tracking-wide transition-all ${
                editMode === 'live'
                  ? 'border-cyan-400/70 text-cyan-200 bg-cyan-400/15 font-semibold'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              LIVE STATE
            </button>
            <button
              onClick={() => onSetEditMode('initial')}
              className={`flex-1 px-1 py-0.5 border text-[9px] tracking-wide transition-all ${
                editMode === 'initial'
                  ? 'border-violet-400/70 text-violet-200 bg-violet-400/15 font-semibold'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              INITIAL
            </button>
          </div>
          <div className="space-y-0.5 mb-1.5">
            <div className="text-[9px] text-slate-400">POS (X, Y, Z)</div>
            <div className="grid grid-cols-3 gap-1">
              <MiniInput
                value={editVals.px}
                onChange={(v) => onEditValChange('px', v)}
                width="w-full"
              />
              <MiniInput
                value={editVals.py}
                onChange={(v) => onEditValChange('py', v)}
                width="w-full"
              />
              <MiniInput
                value={editVals.pz}
                onChange={(v) => onEditValChange('pz', v)}
                width="w-full"
              />
            </div>
          </div>
          <div className="space-y-0.5 mb-1.5">
            <div className="text-[9px] text-slate-400">VEL (VX, VY, VZ)</div>
            <div className="grid grid-cols-3 gap-1">
              <MiniInput
                value={editVals.vx}
                onChange={(v) => onEditValChange('vx', v)}
                width="w-full"
              />
              <MiniInput
                value={editVals.vy}
                onChange={(v) => onEditValChange('vy', v)}
                width="w-full"
              />
              <MiniInput
                value={editVals.vz}
                onChange={(v) => onEditValChange('vz', v)}
                width="w-full"
              />
            </div>
          </div>
          <div className="flex gap-1.5">
            <SmallBtn onClick={onApplyEditVals} className="flex-1 text-center py-1">
              APPLY
            </SmallBtn>
            <SmallBtn onClick={onRevertEditVals} className="flex-1 text-center py-1">
              REVERT
            </SmallBtn>
          </div>
        </Section>
      </div>
    </div>
  );
}
