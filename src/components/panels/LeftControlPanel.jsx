import React from 'react';
import { Section, Row, Telemetry } from '../common/Layout.jsx';
import { SmallBtn, PresetBtn } from '../common/Button.jsx';
import { ToggleRow } from '../common/Toggle.jsx';
import { MiniInput, RangeSlider } from '../common/Inputs.jsx';
import { CAMERA_MODES } from '../../constants/cameraModes.js';
import { BODY_HEX, BODY_NAMES } from '../../constants/bodies.js';

export function LeftControlPanel({
  open,
  running,
  speed,
  integrator,
  G,
  adaptiveOn,
  adaptiveMethod,
  workerOn,
  dtMin,
  dtMax,
  tolerance,
  camMode,
  trailsOn,
  showVectors,
  showCOM,
  showGrid,
  showAxes,
  showLabels,
  showSpacetime,
  showAtmosphere,
  showLagrange,
  audioMuted,
  fieldMode,
  presetKey,
  chaosOn,
  epsilon,
  perturbTarget,
  perturbType,
  chaosInitialSep,
  chaosSep,
  chaosMaxSep,
  chaosLyap,
  ftleTrailsOn,
  timeReversed,
  masses,
  onTogglePlay,
  onReset,
  onStepOnce,
  onFlipVelocities,
  onSetSpeed,
  onSetIntegrator,
  onToggleAdaptive,
  onSetAdaptiveParam,
  onSetCamMode,
  onResetCamera,
  onToggleVisualFlag,
  onClearTrails,
  onToggleAudio,
  onSetFieldMode,
  onLoadPreset,
  onSetChaosParam,
  onEnableChaos,
  onDisableChaos,
  onSetMass,
  onClose,
}) {
  return (
    <div
      data-agent-id="left-control-panel"
      className={`fixed md:absolute z-20 transition-transform duration-300 select-none font-mono
        left-[var(--safe-left)] right-[var(--safe-right)] bottom-[calc(var(--transport-h)+var(--safe-bottom))] max-h-[68vh]
        md:right-auto md:max-h-none md:top-[calc(var(--topbar-h)+var(--safe-top)+var(--overscan))] md:bottom-[calc(var(--transport-h)+var(--safe-bottom)+var(--overscan))] md:left-[calc(var(--safe-left)+var(--overscan))]
        ${open ? 'translate-y-0 md:translate-y-0 md:translate-x-0 pointer-events-auto' : 'translate-y-[110%] md:translate-y-0 md:-translate-x-full pointer-events-none'}
      `}
      aria-hidden={!open}
    >
      <div className="w-full md:w-[var(--panel-w)] h-full max-h-[68vh] md:max-h-full overflow-y-auto bg-[#02050c]/90 md:bg-[#02050c]/75 hover:bg-[#02050c]/90 backdrop-blur-md border-t md:border-t-0 md:border-r border-white/15 md:border-white/10 rounded-t-xl md:rounded-none p-3 md:p-2.5 space-y-3 text-xs text-slate-300 custom-scrollbar transition-colors">
        <div className="flex md:hidden items-center justify-between pb-2 border-b border-white/10">
          <span className="text-[11px] font-semibold tracking-widest text-cyan-300">SIMULATION CONTROLS</span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close controls sheet"
              className="min-w-[44px] min-h-[36px] flex items-center justify-center text-slate-300 hover:text-cyan-300 border border-white/15 rounded px-2"
            >
              ✕
            </button>
          )}
        </div>
        {/* SIMULATION */}
        <Section title="SIMULATION" collapsible defaultOpen={true}>
          <div className="flex gap-1">
            <SmallBtn onClick={onTogglePlay} active={running} className="flex-1 text-center py-1">
              {running ? 'PAUSE' : 'PLAY'}
            </SmallBtn>
            <SmallBtn onClick={onReset} className="flex-1 text-center py-1">
              RESET
            </SmallBtn>
            <SmallBtn onClick={onStepOnce} className="flex-1 text-center py-1">
              STEP
            </SmallBtn>
          </div>
          <Row label="SPEED">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-20 focus:border-cyan-400 focus:outline-none"
              value={speed}
              onChange={(e) => onSetSpeed(parseFloat(e.target.value))}
            >
              {[0.1, 0.25, 0.5, 1, 2, 10, 100].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </Row>
          <ToggleRow label="AUDIO (M)" value={!audioMuted} onChange={onToggleAudio} />
        </Section>

        {/* VISUALS & SHADERS */}
        <Section title="VISUALS & FABRIC" collapsible defaultOpen={true}>
          <ToggleRow
            label="POTENTIAL RELIEF (SPACEGRID)"
            value={showSpacetime}
            onChange={() => onToggleVisualFlag('showSpacetime')}
          />
          {showSpacetime && (
            <div className="text-[9px] text-cyan-300/80 leading-tight pb-1">
              Newtonian scalar potential relief Φ(r) = −G ∑ mᵢ / √(r² + ε²) mapped via bounded tanh scale; not literal spacetime curvature.
            </div>
          )}
          <ToggleRow
            label="TRAJECTORY TRAILS (T)"
            value={trailsOn}
            onChange={() => onToggleVisualFlag('trailsOn')}
          />
          {trailsOn && (
            <div className="bg-black/50 border border-cyan-500/20 rounded p-1.5 my-1 font-mono text-[9px]">
              <div className="flex items-center justify-between text-slate-300 mb-1">
                <span className="text-[8px] text-cyan-300/90 font-semibold tracking-wider">3D HISTORICAL PATHS</span>
                {onClearTrails && (
                  <button
                    onClick={onClearTrails}
                    type="button"
                    title="Reset recorded historical path points"
                    className="text-[8px] px-1.5 py-0.5 border border-white/20 hover:border-cyan-400 text-slate-400 hover:text-cyan-200 rounded transition-colors cursor-pointer"
                  >
                    CLEAR
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1 text-[8px] font-medium tracking-wide">
                <span className="flex items-center gap-1 text-[#ffbe40]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ffbe40] inline-block shadow-[0_0_5px_#ffbe40]" />
                  BODY 1
                </span>
                <span className="flex items-center gap-1 text-[#48c0ff]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#48c0ff] inline-block shadow-[0_0_5px_#48c0ff]" />
                  BODY 2
                </span>
                <span className="flex items-center gap-1 text-[#ff5733]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#ff5733] inline-block shadow-[0_0_5px_#ff5733]" />
                  BODY 3
                </span>
              </div>
            </div>
          )}
          <ToggleRow
            label="VECTORS (V)"
            value={showVectors}
            onChange={() => onToggleVisualFlag('showVectors')}
          />
          <ToggleRow
            label="LAGRANGE (L)"
            value={showLagrange}
            onChange={() => onToggleVisualFlag('showLagrange')}
          />
          <ToggleRow
            label="CENTER OF MASS"
            value={showCOM}
            onChange={() => onToggleVisualFlag('showCOM')}
          />
          <ToggleRow
            label="GRID"
            value={showGrid}
            onChange={() => onToggleVisualFlag('showGrid')}
          />
          <ToggleRow label="AXES" value={showAxes} onChange={() => onToggleVisualFlag('showAxes')} />
          <ToggleRow label="LABELS" value={showLabels} onChange={() => onToggleVisualFlag('showLabels')} />
        </Section>

        {/* PRESETS */}
        <div data-agent-id="preset-selector">
        <Section title="ORBIT PRESETS" collapsible defaultOpen={true}>
          <div className="grid grid-cols-1 gap-1">
            <PresetBtn
              active={presetKey === 'solarSystem'}
              onClick={() => onLoadPreset('solarSystem')}
            >
              ☀️ NORMALIZED ANALOGUE (G=1)
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'solarSystemJPL'}
              onClick={() => onLoadPreset('solarSystemJPL')}
            >
              🛰️ SOLAR SYSTEM (JPL J2000.0)
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'sunEarthJupiter'}
              onClick={() => onLoadPreset('sunEarthJupiter')}
            >
              🌍 SUN–EARTH–JUPITER (AU/yr)
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'figureEight'}
              onClick={() => onLoadPreset('figureEight')}
            >
              FIGURE-8 ORBIT
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'lagrangeTriangle'}
              onClick={() => onLoadPreset('lagrangeTriangle')}
            >
              🔺 LAGRANGE EQUILATERAL
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'hierarchical'}
              onClick={() => onLoadPreset('hierarchical')}
            >
              HIERARCHICAL TRIPLE
            </PresetBtn>
            <PresetBtn active={presetKey === 'chaos'} onClick={() => onLoadPreset('chaos')}>
              EQUAL-MASS CHAOS
            </PresetBtn>
            <PresetBtn
              active={presetKey === 'restricted'}
              onClick={() => onLoadPreset('restricted')}
            >
              RESTRICTED THREE-BODY
            </PresetBtn>
          </div>
        </Section>
        </div>

        {/* PHYSICS */}
        <div data-agent-id="integrator-select">
        <Section title="PHYSICS ENGINE" collapsible defaultOpen={false}>
          <Row label="INTEGRATOR">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-22 focus:border-cyan-400 focus:outline-none"
              value={integrator}
              onChange={(e) => onSetIntegrator(e.target.value)}
            >
              <option value="rk4">RK4</option>
              <option value="verlet">VERLET</option>
              <option value="yoshida4">YOSHIDA 4</option>
              <option value="euler">EULER</option>
            </select>
          </Row>
          <Row label="G CONSTANT">
            <span className="text-cyan-200">{Number(G).toFixed(2)}</span>
          </Row>
          <ToggleRow label="WEB WORKER OFFLOAD" value={!!workerOn} onChange={() => onToggleVisualFlag('workerOn')} />
          <ToggleRow label="ADAPTIVE DT" value={adaptiveOn} onChange={onToggleAdaptive} />
          {adaptiveOn && (
            <div className="pl-1.5 space-y-1 border-l border-cyan-400/30 ml-1 mt-1">
              <Row label="METHOD">
                <select
                  aria-label="Adaptive integration method"
                  className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-24 focus:border-cyan-400 focus:outline-none"
                  value={adaptiveMethod || 'dopri45'}
                  onChange={(e) => onSetAdaptiveParam('adaptiveMethod', e.target.value)}
                >
                  <option value="dopri45">DOPRI45 (5(4))</option>
                  <option value="stepDoubling">RK4 DOUBLING</option>
                </select>
              </Row>
              <Row label="MIN DT">
                <MiniInput
                  value={dtMin}
                  onChange={(v) => onSetAdaptiveParam('dtMin', parseFloat(v) || 0.0001)}
                />
              </Row>
              <Row label="MAX DT">
                <MiniInput
                  value={dtMax}
                  onChange={(v) => onSetAdaptiveParam('dtMax', parseFloat(v) || 0.01)}
                />
              </Row>
              <Row label="TOLERANCE">
                <MiniInput
                  value={tolerance}
                  onChange={(v) => onSetAdaptiveParam('tolerance', parseFloat(v) || 1e-6)}
                />
              </Row>
            </div>
          )}
        </Section>
        </div>

        {/* CAMERA */}
        <Section title="CAMERA MODES" collapsible defaultOpen={false}>
          <Row label="MODE">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-32 focus:border-cyan-400 focus:outline-none"
              value={camMode}
              onChange={(e) => onSetCamMode(e.target.value)}
            >
              {CAMERA_MODES.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </Row>
          <SmallBtn onClick={onResetCamera} className="w-full text-center mt-1 py-1">
            RESET CAMERA
          </SmallBtn>
        </Section>

        {/* GRAVITATIONAL FIELD */}
        <Section title="FIELD VECTOR SAMPLING" collapsible defaultOpen={false}>
          <Row label="MODE">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-28 focus:border-cyan-400 focus:outline-none"
              value={fieldMode}
              onChange={(e) => onSetFieldMode(e.target.value)}
            >
              <option value="off">OFF</option>
              <option value="lines">FIELD LINES</option>
              <option value="vectors">VECTOR FIELD</option>
              <option value="particles">PARTICLE FLOW</option>
              <option value="potential">POTENTIAL CONTOURS</option>
            </select>
          </Row>
        </Section>

        {/* CHAOS LAB */}
        <div data-agent-id="chaos-lab-section">
        <Section title="CHAOS LAB" collapsible defaultOpen={false}>
          <Row label="EPSILON">
            <MiniInput
              value={epsilon}
              onChange={(v) => onSetChaosParam('epsilon', parseFloat(v) || 1e-6)}
            />
          </Row>
          <Row label="PERTURB">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-26 focus:border-cyan-400 focus:outline-none"
              value={perturbTarget}
              onChange={(e) => onSetChaosParam('perturbTarget', e.target.value)}
            >
              <option value="all">ALL BODIES</option>
              <option value="0">BODY 01</option>
              <option value="1">BODY 02</option>
              <option value="2">BODY 03</option>
            </select>
          </Row>
          <Row label="TYPE">
            <select
              className="bg-black/80 border border-white/15 text-cyan-200 px-1 py-0.5 text-[10px] font-mono w-26 focus:border-cyan-400 focus:outline-none"
              value={perturbType}
              onChange={(e) => onSetChaosParam('perturbType', e.target.value)}
            >
              <option value="position">POSITION</option>
              <option value="velocity">VELOCITY</option>
              <option value="both">BOTH</option>
            </select>
          </Row>
          <div className="flex gap-1 pt-1">
            {!chaosOn ? (
              <SmallBtn onClick={onEnableChaos} className="w-full text-center py-1">
                ENABLE LAB
              </SmallBtn>
            ) : (
              <>
                <SmallBtn onClick={onEnableChaos} className="flex-1 text-center py-1">
                  RESET TWIN
                </SmallBtn>
                <SmallBtn onClick={onDisableChaos} active className="flex-1 text-center py-1">
                  DISABLE
                </SmallBtn>
              </>
            )}
          </div>
          {chaosOn && (
            <div className="pt-1.5 mt-1 space-y-1 border-t border-white/10 text-[10px]">
              <Telemetry
                label="INIT SEP"
                value={chaosInitialSep > 0 ? chaosInitialSep.toExponential(2) : '—'}
              />
              <Telemetry
                label="CURR SEP"
                value={chaosSep > 0 ? chaosSep.toExponential(2) : '—'}
                color="text-amber-300"
              />
              <Telemetry
                label="MAX SEP"
                value={chaosMaxSep > 0 ? chaosMaxSep.toExponential(2) : '—'}
              />
              <Telemetry
                label="λ_FT (DIVERGENCE)"
                value={chaosLyap != null ? chaosLyap.toExponential(2) : '—'}
                color="text-violet-300"
              />
              <ToggleRow
                label="FTLE TRAILS (BLUE→RED)"
                value={!!ftleTrailsOn}
                onChange={() => onToggleVisualFlag('ftleTrailsOn')}
              />
            </div>
          )}
          {onFlipVelocities && (
            <div className="pt-1.5 mt-1 border-t border-white/10 space-y-1">
              <SmallBtn
                onClick={onFlipVelocities}
                active={!!timeReversed}
                label="Flip all velocities (v -> -v) for time-reversal test"
                className="w-full"
              >
                {timeReversed ? '⟲ REVERSED (v → −v)' : '⇄ FLIP VELOCITIES (v → −v)'}
              </SmallBtn>
              <div className="text-[9px] text-slate-400 leading-tight">
                Verlet &amp; Yoshida4 are time-reversible/symplectic; RK4/Euler show irreversible drift.
              </div>
            </div>
          )}
        </Section>
        </div>

        {/* BODY MASS */}
        <div data-agent-id="body-masses-section">
        <Section title="BODY MASSES" collapsible defaultOpen={false}>
          {[0, 1, 2].map((i) => (
            <div key={i} className="mb-1.5">
              <div className="flex items-center justify-between mb-0.5">
                <span style={{ color: BODY_HEX[i] }} className="font-medium text-[10px]">
                  {BODY_NAMES[i]}
                </span>
                <span className="text-cyan-200 tabular-nums text-[10px]">
                  {masses[i] < 0.01 ? masses[i].toExponential(1) : masses[i].toFixed(2)} M
                </span>
              </div>
              <RangeSlider
                min="0.05"
                max="3"
                step="0.05"
                value={masses[i]}
                onChange={(v) => onSetMass(i, v)}
                className="w-full"
              />
            </div>
          ))}
        </Section>
        </div>
      </div>
    </div>
  );
}
