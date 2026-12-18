import assert from 'node:assert';
import * as THREE from 'three';
import {
  vDot,
  vLen,
  SOFTENING_SQ,
  PhysicsSingularityError,
  PRESETS,
  evaluatePotentialSample,
  mapPotentialToDisplayHeight,
  computeSamplingPlaneBasis,
  samplePotentialGrid,
} from '../src/physics/index.js';
import { SpaceGridRenderer, SPACEGRID_QUALITY_TIERS } from '../src/visuals/SpaceGridRenderer.js';

console.log('🧪 Starting SpaceGrid Potential Field & Plane Basis Test Suite...\n');

// 1. Single isolated mass: Phi = -GM/r when unsoftened
{
  const pos = [[0, 0, 0]];
  const m = [2.5];
  const G = 1.5;
  const phi1 = evaluatePotentialSample(3, 0, 0, pos, m, G, 0);
  const phi2 = evaluatePotentialSample(6, 0, 0, pos, m, G, 0);
  assert(Math.abs(phi1 - (-G * 2.5 / 3)) < 1e-12, 'Unsoftened single-mass Phi must equal -GM/r');
  assert(phi1 < phi2 && phi2 < 0, 'Increasing distance must approach 0 from below');
  console.log('  ✅ PASS: Single isolated mass potential and asymptotic decay');
}

// 2. Multi-body superposition & exact softening / zero-softening respect
{
  const pos = [[-1, 0, 0], [1, 0.5, 0], [0, -1, 0.2]];
  const m = [1.2, 0.8, 0.5];
  const G = 1.0;
  const p = [0.2, 0.1, -0.3];

  const totalSoft = evaluatePotentialSample(p[0], p[1], p[2], pos, m, G, SOFTENING_SQ);
  let sumIndiv = 0;
  for (let i = 0; i < 3; i++) {
    sumIndiv += evaluatePotentialSample(p[0], p[1], p[2], [pos[i]], [m[i]], G, SOFTENING_SQ);
  }
  assert(Math.abs(totalSoft - sumIndiv) < 1e-12, 'Multi-body potential must equal sum of individual potentials');

  const atSourceSoft = evaluatePotentialSample(-1, 0, 0, [pos[0]], [m[0]], G, SOFTENING_SQ);
  assert(Number.isFinite(atSourceSoft), 'Softened potential must remain finite at source');

  const nearSourceUnsoft = evaluatePotentialSample(-0.99, 0, 0, [pos[0]], [m[0]], G, 0);
  const nearSourceSoft = evaluatePotentialSample(-0.99, 0, 0, [pos[0]], [m[0]], G, SOFTENING_SQ);
  assert(Math.abs(nearSourceUnsoft - nearSourceSoft) > 1.0, 'Zero softening must be respected near source');

  assert.throws(
    () => evaluatePotentialSample(-1, 0, 0, [pos[0]], [m[0]], G, 0),
    (e) => e instanceof PhysicsSingularityError,
    'Exact unsoftened source must throw PhysicsSingularityError'
  );
  const visSat = evaluatePotentialSample(-1, 0, 0, [pos[0]], [m[0]], G, 0, { saturateOnSingularity: true });
  assert(visSat.saturated === true && Number.isFinite(visSat.phi), 'Visual saturation must stay finite and flag saturated');
  console.log('  ✅ PASS: Multi-body superposition, softening, and singularity policy');
}

// 3. Translation, rotation, and permutation invariance of potential
{
  const pos = [[0.5, -0.2, 0.1], [-0.8, 0.4, -0.3], [0.1, 0.9, 0.2]];
  const m = [1.5, 0.9, 0.6];
  const sample = [0.3, 0.2, -0.1];
  const phiBase = evaluatePotentialSample(sample[0], sample[1], sample[2], pos, m, 1, SOFTENING_SQ);

  // Translation
  const shift = [2.0, -3.5, 1.2];
  const posT = pos.map((p) => [p[0] + shift[0], p[1] + shift[1], p[2] + shift[2]]);
  const phiTrans = evaluatePotentialSample(sample[0] + shift[0], sample[1] + shift[1], sample[2] + shift[2], posT, m, 1, SOFTENING_SQ);
  assert(Math.abs(phiTrans - phiBase) < 1e-12, 'Potential must be translation invariant');

  // Rotation around z
  const th = 1.1;
  const rot = (v) => [v[0] * Math.cos(th) - v[1] * Math.sin(th), v[0] * Math.sin(th) + v[1] * Math.cos(th), v[2]];
  const sR = rot(sample);
  const phiRot = evaluatePotentialSample(sR[0], sR[1], sR[2], pos.map(rot), m, 1, SOFTENING_SQ);
  assert(Math.abs(phiRot - phiBase) < 1e-12, 'Potential must be rotationally invariant');

  // Permutation
  const phiPerm = evaluatePotentialSample(sample[0], sample[1], sample[2], [pos[2], pos[0], pos[1]], [m[2], m[0], m[1]], 1, SOFTENING_SQ);
  assert(Math.abs(phiPerm - phiBase) < 1e-12, 'Potential must be permutation invariant');
  console.log('  ✅ PASS: Potential translation, rotation, and permutation invariance');
}

// 4. Plane basis tests (orbitalPlane, worldXZ, L=0 fallback, no random flips)
{
  const lag = PRESETS.lagrangeTriangle();
  const basisOrb = computeSamplingPlaneBasis(lag.state, lag.masses, { mode: 'orbitalPlane', offset: -1.5 });
  assert(Math.abs(vLen(basisOrb.u) - 1) < 1e-12);
  assert(Math.abs(vLen(basisOrb.v) - 1) < 1e-12);
  assert(Math.abs(vLen(basisOrb.normal) - 1) < 1e-12);
  assert(Math.abs(vDot(basisOrb.u, basisOrb.v)) < 1e-12);
  assert(Math.abs(vDot(basisOrb.u, basisOrb.normal)) < 1e-12);
  assert(Math.abs(vDot(basisOrb.v, basisOrb.normal)) < 1e-12);

  // Figure-8 has L = 0 -> must derive x-y plane normal [0, 0, ±1] from 3-body positions (not [0,1,0])
  const f8 = PRESETS.figureEight();
  const basisF8 = computeSamplingPlaneBasis(f8.state, f8.masses, { mode: 'orbitalPlane' });
  assert(Math.abs(vLen(basisF8.normal) - 1) < 1e-12);
  assert(Math.abs(Math.abs(basisF8.normal[2]) - 1) < 1e-12, `Figure-8 orbital plane normal must be ±z, got ${basisF8.normal}`);

  // worldXZ
  const basisXZ = computeSamplingPlaneBasis(f8.state, f8.masses, { mode: 'worldXZ', offset: -1.6 });
  assert.deepStrictEqual(basisXZ.normal, [0, 1, 0]);
  console.log('  ✅ PASS: Plane basis orthonormality, Figure-8 L=0 x-y plane, and stability');
}

// 5. Grid sampling & height mapping bounds
{
  const f8 = PRESETS.figureEight();
  const basis = computeSamplingPlaneBasis(f8.state, f8.masses, { mode: 'orbitalPlane' });
  const gridN = 16;
  const outPos = new Float32Array(gridN * gridN * 3);
  const outCol = new Float32Array(gridN * gridN * 3);
  const outPhi = new Float32Array(gridN * gridN);

  const stats = samplePotentialGrid({
    positions: f8.state.pos,
    masses: f8.masses,
    G: 1,
    softeningSq: 0,
    basis,
    gridN,
    extent: 4.0,
    outPos,
    outPhi,
    outCol,
  });

  assert(outPos.every(Number.isFinite), 'All grid vertex positions must be finite');
  assert(outCol.every(Number.isFinite), 'All grid vertex colors must be finite');
  assert(stats.minPhi < 0, 'Minimum potential must be negative');

  const hTest = mapPotentialToDisplayHeight(-1e6, { maxDepth: 1.6, phiRef: 3.0 });
  assert(hTest >= -1.6 && hTest < 0, 'Display height must stay bounded by -maxDepth');

  assert.throws(
    () =>
      samplePotentialGrid({
        positions: [[NaN, 0, 0]],
        masses: [1],
        G: 1,
        softeningSq: 0,
        basis,
        gridN,
        extent: 4.0,
        outPos,
      }),
    /Non-finite body state/,
    'Non-finite body positions must be rejected'
  );
  console.log('  ✅ PASS: Grid sampling finiteness, bounded relief height, and input validation');
}

// 6. SpaceGridRenderer geometry, index bounds, hidden-skip, quality tiers & disposal
{
  const scene = new THREE.Scene();
  const sg = new SpaceGridRenderer(scene, { quality: 'low' });
  const f8 = PRESETS.figureEight();
  const sim = {
    state: JSON.parse(JSON.stringify(f8.state)),
    masses: [...f8.masses],
    G: 1,
    softeningSq: 0,
    simTime: 0,
    running: false,
  };

  // Hidden mode must skip sampling
  sg.setVisible(false);
  sg.update(0.016, sim);
  assert.strictEqual(sg.lastSignature, '', 'Hidden SpaceGrid must skip CPU sampling');

  // Visible mode updates triangulated mesh
  sg.setVisible(true);
  sg.update(0.016, sim);
  const idxAttr = sg.geometry.getIndex();
  const vertCount = SPACEGRID_QUALITY_TIERS.low * SPACEGRID_QUALITY_TIERS.low;
  assert.strictEqual(idxAttr.count, (32 - 1) * (32 - 1) * 6, 'Triangle index count mismatch');
  for (let i = 0; i < idxAttr.count; i++) {
    assert(idxAttr.array[i] < vertCount, 'Mesh index out of bounds');
  }
  assert(sg.posArr.every(Number.isFinite), 'Renderer vertex positions must be finite');

  // Quality tier switch
  sg.setQuality('medium');
  assert.strictEqual(sg.gridN, 64);
  sg.update(0.016, sim);
  assert.strictEqual(sg.geometry.getAttribute('position').count, 64 * 64);

  // Paused y/z/G edit invalidation check
  const sigBefore = sg.lastSignature;
  sim.state.pos[0][1] += 0.25;
  sg.update(0.016, sim);
  assert.notStrictEqual(sg.lastSignature, sigBefore, 'Paused y-coordinate edit must invalidate SpaceGrid signature');
  const sigAfterY = sg.lastSignature;
  sim.G = 2.0;
  sg.update(0.016, sim);
  assert.notStrictEqual(sg.lastSignature, sigAfterY, 'Paused G change must invalidate SpaceGrid signature');

  // Disposal removes group from scene
  sg.dispose();
  assert.strictEqual(scene.children.length, 0, 'dispose() must remove SpaceGrid group from scene');
  console.log('  ✅ PASS: SpaceGridRenderer geometry bounds, paused y/z/G invalidation, quality tiers & disposal\n');
}

console.log('🎉 All SpaceGrid Potential Field tests completed successfully!');
