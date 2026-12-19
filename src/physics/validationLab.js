/**
 * Scientific Validation Laboratory Engine.
 * Runs controlled multi-integrator comparisons, timestep-refinement convergence
 * studies, and analytical/reference benchmarks on identical initial conditions.
 */

import { SOFTENING_SQ, vSub, vDot, vLen } from './vectorMath.js';
import { integrateStep, stepDoubling, stepDOPRI45, computeNextAdaptiveDt } from './integrators.js';
import {
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  computeRelativeEnergyError,
  minPairDistance,
} from './conservation.js';
import { PRESETS } from './presets.js';

export const BENCHMARK_SCENARIOS = {
  circularKepler: {
    key: 'circularKepler',
    label: 'Two-Body Circular Kepler (Analytical)',
    masses: [0.5, 0.5],
    G: 1,
    softeningSq: 0,
    dt: 0.05,
    duration: Math.PI * 2,
    state: {
      pos: [[-0.5, 0, 0], [0.5, 0, 0]],
      vel: [[0, -0.5, 0], [0, 0.5, 0]],
    },
    analyticalPos: (t) => [
      [-0.5 * Math.cos(t), -0.5 * Math.sin(t), 0],
      [0.5 * Math.cos(t), 0.5 * Math.sin(t), 0],
    ],
  },
  figureEight: {
    key: 'figureEight',
    label: 'Chenciner–Montgomery Figure-8 (T ≈ 6.3259)',
    getConfig: () => {
      const p = PRESETS.figureEight();
      return {
        masses: [...p.masses],
        G: p.G ?? 1,
        softeningSq: 0,
        dt: 0.02,
        duration: 6.3259,
        state: JSON.parse(JSON.stringify(p.state)),
      };
    },
  },
  lagrangeTriangle: {
    key: 'lagrangeTriangle',
    label: 'Lagrange Equilateral Triangle',
    getConfig: () => {
      const p = PRESETS.lagrangeTriangle();
      return {
        masses: [...p.masses],
        G: p.G ?? 1,
        softeningSq: p.softeningSq ?? SOFTENING_SQ,
        dt: 0.02,
        duration: 4.0,
        state: JSON.parse(JSON.stringify(p.state)),
      };
    },
  },
};

function cloneState(s) {
  return { pos: s.pos.map((p) => [...p]), vel: s.vel.map((v) => [...v]) };
}

function posRmsDiff(posA, posB) {
  let sum = 0;
  for (let i = 0; i < posA.length; i++) {
    const d = vSub(posA[i], posB[i]);
    sum += vDot(d, d);
  }
  return Math.sqrt(sum / Math.max(1, posA.length));
}

export function runIntegratorComparison({
  scenarioKey = 'circularKepler',
  customState = null,
  customMasses = null,
  G: customG = 1,
  softeningSq: customSoft = SOFTENING_SQ,
  dt: customDt = null,
  duration: customDuration = null,
} = {}) {
  let cfg;
  if (scenarioKey === 'current' && customState && customMasses) {
    cfg = {
      label: 'Current Live Simulation State',
      masses: [...customMasses],
      G: customG,
      softeningSq: customSoft,
      dt: customDt || 0.02,
      duration: customDuration || 2.0,
      state: cloneState(customState),
    };
  } else if (BENCHMARK_SCENARIOS[scenarioKey]?.getConfig) {
    const sc = BENCHMARK_SCENARIOS[scenarioKey];
    cfg = { label: sc.label, ...sc.getConfig() };
    if (customDt) cfg.dt = customDt;
    if (customDuration) cfg.duration = customDuration;
  } else {
    const sc = BENCHMARK_SCENARIOS.circularKepler;
    cfg = { ...sc };
    if (customDt) cfg.dt = customDt;
    if (customDuration) cfg.duration = customDuration;
  }

  const { masses, G, softeningSq, dt, duration, state: s0 } = cfg;
  const steps = Math.max(1, Math.min(2000, Math.round(duration / dt)));
  const totalT = steps * dt;

  // Reference solution: analytical if available, else fine Yoshida4 at dt / 8
  let refPos;
  if (cfg.analyticalPos) {
    refPos = cfg.analyticalPos(totalT);
  } else {
    let refState = cloneState(s0);
    const fineDt = dt / 8;
    const fineSteps = steps * 8;
    for (let i = 0; i < fineSteps; i++) {
      refState = integrateStep(refState, masses, G, fineDt, 'yoshida4', softeningSq);
    }
    refPos = refState.pos;
  }

  const E0 = computeEnergy(s0, masses, G, softeningSq).total;
  const P0 = computeMomentum(s0, masses);
  const L0 = computeAngularMomentum(s0, masses);

  const evalsPerStep = { euler: 1, verlet: 2, rk4: 4, yoshida4: 4 };
  const methods = ['euler', 'verlet', 'rk4', 'yoshida4', 'stepDoubling', 'dopri45'];
  const rows = [];

  for (const method of methods) {
    const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let st = cloneState(s0);
    let minD = minPairDistance(st);
    let forceEvals = 0;
    let acceptedSteps = 0;
    let rejectedSteps = 0;

    if (method === 'stepDoubling' || method === 'dopri45') {
      const fn = method === 'dopri45' ? stepDOPRI45 : stepDoubling;
      const evalCost = method === 'dopri45' ? 7 : 12;
      let t = 0;
      let h = dt;
      let guard = 0;
      while (t < totalT - 1e-12 && guard < 4000) {
        guard++;
        const hTry = Math.min(h, totalT - t);
        const stepOut = fn(st, masses, G, hTry, { softeningSq, atol: 1e-7, rtol: 1e-7 });
        forceEvals += evalCost;
        if (stepOut.err <= 1.0 || hTry <= 1e-5) {
          st = stepOut.result;
          t += hTry;
          acceptedSteps++;
          const d = minPairDistance(st);
          if (d < minD) minD = d;
          if (hTry >= h - 1e-12 || stepOut.err < 0.5) {
            h = computeNextAdaptiveDt(hTry, stepOut.err, 1e-5, dt * 2);
          }
        } else {
          rejectedSteps++;
          h = computeNextAdaptiveDt(hTry, stepOut.err, 1e-5, dt * 2);
        }
      }
    } else {
      for (let i = 0; i < steps; i++) {
        st = integrateStep(st, masses, G, dt, method, softeningSq);
        const d = minPairDistance(st);
        if (d < minD) minD = d;
      }
      acceptedSteps = steps;
      forceEvals = steps * evalsPerStep[method];
    }

    const tEnd = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const E1 = computeEnergy(st, masses, G, softeningSq).total;
    const P1 = computeMomentum(st, masses);
    const L1 = computeAngularMomentum(st, masses);

    rows.push({
      method,
      posError: posRmsDiff(st.pos, refPos),
      relEnergyError: computeRelativeEnergyError(E1, E0),
      momentumError: vLen(vSub(P1, P0)),
      angMomentumError: vLen(vSub(L1, L0)),
      minPairDistance: minD,
      forceEvaluations: forceEvals,
      acceptedSteps,
      rejectedSteps,
      runtimeMs: +(tEnd - tStart).toFixed(3),
    });
  }

  return {
    scenarioKey,
    label: cfg.label,
    dt,
    duration: totalT,
    softeningSq,
    G,
    rows,
  };
}

/**
 * Timestep refinement convergence study across h, h/2, h/4, h/8.
 */
export function runConvergenceOrderStudy({
  method = 'yoshida4',
  dt0 = 0.08,
  duration = 0.8,
} = {}) {
  const sc = BENCHMARK_SCENARIOS.circularKepler;
  const runAtDt = (h) => {
    const n = Math.round(duration / h);
    const actualDt = duration / n;
    let st = cloneState(sc.state);
    for (let i = 0; i < n; i++) {
      st = integrateStep(st, sc.masses, sc.G, actualDt, method, 0);
    }
    return { dt: actualDt, pos: st.pos, err: posRmsDiff(st.pos, sc.analyticalPos(duration)) };
  };

  const r1 = runAtDt(dt0);
  const r2 = runAtDt(dt0 / 2);
  const r4 = runAtDt(dt0 / 4);
  const r8 = runAtDt(dt0 / 8);

  const q12 = posRmsDiff(r1.pos, r2.pos);
  const q24 = posRmsDiff(r2.pos, r4.pos);
  const q48 = posRmsDiff(r4.pos, r8.pos);

  const order12 = q24 > 1e-15 ? Math.log2(q12 / q24) : null;
  const order24 = q48 > 1e-15 ? Math.log2(q24 / q48) : null;

  return {
    method,
    duration,
    refinements: [r1, r2, r4, r8],
    observedOrder12: order12,
    observedOrder24: order24,
  };
}

export function validationReportToMarkdown(report) {
  const header = `# Scientific Validation Report — ${report.label}\n\n` +
    `- **Duration:** ${report.duration.toFixed(4)} | **Base dt:** ${report.dt} | **G:** ${report.G} | **softeningSq (eps^2):** ${report.softeningSq}\n\n` +
    `| Integrator | Pos Error (RMS) | Rel Energy Error | |ΔP| | |ΔL| | Force Evals | Steps (Acc/Rej) | Runtime (ms) |\n` +
    `|---|---|---|---|---|---|---|---|\n`;
  const body = report.rows
    .map(
      (r) =>
        `| ${r.method} | ${r.posError.toExponential(3)} | ${r.relEnergyError.toExponential(3)} | ${r.momentumError.toExponential(2)} | ${r.angMomentumError.toExponential(2)} | ${r.forceEvaluations} | ${r.acceptedSteps}/${r.rejectedSteps} | ${r.runtimeMs} |`
    )
    .join('\n');
  return header + body + '\n';
}
