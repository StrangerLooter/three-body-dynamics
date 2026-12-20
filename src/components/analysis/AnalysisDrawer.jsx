import React, { useState } from 'react';
import { BODY_HEX, BODY_NAMES } from '../../constants/bodies.js';
import { MultiLineChart } from './MultiLineChart.jsx';
import {
  SOFTENING_SQ,
  toJacobiCoordinates,
  computeTangentLyapunov,
  verifyCentralConfiguration,
  runBatchSweepAsync,
  batchSweepToCSV,
  runIntegratorComparison,
  validationReportToMarkdown,
  vLen,
} from '../../physics/index.js';
import { downloadTextFile } from '../../services/exportService.js';

export const ANALYSIS_TABS = [
  { key: 'energy', label: 'ENERGY' },
  { key: 'phasespace', label: 'PHASE SPACE (x vs vx)' },
  { key: 'poincare', label: 'POINCARÉ (y=0)' },
  { key: 'momentum', label: 'MOMENTUM' },
  { key: 'angular', label: 'ANGULAR MOMENTUM' },
  { key: 'distances', label: 'DISTANCES' },
  { key: 'error', label: 'NUMERICAL ERROR' },
  { key: 'chaos', label: 'CHAOS LAB' },
  { key: 'research', label: 'RESEARCH & BATCH' },
  { key: 'validation', label: 'VALIDATION LAB' },
];

export function AnalysisDrawer({
  open,
  tab,
  onTab,
  history,
  simState,
  onExportCSV,
  onExportJSON,
  onCopyShareUrl,
  onImportJSON,
  onClose,
}) {
  const fileInputRef = React.useRef(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [mleResult, setMleResult] = useState(null);
  const [mleError, setMleError] = useState(null);
  const [sweepResult, setSweepResult] = useState(null);
  const [sweepError, setSweepError] = useState(null);
  const [sweepRunning, setSweepRunning] = useState(false);
  const [sweepProgress, setSweepProgress] = useState({ completedRuns: 0, totalRuns: 0 });
  const sweepAbortRef = React.useRef(null);
  const [sweepSeed, setSweepSeed] = useState(1337);
  const [sweepRuns, setSweepRuns] = useState(8);
  const [valScenario, setValScenario] = useState('circularKepler');
  const [valReport, setValReport] = useState(null);
  const [valError, setValError] = useState(null);

  React.useEffect(() => () => {
    sweepAbortRef.current?.abort?.();
  }, []);
  const H = history || {};
  let series = [];
  let note = '';
  let tArr = H.t || [];
  let isPhaseSpace = false;
  let isScatter = false;

  if (tab === 'energy') {
    series = [
      { name: 'KINETIC', color: BODY_HEX[0], values: H.KE || [] },
      { name: 'POTENTIAL', color: BODY_HEX[1], values: H.PE || [] },
      { name: 'TOTAL', color: '#ffffff', values: H.Etot || [] },
    ];
    note = 'K = ½Σmᵢ|vᵢ|²   U = −GΣ mᵢmⱼ/rᵢⱼ   E = K + U';
  } else if (tab === 'phasespace') {
    isPhaseSpace = true;
    series = [
      { name: `${BODY_NAMES[0]} (x vs vx)`, color: BODY_HEX[0], xValues: H.phase0X || [], yValues: H.phase0Vx || [] },
      { name: `${BODY_NAMES[1]} (x vs vx)`, color: BODY_HEX[1], xValues: H.phase1X || [], yValues: H.phase1Vx || [] },
      { name: `${BODY_NAMES[2]} (x vs vx)`, color: BODY_HEX[2], xValues: H.phase2X || [], yValues: H.phase2Vx || [] },
    ];
    note = 'Phase Space (x, vₓ) projection: closed loops suggest near-periodicity; complex curves do not alone prove chaos';
  } else if (tab === 'poincare') {
    isPhaseSpace = true;
    isScatter = true;
    series = [
      { name: 'y=0 (vy > 0) Crossings', color: '#22d3ee', xValues: H.poincareX || [], yValues: H.poincareVx || [] },
    ];
    note = 'Poincaré surface of section (x, vₓ) sampled at interpolated y = 0 crossings (v_y > 0) for selected body';
  } else if (tab === 'momentum') {
    series = [{ name: '|P|', color: BODY_HEX[0], values: H.momMag || [] }];
    note = 'P = Σ mᵢvᵢ — conserved for an isolated system';
  } else if (tab === 'angular') {
    series = [{ name: '|L|', color: BODY_HEX[1], values: H.angMag || [] }];
    note = 'L = Σ rᵢ × mᵢvᵢ — conserved under central forces';
  } else if (tab === 'distances') {
    series = [
      { name: `${BODY_NAMES[0]}↔${BODY_NAMES[1]}`, color: BODY_HEX[0], values: H.d01 || [] },
      { name: `${BODY_NAMES[0]}↔${BODY_NAMES[2]}`, color: BODY_HEX[1], values: H.d02 || [] },
      { name: `${BODY_NAMES[1]}↔${BODY_NAMES[2]}`, color: BODY_HEX[2], values: H.d12 || [] },
    ];
    note = 'Pairwise separations — sharp dips indicate close encounters';
  } else if (tab === 'error') {
    series = [{ name: 'ENERGY ERROR', color: '#f0b34d', values: H.err || [] }];
    note = '|E(t) − E₀| / |E₀| — numerical stability metric';
  } else if (tab === 'chaos') {
    series = [{ name: 'SEPARATION |A−B|', color: '#f0b34d', values: H.sep || [] }];
    note = 'Phase space divergence between twin systems A & B (Chaos Lab)';
    tArr = H.chaosT || [];
  }

  const n = isPhaseSpace
    ? series[0]?.xValues?.length || 0
    : series.length && series[0].values ? series[0].values.length : 0;
  const last = (arr) => (arr && arr.length ? arr[arr.length - 1] : 0);

  return (
    <div
      data-agent-id="analysis-drawer"
      className={`fixed md:absolute left-[var(--safe-left)] right-[var(--safe-right)] bottom-[calc(var(--transport-h)+var(--safe-bottom)+var(--overscan))] z-[25] h-[min(62vh,22rem)] md:h-64 bg-[#060d1a]/95 backdrop-blur-md border-t-2 border-cyan-400/25 transition-transform duration-300 font-mono shadow-[0_-10px_30px_rgba(0,0,0,0.7)] ${
        open ? 'translate-y-0 pointer-events-auto' : 'translate-y-[115%] pointer-events-none'
      }`}
      aria-hidden={!open}
    >
      <div className="max-w-[1800px] mx-auto w-full h-full flex flex-col">
      {/* Top bar with tabs and exports */}
      <div className="flex items-center gap-1.5 px-3 pt-2 pb-1.5 overflow-x-auto text-[10px] border-b border-white/10">
        {ANALYSIS_TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => onTab(t.key)}
            className={`px-2.5 py-1 border whitespace-nowrap tracking-wider transition-colors ${
              tab === t.key
                ? 'border-cyan-400/60 text-cyan-200 bg-cyan-400/15 font-semibold'
                : 'border-white/10 text-slate-400 hover:text-slate-200 hover:border-white/20'
            }`}
          >
            {t.label}
          </button>
        ))}

        <div className="ml-auto flex items-center gap-2 pl-2">
          <span className="text-slate-500 text-[10px] hidden md:inline">{n} SAMPLES</span>
          <button
            onClick={onExportCSV}
            title="Download CSV dataset"
            className="px-2 py-0.5 border border-white/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 text-[10px] tracking-wide"
          >
            CSV
          </button>
          <button
            onClick={onExportJSON}
            title="Download reproducible experiment JSON"
            className="px-2 py-0.5 border border-white/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 text-[10px] tracking-wide"
          >
            JSON
          </button>
          {onCopyShareUrl && (
            <button
              onClick={() => {
                onCopyShareUrl();
                setLinkCopied(true);
                setTimeout(() => setLinkCopied(false), 1800);
              }}
              title="Copy shareable experiment URL"
              className="px-2 py-0.5 border border-white/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 text-[10px] tracking-wide"
            >
              {linkCopied ? 'COPIED' : 'LINK'}
            </button>
          )}
          {onImportJSON && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = () => onImportJSON(String(reader.result || ''));
                    reader.readAsText(file);
                  }
                  e.target.value = '';
                }}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                title="Import experiment JSON"
                className="px-2 py-0.5 border border-white/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 text-[10px] tracking-wide"
              >
                IMPORT
              </button>
            </>
          )}
          {onClose && (
            <button
              onClick={onClose}
              aria-label="Close analysis drawer"
              className="text-slate-500 hover:text-cyan-300 px-1 text-xs"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Chart Canvas Viewport or Research Panel */}
      <div className="px-3 py-1 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
        {tab === 'validation' ? (
          <div className="py-1 space-y-2 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/40 border border-white/10 p-2">
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-cyan-300 font-semibold tracking-wider">VALIDATION LABORATORY</span>
                <select
                  aria-label="Validation benchmark scenario"
                  value={valScenario}
                  onChange={(e) => setValScenario(e.target.value)}
                  className="bg-black border border-white/20 text-slate-200 px-2 py-0.5 text-[10px]"
                >
                  <option value="circularKepler">Two-Body Circular Kepler (Analytical)</option>
                  <option value="figureEight">Chenciner–Montgomery Figure-8</option>
                  <option value="lagrangeTriangle">Lagrange Equilateral Triangle</option>
                  <option value="current">Current Live Simulation State</option>
                </select>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      setValError(null);
                      const rep = runIntegratorComparison({
                        scenarioKey: valScenario,
                        customState: simState?.state,
                        customMasses: simState?.masses,
                        G: simState?.G,
                        softeningSq: simState?.softeningSq ?? SOFTENING_SQ,
                      });
                      setValReport(rep);
                    } catch (err) {
                      setValReport(null);
                      setValError(err?.message || 'Validation benchmark failed.');
                    }
                  }}
                  className="px-2.5 py-0.5 border border-cyan-400/60 bg-cyan-400/15 text-cyan-200 hover:bg-cyan-400/25 text-[10px]"
                >
                  Run Comparison
                </button>
                {valReport && (
                  <button
                    type="button"
                    onClick={() => downloadTextFile(validationReportToMarkdown(valReport), `validation-${valReport.scenarioKey}.md`, 'text/markdown')}
                    className="px-2 py-0.5 border border-white/20 text-slate-200 hover:text-cyan-200 text-[10px]"
                  >
                    Download MD Report
                  </button>
                )}
              </div>
            </div>
            {valError && (
              <div role="alert" className="px-2 py-1 border border-red-400/50 bg-red-950/30 text-red-200 text-[10px]">
                {valError}
              </div>
            )}
            {valReport ? (
              <div className="overflow-x-auto border border-white/10 bg-black/50">
                <table className="w-full text-left border-collapse text-[10px] tabular-nums">
                  <thead>
                    <tr className="border-b border-white/15 text-cyan-300 bg-black/60">
                      <th className="px-2 py-1">Method</th>
                      <th className="px-2 py-1">Pos Error</th>
                      <th className="px-2 py-1">Rel |ΔE|</th>
                      <th className="px-2 py-1">|ΔP|</th>
                      <th className="px-2 py-1">|ΔL|</th>
                      <th className="px-2 py-1">Evals</th>
                      <th className="px-2 py-1">Acc/Rej</th>
                      <th className="px-2 py-1">ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {valReport.rows.map((r) => (
                      <tr key={r.method} className="border-b border-white/5 text-slate-300">
                        <td className="px-2 py-1 font-semibold text-slate-100">{r.method}</td>
                        <td className="px-2 py-1">{r.posError.toExponential(2)}</td>
                        <td className="px-2 py-1">{r.relEnergyError.toExponential(2)}</td>
                        <td className="px-2 py-1">{r.momentumError.toExponential(1)}</td>
                        <td className="px-2 py-1">{r.angMomentumError.toExponential(1)}</td>
                        <td className="px-2 py-1">{r.forceEvaluations}</td>
                        <td className="px-2 py-1">{r.acceptedSteps}/{r.rejectedSteps}</td>
                        <td className="px-2 py-1">{r.runtimeMs}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-slate-500 text-[10px] px-1">Select a scenario and click Run Comparison to benchmark Euler, Verlet, RK4, Yoshida4, Step-Doubling, and DOPRI45 on identical initial conditions.</div>
            )}
          </div>
        ) : tab === 'research' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 py-1 text-[11px]">
            {/* Jacobi Coordinates & Central Configuration */}
            <div className="bg-black/40 border border-white/10 p-2 space-y-1">
              <div className="text-[10px] text-cyan-300 font-semibold tracking-wider">JACOBI &amp; CENTRAL CONFIG</div>
              {simState?.state?.pos?.length === 3 ? (() => {
                try {
                  const jac = toJacobiCoordinates(simState.state, simState.masses);
                  const cc = verifyCentralConfiguration(simState.state.pos, simState.masses, simState.G, simState.softeningSq ?? SOFTENING_SQ);
                  return (
                    <div className="space-y-0.5 text-slate-300 tabular-nums">
                      <div>|ρ₁| = {vLen(jac.rho1).toFixed(4)} | |ρ₂| = {vLen(jac.rho2).toFixed(4)}</div>
                      <div>|v_ρ₁| = {vLen(jac.v1).toFixed(4)} | |v_ρ₂| = {vLen(jac.v2).toFixed(4)}</div>
                      <div>Central Config: <span className={cc.isCentral ? 'text-emerald-300' : 'text-slate-400'}>{cc.isCentral ? 'YES' : 'NO'}</span> (res={Number.isFinite(cc.residual) ? cc.residual.toExponential(2) : 'N/A'})</div>
                    </div>
                  );
                } catch (err) {
                  return <div className="text-red-300 text-[10px]" role="alert">{err?.message || 'Central configuration check failed.'}</div>;
                }
              })() : <div className="text-slate-500">Requires 3-body state.</div>}
            </div>

            {/* Variational Tangent-Linear MLE */}
            <div className="bg-black/40 border border-white/10 p-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-violet-300 font-semibold tracking-wider">VARIATIONAL MLE</span>
                <button
                  type="button"
                  onClick={() => {
                    if (!simState?.state) return;
                    try {
                      setMleError(null);
                      const res = computeTangentLyapunov(simState.state, simState.masses, {
                        G: simState.G,
                        dt: 0.01,
                        steps: 200,
                        softeningSq: simState.softeningSq ?? SOFTENING_SQ,
                      });
                      setMleResult(res);
                    } catch (err) {
                      setMleResult(null);
                      setMleError(err?.message || 'Variational MLE calculation failed.');
                    }
                  }}
                  className="px-2 py-0.5 border border-violet-400/50 text-violet-200 hover:bg-violet-400/15 text-[10px]"
                >
                  Compute (T=2.0)
                </button>
              </div>
              {mleError ? (
                <div role="alert" className="text-red-300 text-[10px]">{mleError}</div>
              ) : mleResult ? (
                <div className="space-y-0.5 text-slate-300 tabular-nums">
                  <div>Tangent λ_FT = <span className="text-amber-300">{Number.isFinite(mleResult.mle) ? mleResult.mle.toFixed(5) : 'N/A'}</span></div>
                  <div>Final ||δz|| = {Number.isFinite(mleResult.finalNorm) ? mleResult.finalNorm.toExponential(3) : 'N/A'}</div>
                </div>
              ) : (
                <div className="text-slate-500 text-[10px]">Integrates 18D+18D variational tangent map.</div>
              )}
            </div>

            {/* Seeded Monte Carlo Batch Sweep */}
            <div className="bg-black/40 border border-white/10 p-2 space-y-1.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] text-amber-300 font-semibold tracking-wider">MONTE CARLO SWEEP</span>
                <div className="flex items-center gap-1">
                  <input
                    aria-label="Sweep seed"
                    type="number"
                    value={sweepSeed}
                    onChange={(e) => setSweepSeed(parseInt(e.target.value, 10) || 1)}
                    className="w-14 bg-black border border-white/20 px-1 py-0.5 text-[10px] text-slate-200"
                    title="PRNG Seed"
                  />
                  <input
                    aria-label="Sweep runs"
                    type="number"
                    min="2"
                    max="32"
                    value={sweepRuns}
                    onChange={(e) => {
                      const raw = parseInt(e.target.value, 10);
                      setSweepRuns(Number.isFinite(raw) ? Math.max(1, Math.min(32, raw)) : 8);
                    }}
                    className="w-10 bg-black border border-white/20 px-1 py-0.5 text-[10px] text-slate-200"
                    title="Runs (2-32)"
                  />
                  {!sweepRunning ? (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!simState?.state) return;
                        sweepAbortRef.current?.abort?.();
                        const ctrl = new AbortController();
                        sweepAbortRef.current = ctrl;
                        const clampedRuns = Math.max(1, Math.min(32, parseInt(sweepRuns, 10) || 8));
                        const safeSeed = Number.isInteger(sweepSeed) ? sweepSeed : 1337;
                        setSweepError(null);
                        setSweepRunning(true);
                        setSweepProgress({ completedRuns: 0, totalRuns: clampedRuns });
                        try {
                          const sw = await runBatchSweepAsync({
                            baseState: simState.state,
                            masses: simState.masses,
                            G: simState.G,
                            softeningSq: simState.softeningSq ?? SOFTENING_SQ,
                            integrator: ['euler', 'verlet', 'rk4', 'yoshida4'].includes(simState.integrator)
                              ? simState.integrator
                              : 'yoshida4',
                            runs: clampedRuns,
                            seed: safeSeed,
                            signal: ctrl.signal,
                            onProgress: (p) => setSweepProgress(p),
                          });
                          if (!ctrl.signal.aborted || sw?.cancelled) {
                            setSweepResult(sw);
                          }
                        } catch (err) {
                          setSweepResult(null);
                          setSweepError(err?.message || 'Batch sweep failed.');
                        } finally {
                          if (sweepAbortRef.current === ctrl) {
                            sweepAbortRef.current = null;
                            setSweepRunning(false);
                          }
                        }
                      }}
                      className="px-2 py-0.5 border border-amber-400/50 text-amber-200 hover:bg-amber-400/15 text-[10px]"
                    >
                      Run
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => sweepAbortRef.current?.abort?.()}
                      className="px-2 py-0.5 border border-red-400/60 text-red-200 hover:bg-red-500/20 text-[10px]"
                    >
                      Cancel
                    </button>
                  )}
                  {sweepResult && !sweepRunning && (
                    <button
                      type="button"
                      onClick={() => downloadTextFile(batchSweepToCSV(sweepResult), `batch-sweep-${sweepResult.seed}.csv`, 'text/csv')}
                      className="px-1.5 py-0.5 border border-cyan-400/40 text-cyan-200 text-[10px]"
                    >
                      CSV
                    </button>
                  )}
                </div>
              </div>
              {sweepError ? (
                <div role="alert" className="text-red-300 text-[10px]">{sweepError}</div>
              ) : sweepRunning ? (
                <div className="text-cyan-300 text-[10px] tabular-nums">
                  Running sweep… {sweepProgress.completedRuns}/{sweepProgress.totalRuns}
                </div>
              ) : sweepResult ? (
                <div className="space-y-0.5 text-slate-300 tabular-nums text-[10px]">
                  <div>
                    Runs: {sweepResult.summary.completedCount}/{sweepResult.summary.totalRuns} ok ({sweepResult.integrator.toUpperCase()})
                    {sweepResult.cancelled ? ' [CANCELLED]' : ''}
                    {sweepResult.summary.failedCount > 0 ? ` • ${sweepResult.summary.failedCount} failed` : ''}
                  </div>
                  <div>
                    Max |ΔE/E₀| = {Number.isFinite(sweepResult.summary.maxDrift) ? sweepResult.summary.maxDrift.toExponential(2) : 'N/A'}
                    {' | '}Mean div = {Number.isFinite(sweepResult.summary.meanDivergence) ? sweepResult.summary.meanDivergence.toExponential(3) : 'N/A'}
                  </div>
                </div>
              ) : (
                <div className="text-slate-500 text-[10px]">Seeded perturbation ensemble (δ = 1e-4, T = 2.0).</div>
              )}
            </div>
          </div>
        ) : n < 2 ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-xs">
            {tab === 'chaos'
              ? 'Enable Chaos Lab and run the simulation to track phase-space divergence.'
              : 'Run the simulation to record telemetry data.'}
          </div>
        ) : (
          <MultiLineChart series={series} tArr={tArr} isPhaseSpace={isPhaseSpace} isScatter={isScatter} />
        )}
      </div>

      {/* Series legends and physics notes */}
      <div className="px-3 py-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10px] text-slate-400 border-t border-white/5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-1.5">
              <span className="w-2 h-2 inline-block rounded-xs" style={{ background: s.color }} />
              <span className="text-slate-400">{s.name}:</span>
              <span className="text-slate-200 tabular-nums">
                {isPhaseSpace
                  ? `${last(s.xValues || []).toFixed(2)}, ${last(s.yValues || []).toFixed(2)}`
                  : Number.isFinite(last(s.values))
                  ? last(s.values).toExponential(3)
                  : '—'}
              </span>
            </span>
          ))}
        </div>
        <span className="text-slate-500 text-[10px] italic hidden lg:inline">{note}</span>
      </div>
      </div>
    </div>
  );
}
