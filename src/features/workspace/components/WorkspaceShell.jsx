import React, { useReducer, useEffect, useState } from 'react';
import { BODY_HEX, BODY_NAMES } from '../../../constants/bodies.js';
import { MultiLineChart } from '../../../components/analysis/MultiLineChart.jsx';
import { selectDashboardSnapshot } from '../../dashboard/data/simulationSelectors.js';
import { PANEL_LIST, WORKSPACE_PRESETS } from '../config/panelRegistry.js';
import {
  workspaceReducer,
  loadWorkspaceLayout,
  saveWorkspaceLayout,
} from '../state/workspaceReducer.js';
import { WorkspaceWindow } from './WorkspaceWindow.jsx';
import {
  runIntegratorComparison,
  validationReportToMarkdown,
  runBatchSweep,
  batchSweepToCSV,
  PRESETS,
  SOFTENING_SQ,
} from '../../../physics/index.js';
import { downloadTextFile } from '../../../services/exportService.js';

export function WorkspaceShell({
  open,
  onClose,
  sim,
  ui,
  history,
  events = [],
  onClearEvents,
  onTogglePlay,
  onReset,
  onStepOnce,
  onLoadPreset,
  onSetIntegrator,
  onSetSpeed,
  onToggleFlag,
  onRegisterControl,
}) {
  const [layout, dispatch] = useReducer(workspaceReducer, undefined, () =>
    loadWorkspaceLayout(
      typeof window !== 'undefined' ? { width: window.innerWidth, height: window.innerHeight } : undefined
    )
  );
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [valScenario, setValScenario] = useState('circularKepler');
  const [valReport, setValReport] = useState(null);
  const [batchSeed, setBatchSeed] = useState(1337);
  const [batchRuns, setBatchRuns] = useState(8);
  const [batchResult, setBatchResult] = useState(null);

  useEffect(() => {
    saveWorkspaceLayout(layout);
  }, [layout]);

  const layoutRef = React.useRef(layout);
  layoutRef.current = layout;

  useEffect(() => {
    if (!onRegisterControl) return undefined;
    const api = {
      dispatch: (action) => {
        const vp =
          typeof window !== 'undefined'
            ? { width: window.innerWidth, height: window.innerHeight }
            : { width: 1280, height: 720 };
        const fullAction = { ...action, viewport: action.viewport || vp };
        const nextLayout = workspaceReducer(layoutRef.current, fullAction);
        layoutRef.current = nextLayout;
        saveWorkspaceLayout(nextLayout);
        dispatch(fullAction);
      },
      getLayout: () => layoutRef.current,
    };
    onRegisterControl(api);
    return () => onRegisterControl(null);
  }, [onRegisterControl]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const snap = selectDashboardSnapshot({ sim, ui, history });
  const maxZ = layout.windows.reduce((m, w) => (!w.minimized && w.zIndex > m ? w.zIndex : m), -1);
  const getViewport = () => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  const renderPanelContent = (win) => {
    const H = snap.history;
    if (win.type === 'energy-monitor') {
      return H.t.length < 2 ? (
        <div className="h-full flex items-center justify-center text-slate-500">Run simulation to record energy telemetry.</div>
      ) : (
        <div className="h-full flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-3 text-[10px] tabular-nums">
            <span>E_tot: <strong className="text-slate-100">{snap.telemetry.energy.total.toFixed(4)}</strong></span>
            <span>KE: <strong className="text-cyan-300">{snap.telemetry.energy.KE.toFixed(4)}</strong></span>
            <span>PE: <strong className="text-violet-300">{snap.telemetry.energy.PE.toFixed(4)}</strong></span>
            <span>Rel |ΔE|: <strong className="text-amber-300">{snap.telemetry.energyError.toExponential(2)}</strong></span>
          </div>
          <div className="flex-1 min-h-[140px]">
            <MultiLineChart
              tArr={H.t}
              series={[
                { name: 'Total E', color: '#e2e8f0', values: H.Etot },
                { name: 'KE', color: '#22d3ee', values: H.KE },
                { name: 'PE', color: '#b98cff', values: H.PE },
              ]}
            />
          </div>
        </div>
      );
    }

    if (win.type === 'distances-monitor') {
      return H.t.length < 2 ? (
        <div className="h-full flex items-center justify-center text-slate-500">Run simulation to record pairwise distances.</div>
      ) : (
        <div className="h-full flex flex-col gap-1.5">
          <div className="flex gap-3 text-[10px] tabular-nums">
            <span>Min sep: <strong className="text-cyan-300">{snap.telemetry.minDist.toFixed(3)}</strong></span>
            <span>Max sep: <strong className="text-slate-200">{snap.telemetry.maxDist.toFixed(3)}</strong></span>
          </div>
          <div className="flex-1 min-h-[140px]">
            <MultiLineChart
              tArr={H.t}
              series={[
                { name: `${BODY_NAMES[0]}–${BODY_NAMES[1]}`, color: BODY_HEX[0], values: H.d01 },
                { name: `${BODY_NAMES[0]}–${BODY_NAMES[2]}`, color: BODY_HEX[1], values: H.d02 },
                { name: `${BODY_NAMES[1]}–${BODY_NAMES[2]}`, color: BODY_HEX[2], values: H.d12 },
              ]}
            />
          </div>
        </div>
      );
    }

    if (win.type === 'momentum-monitor') {
      return H.t.length < 2 ? (
        <div className="h-full flex items-center justify-center text-slate-500">Run simulation to record invariants.</div>
      ) : (
        <div className="h-full flex flex-col gap-1.5">
          <div className="flex gap-3 text-[10px] tabular-nums">
            <span>|P|: <strong>{snap.telemetry.momentumMag.toExponential(3)}</strong></span>
            <span>|L|: <strong className="text-cyan-300">{snap.telemetry.angMomentumMag.toFixed(4)}</strong></span>
          </div>
          <div className="flex-1 min-h-[140px]">
            <MultiLineChart
              tArr={H.t}
              series={[
                { name: '|P|', color: '#22d3ee', values: H.momMag },
                { name: '|L|', color: '#b98cff', values: H.angMag },
              ]}
            />
          </div>
        </div>
      );
    }

    if (win.type === 'numerical-diagnostics') {
      return (
        <div className="space-y-1.5 text-[11px] tabular-nums">
          <div className="flex justify-between"><span className="text-slate-400">Status</span><span className={snap.status.running ? 'text-cyan-300' : 'text-slate-300'}>{snap.status.running ? 'RUNNING' : 'PAUSED'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Preset</span><span>{snap.status.presetKey}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Units</span><span>{snap.status.units}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Integrator</span><span className="text-cyan-300">{snap.status.integrator.toUpperCase()}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Stepping</span><span>{snap.status.adaptiveOn ? `Adaptive (${snap.status.adaptiveMethod})` : `Fixed dt=${snap.status.dt.toExponential(2)}`}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Worker Offload</span><span>{snap.status.workerOn ? 'ON' : 'Main Thread'}</span></div>
          <div className="flex justify-between"><span className="text-slate-400">Sim Time / Backlog</span><span>{snap.status.simTime.toFixed(3)}s (+{snap.status.simBacklog.toFixed(3)}s)</span></div>
          {snap.status.warning && <div className="text-amber-300 border border-amber-400/40 bg-amber-950/30 p-1.5 text-[10px]">⚠ {snap.status.warning}</div>}
        </div>
      );
    }

    if (win.type === 'body-inspector') {
      const bd = snap.telemetry.bodyData;
      return (
        <div className="space-y-1.5 text-[11px] tabular-nums">
          <div className="text-cyan-300 font-semibold">Selected: {BODY_NAMES[snap.telemetry.selected] || 'Body 1'}</div>
          <div>Mass: {snap.telemetry.masses[snap.telemetry.selected]?.toFixed(4) ?? '—'}</div>
          <div>Pos: {bd?.pos ? `[${bd.pos.map((v) => v.toFixed(3)).join(', ')}]` : '—'}</div>
          <div>Vel: {bd?.vel ? `[${bd.vel.map((v) => v.toFixed(3)).join(', ')}]` : '—'}</div>
          <div>Speed: {bd?.speed != null ? bd.speed.toFixed(4) : '—'}</div>
        </div>
      );
    }

    if (win.type === 'chaos-monitor') {
      return H.sep.length < 2 ? (
        <div className="h-full flex items-center justify-center text-slate-500">Enable Chaos Lab and run simulation to track twin divergence.</div>
      ) : (
        <div className="h-full flex flex-col gap-1.5">
          <div className="flex gap-3 text-[10px] tabular-nums">
            <span>Sep |A−B|: <strong className="text-amber-300">{snap.telemetry.chaosSep.toExponential(2)}</strong></span>
            <span>Finite-time λ_FT: <strong className="text-cyan-300">{snap.telemetry.chaosLyap.toFixed(4)}</strong></span>
          </div>
          <div className="flex-1 min-h-[140px]">
            <MultiLineChart tArr={H.chaosT} series={[{ name: 'Twin |A−B|', color: '#fbbf24', values: H.sep }]} />
          </div>
        </div>
      );
    }

    if (win.type === 'cr3bp-jacobi') {
      const j = snap.telemetry.jacobi;
      return j && j.cj != null ? (
        <div className="space-y-1.5 text-[11px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-400">CR3BP Validity</span>
            <span className={j.isValidCR3BP ? 'text-emerald-300' : 'text-amber-300'}>
              {j.isValidCR3BP ? 'VALID CR3BP' : 'ESTIMATE ONLY'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Jacobi Constant C_J</span>
            <span className="text-slate-100">{j.cj.toFixed(5)}</span>
          </div>
          {!j.isValidCR3BP && (
            <p className="text-[10px] text-amber-300/90">
              CR3BP approximation unverified for non-circular or non-restricted mass ratios.
            </p>
          )}
        </div>
      ) : (
        <div className="text-slate-500">Jacobi diagnostic unavailable for current configuration.</div>
      );
    }

    if (win.type === 'event-log') {
      return (
        <div className="space-y-1.5">
          <div className="flex justify-between items-center text-[10px]">
            <span className="text-slate-400">{events.length} recorded events</span>
            {onClearEvents && events.length > 0 && (
              <button type="button" onClick={onClearEvents} className="text-slate-400 hover:text-white underline">
                Clear
              </button>
            )}
          </div>
          {events.length === 0 ? (
            <div className="text-slate-500 text-[11px]">No events recorded yet.</div>
          ) : (
            <div className="space-y-1">
              {[...events].reverse().slice(0, 40).map((ev) => (
                <div key={ev.id} className="border border-white/10 bg-black/40 px-2 py-1 text-[10px] flex justify-between gap-2">
                  <span className={ev.severity === 'warning' || ev.severity === 'critical' ? 'text-amber-300' : 'text-cyan-300'}>
                    [{ev.source.toUpperCase()}] {ev.message}
                  </span>
                  <span className="text-slate-500 shrink-0 tabular-nums">t={ev.simulationTime.toFixed(2)}s</span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (win.type === 'validation-lab') {
      return (
        <div className="space-y-2 text-[10px]">
          <div className="flex flex-wrap gap-1.5 items-center justify-between">
            <select
              aria-label="Workspace validation scenario"
              value={valScenario}
              onChange={(e) => setValScenario(e.target.value)}
              className="bg-black border border-white/20 px-1.5 py-1 text-slate-200"
            >
              <option value="circularKepler">Two-Body Circular Kepler</option>
              <option value="figureEight">Figure-8 (T ≈ 6.3259)</option>
              <option value="lagrangeTriangle">Lagrange Triangle</option>
            </select>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setValReport(runIntegratorComparison({ scenarioKey: valScenario, softeningSq: sim?.softeningSq ?? SOFTENING_SQ }))}
                className="px-2 py-1 border border-cyan-400/50 bg-cyan-400/15 text-cyan-200"
              >
                Run Comparison
              </button>
              {valReport && (
                <button
                  type="button"
                  onClick={() => downloadTextFile(validationReportToMarkdown(valReport), `validation-${valReport.scenarioKey}.md`, 'text/markdown')}
                  className="px-2 py-1 border border-white/20 text-slate-200"
                >
                  MD
                </button>
              )}
            </div>
          </div>
          {valReport && (
            <table className="w-full text-left border-collapse tabular-nums">
              <thead>
                <tr className="border-b border-white/15 text-cyan-300">
                  <th className="py-1">Method</th><th className="py-1">Pos Err</th><th className="py-1">Rel |ΔE|</th><th className="py-1">Evals</th>
                </tr>
              </thead>
              <tbody>
                {valReport.rows.map((r) => (
                  <tr key={r.method} className="border-b border-white/5">
                    <td className="py-0.5 text-slate-100">{r.method}</td>
                    <td className="py-0.5">{r.posError.toExponential(2)}</td>
                    <td className="py-0.5">{r.relEnergyError.toExponential(2)}</td>
                    <td className="py-0.5">{r.forceEvaluations}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      );
    }

    if (win.type === 'system-controls') {
      return (
        <div className="space-y-2.5 text-[11px]">
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">ORBIT PRESET</label>
            <select
              value={snap.status.presetKey}
              onChange={(e) => onLoadPreset?.(e.target.value)}
              className="w-full bg-black/80 border border-white/20 px-2 py-1 text-cyan-200"
            >
              {Object.entries(PRESETS).map(([k]) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400 block mb-1">NUMERICAL INTEGRATOR</label>
            <select
              value={snap.status.integrator}
              onChange={(e) => onSetIntegrator?.(e.target.value)}
              className="w-full bg-black/80 border border-white/20 px-2 py-1 text-cyan-200"
            >
              <option value="rk4">RK4 (4th Order)</option>
              <option value="verlet">Velocity Verlet (Symplectic 2nd)</option>
              <option value="yoshida4">Yoshida 4 (Symplectic 4th)</option>
              <option value="euler">Forward Euler (1st Order)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onToggleFlag?.('adaptiveOn')}
              className={`px-2 py-1 border text-[10px] ${snap.status.adaptiveOn ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200' : 'border-white/15 text-slate-300'}`}
            >
              Adaptive DT: {snap.status.adaptiveOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onToggleFlag?.('workerOn')}
              className={`px-2 py-1 border text-[10px] ${snap.status.workerOn ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200' : 'border-white/15 text-slate-300'}`}
            >
              Worker: {snap.status.workerOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onToggleFlag?.('chaosOn')}
              className={`px-2 py-1 border text-[10px] ${snap.telemetry.chaosOn ? 'border-amber-400/60 bg-amber-400/15 text-amber-200' : 'border-white/15 text-slate-300'}`}
            >
              Chaos Lab: {snap.telemetry.chaosOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => onToggleFlag?.('trailsOn')}
              className={`px-2 py-1 border text-[10px] ${ui?.trailsOn ? 'border-cyan-400/60 bg-cyan-400/15 text-cyan-200' : 'border-white/15 text-slate-300'}`}
            >
              Trails: {ui?.trailsOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      );
    }

    if (win.type === 'batch-studio') {
      return (
        <div className="space-y-2 text-[10px]">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <label className="text-slate-400">Seed:</label>
              <input
                type="number"
                value={batchSeed}
                onChange={(e) => setBatchSeed(parseInt(e.target.value, 10) || 1)}
                className="w-16 bg-black border border-white/20 px-1.5 py-0.5 text-slate-200"
              />
              <label className="text-slate-400">Runs:</label>
              <input
                type="number"
                min="2"
                max="32"
                value={batchRuns}
                onChange={(e) => setBatchRuns(parseInt(e.target.value, 10) || 8)}
                className="w-12 bg-black border border-white/20 px-1.5 py-0.5 text-slate-200"
              />
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => {
                  if (!sim?.state) return;
                  setBatchResult(
                    runBatchSweep({
                      baseState: sim.state,
                      masses: sim.masses,
                      G: sim.G,
                      softeningSq: sim.softeningSq ?? SOFTENING_SQ,
                      integrator: sim.integrator,
                      runs: batchRuns,
                      seed: batchSeed,
                    })
                  );
                }}
                className="px-2 py-1 border border-amber-400/50 bg-amber-400/15 text-amber-200"
              >
                Execute Sweep
              </button>
              {batchResult && (
                <button
                  type="button"
                  onClick={() => downloadTextFile(batchSweepToCSV(batchResult), `batch-sweep-${batchResult.seed}.csv`, 'text/csv')}
                  className="px-2 py-1 border border-cyan-400/40 text-cyan-200"
                >
                  CSV
                </button>
              )}
            </div>
          </div>
          {batchResult ? (
            <div className="space-y-1 tabular-nums">
              <div className="text-slate-300">
                Max |ΔE/E₀|: <strong className="text-amber-300">{batchResult.summary.maxDrift.toExponential(2)}</strong> | Mean Div: <strong className="text-cyan-300">{batchResult.summary.meanDivergence.toExponential(3)}</strong>
              </div>
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/15 text-cyan-300">
                    <th className="py-0.5">Run</th><th className="py-0.5">Rel |ΔE|</th><th className="py-0.5">Min Sep</th><th className="py-0.5">Divergence</th>
                  </tr>
                </thead>
                <tbody>
                  {batchResult.runs.slice(0, 8).map((r) => (
                    <tr key={r.run} className="border-b border-white/5 text-slate-300">
                      <td className="py-0.5">#{r.run}</td>
                      <td className="py-0.5">{r.relEnergyDrift.toExponential(2)}</td>
                      <td className="py-0.5">{r.minPairDistance.toFixed(4)}</td>
                      <td className="py-0.5">{r.finalDivergence.toExponential(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-slate-500">Run a deterministic seeded Monte Carlo perturbation sweep around the current state.</div>
          )}
        </div>
      );
    }

    return null;
  };

  return (
    <div
      role="region"
      aria-label="Scientific Workspace Dashboard"
      data-agent-id="workspace-shell"
      className="fixed inset-0 top-[calc(var(--topbar-h)+var(--safe-top))] bottom-[calc(var(--transport-h)+var(--safe-bottom))] z-[35] bg-[#02050c]/92 backdrop-blur-md flex flex-col font-mono select-none"
    >
      {/* OS Top Command Bar */}
      <div className="px-3 py-1.5 border-b border-white/10 bg-[#050b16] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <button
              type="button"
              onClick={() => setCatalogOpen((v) => !v)}
              aria-expanded={catalogOpen}
              className="px-2.5 py-1 border border-cyan-400/60 bg-cyan-400/15 text-cyan-200 text-[11px] font-semibold hover:bg-cyan-400/25 flex items-center gap-1.5"
            >
              <span>⊞</span>
              <span>APPS</span>
            </button>
            {catalogOpen && (
              <div className="absolute left-0 top-full mt-1 w-72 bg-[#071020] border border-cyan-400/40 shadow-2xl p-1.5 z-50 space-y-1 max-h-[65vh] overflow-y-auto custom-scrollbar">
                <div className="px-2 py-1 text-[9px] text-cyan-300/80 uppercase tracking-widest border-b border-white/10">
                  TBD-OS Application Launcher
                </div>
                {PANEL_LIST.map((p) => (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => {
                      dispatch({ type: 'OPEN_PANEL', panelType: p.type });
                      setCatalogOpen(false);
                    }}
                    className="w-full text-left px-2 py-1.5 text-[11px] text-slate-200 hover:bg-cyan-400/15 flex items-center justify-between"
                  >
                    <span>{p.title}</span>
                    <span className="text-[9px] text-slate-400">{p.category}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <span className="text-xs font-semibold tracking-widest text-slate-100 hidden sm:inline">◈ TBD-OS</span>

          {/* Live Kernel Transport Pill */}
          <div className="flex items-center gap-1 border border-white/15 bg-black/50 px-1.5 py-0.5">
            <button
              type="button"
              onClick={onTogglePlay}
              className={`px-1.5 py-0.5 text-[10px] ${snap.status.running ? 'text-cyan-300' : 'text-slate-300 hover:text-white'}`}
              title={snap.status.running ? 'Pause Kernel' : 'Run Kernel'}
            >
              {snap.status.running ? '❚❚' : '▶'}
            </button>
            <button type="button" onClick={onReset} className="px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white" title="Reset Kernel">
              ⟲
            </button>
            <button type="button" onClick={onStepOnce} className="px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-white" title="Step 1 Frame">
              ⏭
            </button>
            <select
              aria-label="OS kernel speed"
              value={ui?.speed || 1}
              onChange={(e) => onSetSpeed?.(parseFloat(e.target.value))}
              className="bg-transparent text-cyan-300 text-[10px] px-1 focus:outline-none"
            >
              {[0.5, 1, 2, 10, 100].map((s) => (
                <option key={s} value={s} className="bg-black">{s}×</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {!isMobile && (
            <>
              <button
                type="button"
                onClick={() => dispatch({ type: 'TILE_WINDOWS', viewport: getViewport() })}
                className="px-2 py-1 border border-white/15 text-[10px] text-slate-300 hover:text-cyan-200"
                title="Auto-tile open windows"
              >
                ▦ Tile
              </button>
              <button
                type="button"
                onClick={() => dispatch({ type: 'CASCADE_WINDOWS', viewport: getViewport() })}
                className="px-2 py-1 border border-white/15 text-[10px] text-slate-300 hover:text-cyan-200"
                title="Cascade open windows"
              >
                ❐ Cascade
              </button>
            </>
          )}
          <select
            aria-label="Dashboard layout preset"
            value={layout.presetKey}
            onChange={(e) => dispatch({ type: 'APPLY_PRESET', presetKey: e.target.value })}
            className="bg-black/80 border border-white/20 text-slate-200 px-2 py-1 text-[10px]"
          >
            {Object.values(WORKSPACE_PRESETS).map((p) => (
              <option key={p.key} value={p.key}>{p.label}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => dispatch({ type: 'RESET_LAYOUT' })}
            className="px-2 py-1 border border-white/15 text-[10px] text-slate-300 hover:text-white"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 border border-cyan-400/50 text-[10px] text-cyan-200 hover:bg-cyan-400/15"
          >
            ← 3D Viewport
          </button>
        </div>
      </div>

      {/* OS Desktop Canvas */}
      <div
        className={`flex-1 min-h-0 relative ${isMobile ? 'overflow-y-auto p-2.5 space-y-2.5' : 'overflow-hidden'}`}
        style={{
          backgroundImage: 'radial-gradient(rgba(34, 211, 238, 0.12) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        {layout.windows.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
            <span>No active OS windows. Open an app from ⊞ APPS or restore defaults.</span>
            <button
              type="button"
              onClick={() => dispatch({ type: 'RESET_LAYOUT' })}
              className="px-3 py-1.5 border border-cyan-400/50 text-cyan-200"
            >
              Restore Default Desktop
            </button>
          </div>
        ) : (
          layout.windows.map((win) => (
            <WorkspaceWindow
              key={win.id}
              win={win}
              isMobile={isMobile}
              isFocused={!win.minimized && win.zIndex === maxZ}
              onFocus={(id) => dispatch({ type: 'FOCUS_WINDOW', id })}
              onMinimize={(id) => dispatch({ type: 'MINIMIZE_WINDOW', id })}
              onToggleMaximize={(id) => dispatch({ type: 'TOGGLE_MAXIMIZE_WINDOW', id })}
              onTogglePin={(id) => dispatch({ type: 'TOGGLE_PIN_WINDOW', id })}
              onClose={(id) => dispatch({ type: 'CLOSE_WINDOW', id })}
              onMove={(id, position, viewport) => dispatch({ type: 'MOVE_WINDOW', id, position, viewport })}
              onResize={(id, size, viewport) => dispatch({ type: 'RESIZE_WINDOW', id, size, viewport })}
            >
              {renderPanelContent(win)}
            </WorkspaceWindow>
          ))
        )}
      </div>

      {/* OS Taskbar / Window Switcher */}
      <div className="px-3 py-1.5 border-t border-white/10 bg-[#040914] flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0">
        <span className="text-[9px] text-slate-500 uppercase tracking-wider mr-1 shrink-0">TASKS:</span>
        {layout.windows.map((w) => {
          const active = !w.minimized && w.zIndex === maxZ;
          return (
            <button
              key={w.id}
              type="button"
              onClick={() =>
                w.minimized
                  ? dispatch({ type: 'RESTORE_WINDOW', id: w.id })
                  : active
                  ? dispatch({ type: 'MINIMIZE_WINDOW', id: w.id })
                  : dispatch({ type: 'FOCUS_WINDOW', id: w.id })
              }
              className={`px-2.5 py-1 border text-[10px] whitespace-nowrap transition-colors ${
                w.minimized
                  ? 'border-white/10 bg-black/40 text-slate-500 hover:text-slate-200'
                  : active
                  ? 'border-cyan-400/70 bg-cyan-400/15 text-cyan-200 border-b-2'
                  : 'border-white/20 bg-white/5 text-slate-300 hover:border-cyan-400/40'
              }`}
            >
              {w.minimized ? '◱ ' : '■ '}{w.title}
            </button>
          );
        })}
      </div>
    </div>
  );
}
