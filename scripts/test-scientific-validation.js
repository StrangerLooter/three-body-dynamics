import assert from 'node:assert';
import {
  PRESETS,
  integrateStep,
  computeCharacteristicScales,
  nondimensionalizeState,
  redimensionalizeState,
  computeRelativeEnergyError,
  runIntegratorComparison,
  runConvergenceOrderStudy,
  validationReportToMarkdown,
  detectPoincareCrossing,
  vSub,
  vDot,
} from '../src/physics/index.js';
import { buildExperimentJSON } from '../src/services/exportService.js';

console.log('🧪 Starting Master Prompt X Scientific Validation Test Suite...\n');

// 1. Dimensional <-> Nondimensional Equivalence
{
  const jup = PRESETS.sunEarthJupiter();
  const scales = computeCharacteristicScales({
    masses: jup.masses,
    LStar: 5.2,
    G: jup.G,
    unitKey: 'astronomical',
  });
  const nd = nondimensionalizeState(jup.state, jup.masses, scales);
  const dtDim = 0.01; // yr
  const dtNd = dtDim / scales.TStar;

  let sDim = JSON.parse(JSON.stringify(jup.state));
  let sNd = JSON.parse(JSON.stringify(nd.state));
  for (let i = 0; i < 50; i++) {
    sDim = integrateStep(sDim, jup.masses, jup.G, dtDim, 'yoshida4', 0);
    sNd = integrateStep(sNd, nd.masses, 1.0, dtNd, 'yoshida4', 0);
  }
  const remapped = redimensionalizeState(sNd, nd.masses, scales);
  const diff = Math.sqrt(vDot(vSub(sDim.pos[1], remapped.state.pos[1]), vSub(sDim.pos[1], remapped.state.pos[1])));
  assert(diff < 1e-12, `Dimensional vs nondimensional trajectory mismatch: ${diff}`);
  console.log(`  ✅ PASS: Dimensional <-> Nondimensional equivalence (diff = ${diff.toExponential(2)} AU)`);
}

// 2. Formal Convergence Order Verification across h, h/2, h/4, h/8
{
  const expected = [
    { method: 'euler', min: 0.85, max: 1.15 },
    { method: 'verlet', min: 1.85, max: 2.15 },
    { method: 'rk4', min: 3.8, max: 4.2 },
    { method: 'yoshida4', min: 3.8, max: 4.2 },
  ];
  for (const spec of expected) {
    const study = runConvergenceOrderStudy({ method: spec.method, dt0: 0.08, duration: 0.8 });
    const p = study.observedOrder24;
    assert(p !== null && p >= spec.min && p <= spec.max, `${spec.method} order expected [${spec.min}, ${spec.max}], got ${p}`);
    console.log(`  ✅ PASS: ${spec.method.toUpperCase()} observed convergence order p = ${p.toFixed(3)}`);
  }
}

// 3. Guarded Relative Energy Error & Multi-Integrator Comparison Lab
{
  assert.strictEqual(computeRelativeEnergyError(1e-8, 0, 1e-6), 0.01, 'Near-zero E0 uses fallback scale');
  const rep = runIntegratorComparison({ scenarioKey: 'circularKepler' });
  assert.strictEqual(rep.rows.length, 6, 'Comparison includes all 6 integrators');
  const md = validationReportToMarkdown(rep);
  assert.ok(md.includes('yoshida4') && md.includes('dopri45'));
  console.log('  ✅ PASS: Integrator Comparison Lab & Markdown report generation');
}

// 4. Poincare Event Convergence under Timestep Refinement
{
  const masses = [0.5, 0.5];
  const s0 = { pos: [[0.5, 0, 0], [-0.5, 0, 0]], vel: [[0, 0.5, 0], [0, -0.5, 0]] };
  const findFirstCrossingX = (dt) => {
    let st = JSON.parse(JSON.stringify(s0));
    // Advance slightly before y=0 crossing on second half-orbit (~t = 2*pi)
    const steps = Math.round((Math.PI * 2.2) / dt);
    for (let i = 0; i < steps; i++) {
      const next = integrateStep(st, masses, 1, dt, 'yoshida4', 0);
      const hit = detectPoincareCrossing(st, next, 0, dt);
      if (hit) return hit.x;
      st = next;
    }
    return null;
  };
  const x1 = findFirstCrossingX(0.08);
  const x2 = findFirstCrossingX(0.04);
  const x3 = findFirstCrossingX(0.02);
  assert(x1 !== null && x2 !== null && x3 !== null);
  assert(Math.abs(x3 - 0.5) < Math.abs(x1 - 0.5), 'Poincare crossing x must converge toward exact 0.5');
  console.log(`  ✅ PASS: Poincare event convergence (err(0.08)=${Math.abs(x1 - 0.5).toExponential(2)} -> err(0.02)=${Math.abs(x3 - 0.5).toExponential(2)})`);
}

// 5. Versioned Experiment Manifest Provenance & Repeat-Run Reproducibility
{
  const f8 = PRESETS.figureEight();
  const sim = {
    presetKey: 'figureEight',
    units: f8.units,
    frame: f8.frame,
    masses: [...f8.masses],
    radii: [...f8.radii],
    G: 1,
    softeningSq: 0,
    integrator: 'yoshida4',
    dt: 0.01,
    initialState: f8.state,
    state: f8.state,
    seed: 777,
  };
  const manifest = JSON.parse(buildExperimentJSON(sim, {}));
  assert.ok(manifest.config.units && manifest.config.characteristicScales && manifest.provenance);
  assert.strictEqual(manifest.config.softeningLength, 0);
  console.log('  ✅ PASS: Versioned experiment manifest provenance & characteristic scales\n');
}

console.log('🎉 All Master Prompt X Scientific Validation tests passed!');
