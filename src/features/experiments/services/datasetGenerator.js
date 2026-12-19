/**
 * Deterministic Classical Reference Trajectory & Dataset Generator
 *
 * Calls the authoritative `src/physics/*` core directly without modifying it.
 * Enforces explicit `stepPolicy` (never silently mixes `closeFactor`),
 * explicit `softeningConvention: 'plummer_epsilon_squared'`, explicit
 * `characteristicScales`, `AbortSignal` cancellation, and honest
 * `terminationReason` labeling for failure trajectories.
 */

import {
  SOFTENING_SQ,
  PRESETS,
  computeAccelerations,
  integrateStep,
  stepDOPRI45,
  stepDoubling,
  computeNextAdaptiveDt,
  evaluateDenseHermite,
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  computeCOM,
  computePairDistances,
  computeRelativeEnergyError,
  computeCharacteristicScales,
  createSeededRNG,
  vSub,
  vLen,
} from '../../../physics/index.js';
import { getPresetProvenance } from '../../../constants/presetMetadata.js';
import {
  DATASET_SCHEMA_VERSION,
  SOFTENING_CONVENTION,
  METHOD_BADGE_REFERENCE,
  EXPECTED_BODY_COUNT,
  ALLOWED_STEP_POLICIES,
  ALLOWED_SAMPLE_MODES,
  DATASET_LIMITS,
  computeDatasetChecksum,
} from '../schemas/experimentSchema.js';
import { assignGroupedSplits } from './groupedSplit.js';

export const GENERATOR_VERSION = '1.0.0';

function cloneVec3(v) {
  return [v[0], v[1], v[2]];
}

function cloneState(s) {
  return {
    pos: s.pos.map(cloneVec3),
    vel: s.vel.map(cloneVec3),
  };
}

function isStateFinite(state) {
  if (!state || !Array.isArray(state.pos) || !Array.isArray(state.vel)) return false;
  if (state.pos.length !== EXPECTED_BODY_COUNT || state.vel.length !== EXPECTED_BODY_COUNT) return false;
  for (let i = 0; i < EXPECTED_BODY_COUNT; i++) {
    const p = state.pos[i];
    const v = state.vel[i];
    if (
      !Array.isArray(p) || p.length !== 3 || !p.every((x) => typeof x === 'number' && Number.isFinite(x)) ||
      !Array.isArray(v) || v.length !== 3 || !v.every((x) => typeof x === 'number' && Number.isFinite(x))
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Compute characteristic length scale from an initial configuration (RMS distance from COM),
 * falling back to 1.0 if degenerate.
 */
export function inferCharacteristicLength(state, masses) {
  if (!isStateFinite(state) || !Array.isArray(masses) || masses.length !== EXPECTED_BODY_COUNT) {
    return 1.0;
  }
  const com = computeCOM(state, masses);
  let sumSq = 0;
  for (let i = 0; i < EXPECTED_BODY_COUNT; i++) {
    const d = vSub(state.pos[i], com);
    sumSq += d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  }
  const rms = Math.sqrt(sumSq / EXPECTED_BODY_COUNT);
  return Number.isFinite(rms) && rms > 1e-9 ? rms : 1.0;
}

function detectUnitKey(preset) {
  const unitStr = String(preset?.units || '').toLowerCase();
  if (unitStr.includes('au') || (preset?.G && Math.abs(preset.G - 4 * Math.PI * Math.PI) < 1e-6)) {
    return 'astronomical';
  }
  return 'normalized';
}

function buildSample(t, state, masses, G, softeningSq) {
  const acc = computeAccelerations(state.pos, masses, G, softeningSq);
  const energy = computeEnergy(state, masses, G, softeningSq);
  const P = computeMomentum(state, masses);
  const L = computeAngularMomentum(state, masses);
  const com = computeCOM(state, masses);
  const dists = computePairDistances(state);
  return {
    t,
    pos: state.pos.map(cloneVec3),
    vel: state.vel.map(cloneVec3),
    acc: acc.map(cloneVec3),
    diagnostics: {
      KE: energy.KE,
      PE: energy.PE,
      Etot: energy.total,
      P: cloneVec3(P),
      L: cloneVec3(L),
      com: cloneVec3(com),
      d01: dists.pairs.d01,
      d02: dists.pairs.d02,
      d12: dists.pairs.d12,
    },
    _minD: dists.min,
    _maxD: dists.max,
  };
}

function isSampleFinite(sample) {
  if (!Number.isFinite(sample.t)) return false;
  for (let i = 0; i < EXPECTED_BODY_COUNT; i++) {
    if (!sample.pos[i].every(Number.isFinite)) return false;
    if (!sample.vel[i].every(Number.isFinite)) return false;
    if (!sample.acc[i].every(Number.isFinite)) return false;
  }
  const d = sample.diagnostics;
  return (
    Number.isFinite(d.KE) &&
    Number.isFinite(d.PE) &&
    Number.isFinite(d.Etot) &&
    d.P.every(Number.isFinite) &&
    d.L.every(Number.isFinite) &&
    d.com.every(Number.isFinite) &&
    Number.isFinite(d.d01) &&
    Number.isFinite(d.d02) &&
    Number.isFinite(d.d12)
  );
}

function stripInternalSampleFields(sample) {
  return {
    t: sample.t,
    pos: sample.pos,
    vel: sample.vel,
    acc: sample.acc,
    diagnostics: sample.diagnostics,
  };
}

/**
 * Recompute conservation drift & distance summaries strictly from recorded samples.
 */
export function computeDriftSummary(samples, energyScale = 1e-6) {
  if (!Array.isArray(samples) || samples.length === 0) {
    return {
      sampleCount: 0,
      initialEnergy: null,
      finalEnergy: null,
      maxAbsRelEnergyError: 0,
      finalRelEnergyError: 0,
      maxMomentumDrift: 0,
      maxAngularMomentumDrift: 0,
      maxComDrift: 0,
      minPairDistance: null,
      maxPairDistance: null,
    };
  }
  const d0 = samples[0].diagnostics;
  const E0 = d0.Etot;
  const P0 = d0.P;
  const L0 = d0.L;
  const C0 = d0.com;

  let maxAbsRelEnergyError = 0;
  let maxMomentumDrift = 0;
  let maxAngularMomentumDrift = 0;
  let maxComDrift = 0;
  let minPairDistance = Infinity;
  let maxPairDistance = 0;

  for (const s of samples) {
    const d = s.diagnostics;
    const relE = computeRelativeEnergyError(d.Etot, E0, energyScale);
    if (relE > maxAbsRelEnergyError) maxAbsRelEnergyError = relE;

    const dP = vLen(vSub(d.P, P0));
    if (dP > maxMomentumDrift) maxMomentumDrift = dP;

    const dL = vLen(vSub(d.L, L0));
    if (dL > maxAngularMomentumDrift) maxAngularMomentumDrift = dL;

    const dC = vLen(vSub(d.com, C0));
    if (dC > maxComDrift) maxComDrift = dC;

    const dMin = Math.min(d.d01, d.d02, d.d12);
    const dMax = Math.max(d.d01, d.d02, d.d12);
    if (dMin < minPairDistance) minPairDistance = dMin;
    if (dMax > maxPairDistance) maxPairDistance = dMax;
  }

  const finalE = samples[samples.length - 1].diagnostics.Etot;
  return {
    sampleCount: samples.length,
    initialEnergy: E0,
    finalEnergy: finalE,
    maxAbsRelEnergyError,
    finalRelEnergyError: computeRelativeEnergyError(finalE, E0, energyScale),
    maxMomentumDrift,
    maxAngularMomentumDrift,
    maxComDrift,
    minPairDistance: Number.isFinite(minPairDistance) ? minPairDistance : null,
    maxPairDistance,
  };
}

function applyInitialPerturbation(state, rng, posPerturb = 0, velPerturb = 0) {
  if (!posPerturb && !velPerturb) return cloneState(state);
  return {
    pos: state.pos.map((p) => [
      p[0] + (posPerturb ? (rng() * 2 - 1) * posPerturb : 0),
      p[1] + (posPerturb ? (rng() * 2 - 1) * posPerturb : 0),
      p[2] + (posPerturb ? (rng() * 2 - 1) * posPerturb : 0),
    ]),
    vel: state.vel.map((v) => [
      v[0] + (velPerturb ? (rng() * 2 - 1) * velPerturb : 0),
      v[1] + (velPerturb ? (rng() * 2 - 1) * velPerturb : 0),
      v[2] + (velPerturb ? (rng() * 2 - 1) * velPerturb : 0),
    ]),
  };
}

/**
 * Generate one deterministic, fully documented reference trajectory.
 */
export function generateTrajectory(spec = {}, options = {}) {
  const {
    signal = null,
    onProgress = null,
    progressIntervalSamples = 20,
  } = options;

  const presetKey = spec.presetKey || (spec.initialState ? 'custom' : 'figureEight');
  const presetFactory = presetKey !== 'custom' ? PRESETS[presetKey] : null;
  if (presetKey !== 'custom' && typeof presetFactory !== 'function') {
    throw new Error(`Unknown presetKey "${presetKey}"`);
  }
  const preset = presetFactory ? presetFactory() : null;
  const presetMeta = presetKey !== 'custom' ? getPresetProvenance(presetKey) : null;

  const stepPolicy = spec.stepPolicy || 'fixed_unscaled';
  if (!ALLOWED_STEP_POLICIES.includes(stepPolicy)) {
    throw new Error(
      `Unsupported stepPolicy "${stepPolicy}". Datasets must explicitly use one of: ${ALLOWED_STEP_POLICIES.join(', ')}`
    );
  }

  let integrator = spec.integrator;
  if (stepPolicy === 'adaptive_dopri45') {
    if (integrator && integrator !== 'dopri45') {
      throw new Error(`stepPolicy "adaptive_dopri45" requires integrator "dopri45", got "${integrator}"`);
    }
    integrator = 'dopri45';
  } else if (stepPolicy === 'adaptive_rk4_sd') {
    if (integrator && integrator !== 'stepDoubling') {
      throw new Error(`stepPolicy "adaptive_rk4_sd" requires integrator "stepDoubling", got "${integrator}"`);
    }
    integrator = 'stepDoubling';
  } else {
    integrator = integrator || 'yoshida4';
    if (!['euler', 'verlet', 'leapfrog', 'rk4', 'yoshida4'].includes(integrator)) {
      throw new Error(`stepPolicy "fixed_unscaled" does not support integrator "${integrator}"`);
    }
  }

  const masses = [...(spec.masses ?? preset?.masses ?? [1, 1, 1])];
  if (masses.length !== EXPECTED_BODY_COUNT || !masses.every((m) => typeof m === 'number' && Number.isFinite(m) && m > 0)) {
    throw new Error(`Invalid masses: expected ${EXPECTED_BODY_COUNT} finite positive numbers`);
  }

  const G = spec.G ?? preset?.G ?? 1;
  if (typeof G !== 'number' || !Number.isFinite(G) || G <= 0) {
    throw new Error(`Invalid gravitational constant G=${G}`);
  }

  const softeningSq = spec.softeningSq ?? preset?.softeningSq ?? SOFTENING_SQ;
  if (typeof softeningSq !== 'number' || !Number.isFinite(softeningSq) || softeningSq < 0) {
    throw new Error(`Invalid softeningSq=${softeningSq} (must be finite >= 0)`);
  }
  const softeningLength = Math.sqrt(softeningSq);

  const unitKey = spec.unitKey || detectUnitKey(preset);
  const seed = Number.isInteger(spec.seed) ? spec.seed : 1337;
  const rng = createSeededRNG(seed);

  const baseState = spec.initialState ? cloneState(spec.initialState) : cloneState(preset.state);
  const posPerturb = spec.posPerturbation ?? 0;
  const velPerturb = spec.velPerturbation ?? 0;
  const initialState = applyInitialPerturbation(baseState, rng, posPerturb, velPerturb);

  const LStar = spec.LStar ?? inferCharacteristicLength(initialState, masses);
  const rawScales = computeCharacteristicScales({
    masses,
    LStar,
    G,
    unitKey,
  });
  const characteristicScales = {
    ...rawScales,
    units: rawScales.units ? { ...rawScales.units } : undefined,
  };

  const dt = spec.dt ?? preset?.dtDefault ?? 0.01;
  const duration = spec.duration ?? 2.0;
  const sampleEvery = spec.sampleEvery ?? Math.max(dt, duration / 40);
  if (!Number.isFinite(dt) || dt <= 0 || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(sampleEvery) || sampleEvery <= 0) {
    throw new Error(`Invalid time parameters: dt=${dt}, duration=${duration}, sampleEvery=${sampleEvery}`);
  }

  const sampleMode = spec.sampleMode ?? 'exact_step';
  if (!ALLOWED_SAMPLE_MODES.includes(sampleMode)) {
    throw new Error(
      `Unsupported sampleMode "${sampleMode}". Use one of: ${ALLOWED_SAMPLE_MODES.join(', ')}`
    );
  }
  if (sampleMode === 'dense_hermite' && stepPolicy !== 'adaptive_dopri45') {
    throw new Error(`sampleMode "dense_hermite" is only supported for stepPolicy "adaptive_dopri45"`);
  }

  const dtMin = spec.dtMin ?? Math.min(dt / 20, 1e-5);
  const dtMax = spec.dtMax ?? (
    stepPolicy === 'adaptive_dopri45' && sampleMode === 'dense_hermite'
      ? Math.max(dt, sampleEvery / 4)
      : Math.max(dt * 4, sampleEvery)
  );
  const rtol = spec.rtol ?? spec.tolerance ?? 1e-7;
  const atolPosition = spec.atolPosition ?? spec.tolerance ?? 1e-7;
  const atolVelocity = spec.atolVelocity ?? spec.tolerance ?? 1e-7;
  const collisionRadius = spec.collisionRadius ?? null;
  const escapeRadius = spec.escapeRadius ?? null;
  const maxSteps = spec.maxSteps ?? (
    stepPolicy === 'fixed_unscaled'
      ? DATASET_LIMITS.MAX_FIXED_STEPS
      : DATASET_LIMITS.MAX_ADAPTIVE_ITERATIONS
  );

  if (stepPolicy !== 'fixed_unscaled') {
    if (!Number.isFinite(dtMin) || dtMin <= 0 || !Number.isFinite(dtMax) || dtMax <= 0) {
      throw new Error(`Invalid adaptive step bounds: dtMin=${dtMin}, dtMax=${dtMax} (must be finite > 0)`);
    }
    if (dtMin > dtMax) {
      throw new Error(`Invalid adaptive step bounds: dtMin (${dtMin}) cannot exceed dtMax (${dtMax})`);
    }
    if (!Number.isFinite(rtol) || rtol < 0) {
      throw new Error(`Invalid adaptive rtol=${rtol} (must be finite >= 0)`);
    }
    if (!Number.isFinite(atolPosition) || atolPosition <= 0 || !Number.isFinite(atolVelocity) || atolVelocity <= 0) {
      throw new Error(`Invalid adaptive absolute tolerances: atolPosition=${atolPosition}, atolVelocity=${atolVelocity}`);
    }
  }

  const id = spec.id || `${presetKey}_${integrator}_s${seed}`;
  const splitGroup = {
    familyId: spec.splitGroup?.familyId || presetMeta?.family || presetKey,
    regimeId: spec.splitGroup?.regimeId || (presetMeta?.family || 'custom'),
    seed: Number.isInteger(spec.splitGroup?.seed) ? spec.splitGroup.seed : seed,
  };

  const config = {
    presetKey,
    unitKey,
    frame: spec.frame || preset?.frame || 'Barycentric 3D',
    masses,
    G,
    softeningConvention: SOFTENING_CONVENTION,
    softeningSq,
    softeningLength,
    characteristicScales,
    integrator,
    stepPolicy,
    dt,
    duration,
    sampleEvery,
    seed,
    posPerturbation: posPerturb,
    velPerturbation: velPerturb,
    collisionRadius,
    escapeRadius,
    ...(stepPolicy !== 'fixed_unscaled'
      ? {
          dtMin,
          dtMax,
          rtol,
          atolPosition,
          atolVelocity,
          ...(stepPolicy === 'adaptive_dopri45' ? { sampleMode } : {}),
        }
      : {}),
  };

  const provenance = {
    source: spec.provenance?.source || preset?.provenance?.source || presetMeta?.source || 'Internal classical reference generator',
    modelScope: spec.provenance?.modelScope || 'Newtonian 3-body point-mass gravity (Plummer epsilon^2 softening when softeningSq > 0)',
    presetKey,
    verificationStatus: spec.provenance?.verificationStatus || presetMeta?.verificationStatus || 'custom-unverified',
    methodLabel: METHOD_BADGE_REFERENCE,
    generatorVersion: GENERATOR_VERSION,
    runtime: typeof navigator !== 'undefined' ? 'browser' : 'node',
  };

  const samples = [];
  let state = cloneState(initialState);
  let t = 0;
  let acceptedSteps = 0;
  let rejectedSteps = 0;
  let forceEvaluations = 0;
  let terminationReason = 'completed';
  let terminationDetail = null;

  const evalCostMap = { euler: 1, verlet: 2, leapfrog: 2, rk4: 4, yoshida4: 4, dopri45: 7, stepDoubling: 12 };
  const checkEvents = (curState, curT) => {
    if (collisionRadius != null) {
      const dists = computePairDistances(curState);
      if (dists.min < collisionRadius) {
        terminationReason = 'collision';
        terminationDetail = `minPairDistance ${dists.min.toExponential(3)} < collisionRadius ${collisionRadius} at t=${curT.toFixed(6)}`;
        return true;
      }
    }
    if (escapeRadius != null) {
      for (let i = 0; i < EXPECTED_BODY_COUNT; i++) {
        const r = vLen(curState.pos[i]);
        if (r > escapeRadius) {
          terminationReason = 'escape';
          terminationDetail = `body ${i} radius ${r.toExponential(3)} > escapeRadius ${escapeRadius} at t=${curT.toFixed(6)}`;
          return true;
        }
      }
    }
    return false;
  };

  // Pre-flight checks: cancellation & finiteness
  if (signal?.aborted) {
    terminationReason = 'cancelled';
    terminationDetail = 'Aborted before integration started';
  } else if (!isStateFinite(state)) {
    terminationReason = 'non_finite';
    terminationDetail = 'Initial state contains non-finite values or invalid shape';
  } else {
    try {
      const s0 = buildSample(0, state, masses, G, softeningSq);
      if (!isSampleFinite(s0)) {
        terminationReason = 'non_finite';
        terminationDetail = 'Initial diagnostics/accelerations are non-finite';
      } else {
        samples.push(stripInternalSampleFields(s0));
      }
    } catch (err) {
      if (err?.code === 'PHYSICS_SINGULARITY') {
        terminationReason = 'singularity';
        terminationDetail = err.message;
      } else {
        throw err;
      }
    }
  }

  // Main integration loop (explicit stepPolicy, zero silent closeFactor)
  if (terminationReason === 'completed') {
    const epsT = Math.min(1e-12, duration * 1e-9);
    let nextSampleT = sampleEvery;
    let lastSampledT = 0;

    try {
      if (stepPolicy === 'fixed_unscaled') {
        const requiredSteps = Math.ceil(duration / dt - 1e-12);
        if (requiredSteps > maxSteps) {
          throw new Error(
            `fixed_unscaled trajectory requires ${requiredSteps} steps, exceeding maxSteps=${maxSteps}`
          );
        }
        const totalSteps = requiredSteps;
        for (let stepIdx = 1; stepIdx <= totalSteps; stepIdx++) {
          if (signal?.aborted) {
            terminationReason = 'cancelled';
            terminationDetail = `Aborted at t=${t.toFixed(6)}`;
            break;
          }
          const h = stepIdx === totalSteps ? Math.min(dt, duration - t) : dt;
          if (h <= epsT) break;

          const nextState = integrateStep(state, masses, G, h, integrator, softeningSq);
          forceEvaluations += evalCostMap[integrator];
          if (!isStateFinite(nextState)) {
            terminationReason = 'non_finite';
            terminationDetail = `Non-finite state encountered at t=${(t + h).toFixed(6)}`;
            break;
          }

          state = nextState;
          t += h;
          acceptedSteps++;

          if (checkEvents(state, t)) {
            if (t > lastSampledT + epsT) {
              const evtSample = buildSample(t, state, masses, G, softeningSq);
              if (isSampleFinite(evtSample)) {
                samples.push(stripInternalSampleFields(evtSample));
                lastSampledT = t;
              }
            }
            break;
          }

          const shouldSample = t + epsT >= nextSampleT || Math.abs(t - duration) <= epsT;
          if (shouldSample && t > lastSampledT + epsT && samples.length < DATASET_LIMITS.MAX_SAMPLES_PER_TRAJECTORY) {
            const sample = buildSample(t, state, masses, G, softeningSq);
            if (!isSampleFinite(sample)) {
              terminationReason = 'non_finite';
              terminationDetail = `Non-finite diagnostic/acceleration at t=${t.toFixed(6)}`;
              break;
            }
            samples.push(stripInternalSampleFields(sample));
            lastSampledT = t;
            while (nextSampleT <= t + epsT) nextSampleT += sampleEvery;

            if (onProgress && samples.length % progressIntervalSamples === 0) {
              onProgress({ id, t, duration, fraction: Math.min(1, t / duration), samples: samples.length });
            }
          }
        }
      } else {
        // Adaptive DOPRI45 or RK4 step-doubling with explicit characteristicScales
        const adaptiveFn = stepPolicy === 'adaptive_dopri45' ? stepDOPRI45 : stepDoubling;
        const tolOpts = {
          softeningSq,
          atolPosition,
          atolVelocity,
          rtol,
          LStar: characteristicScales.LStar,
          TStar: characteristicScales.TStar,
        };
        let h = Math.min(dtMax, Math.max(dtMin, dt));
        let iter = 0;

        while (t < duration - epsT && iter < maxSteps) {
          iter++;
          if (signal?.aborted) {
            terminationReason = 'cancelled';
            terminationDetail = `Aborted at t=${t.toFixed(6)}`;
            break;
          }

          const useDenseOutput = stepPolicy === 'adaptive_dopri45' && sampleMode === 'dense_hermite';
          const remainingToEnd = duration - t;
          const remainingToSample = useDenseOutput
            ? remainingToEnd
            : Math.max(epsT, nextSampleT - t);
          const hAttempt = Math.min(h, remainingToEnd, remainingToSample);
          const isBoundaryClamped = !useDenseOutput && hAttempt < Math.min(h, remainingToEnd) - 1e-12;
          const isTerminalPartial = hAttempt < dtMin - 1e-12;

          const stepOut = adaptiveFn(state, masses, G, hAttempt, tolOpts);
          forceEvaluations += evalCostMap[integrator];

          if (!Number.isFinite(stepOut.err) || !isStateFinite(stepOut.result)) {
            if (!isTerminalPartial && hAttempt > dtMin + 1e-12) {
              rejectedSteps++;
              h = Math.max(dtMin, computeNextAdaptiveDt(hAttempt, Infinity, dtMin, dtMax));
              continue;
            }
            terminationReason = 'non_finite';
            terminationDetail = `Non-finite adaptive step at t=${t.toFixed(6)}`;
            break;
          }

          if (stepOut.err > 1.0) {
            if (!isTerminalPartial && hAttempt > dtMin + 1e-12) {
              rejectedSteps++;
              h = Math.max(dtMin, computeNextAdaptiveDt(hAttempt, stepOut.err, dtMin, dtMax));
              continue;
            }
            terminationReason = 'adaptive_failure';
            terminationDetail = `Adaptive tolerance not met at dtMin=${dtMin} (err=${stepOut.err.toExponential(3)}) at t=${t.toFixed(6)}`;
            break;
          }

          const prevT = t;
          const nextT = prevT + hAttempt;

          // Emit dense-output samples only when explicitly opted into dense_hermite mode
          if (useDenseOutput && stepOut.dense) {
            while (nextSampleT <= nextT + epsT && nextSampleT <= duration + epsT) {
              const targetT = Math.min(nextSampleT, duration);
              if (targetT > lastSampledT + epsT && samples.length < DATASET_LIMITS.MAX_SAMPLES_PER_TRAJECTORY) {
                const theta = (targetT - prevT) / hAttempt;
                const interp = evaluateDenseHermite(stepOut.dense, theta);
                if (!isStateFinite(interp)) {
                  terminationReason = 'non_finite';
                  terminationDetail = `Non-finite dense Hermite sample at t=${targetT.toFixed(6)}`;
                  break;
                }
                const sample = buildSample(targetT, interp, masses, G, softeningSq);
                if (!isSampleFinite(sample)) {
                  terminationReason = 'non_finite';
                  terminationDetail = `Non-finite diagnostic/acceleration at t=${targetT.toFixed(6)}`;
                  break;
                }
                samples.push(stripInternalSampleFields(sample));
                lastSampledT = targetT;
                if (onProgress && samples.length % progressIntervalSamples === 0) {
                  onProgress({ id, t: targetT, duration, fraction: Math.min(1, targetT / duration), samples: samples.length });
                }
              }
              nextSampleT += sampleEvery;
            }
            if (terminationReason !== 'completed') break;
          }

          state = stepOut.result;
          t = nextT;
          acceptedSteps++;

          if (!useDenseOutput) {
            const shouldSample = t + epsT >= nextSampleT || Math.abs(t - duration) <= epsT;
            if (shouldSample && t > lastSampledT + epsT && samples.length < DATASET_LIMITS.MAX_SAMPLES_PER_TRAJECTORY) {
              const sample = buildSample(t, state, masses, G, softeningSq);
              if (!isSampleFinite(sample)) {
                terminationReason = 'non_finite';
                terminationDetail = `Non-finite diagnostic/acceleration at t=${t.toFixed(6)}`;
                break;
              }
              samples.push(stripInternalSampleFields(sample));
              lastSampledT = t;
              while (nextSampleT <= t + epsT) nextSampleT += sampleEvery;
              if (onProgress && samples.length % progressIntervalSamples === 0) {
                onProgress({ id, t, duration, fraction: Math.min(1, t / duration), samples: samples.length });
              }
            }
          }

          if (checkEvents(state, t)) {
            if (t > lastSampledT + epsT) {
              const evtSample = buildSample(t, state, masses, G, softeningSq);
              if (isSampleFinite(evtSample)) {
                samples.push(stripInternalSampleFields(evtSample));
                lastSampledT = t;
              }
            }
            break;
          }

          if (!isTerminalPartial && (!isBoundaryClamped || stepOut.err < 0.5)) {
            h = computeNextAdaptiveDt(hAttempt, stepOut.err, dtMin, dtMax);
          }
        }

        if (terminationReason === 'completed' && iter >= maxSteps && t < duration - epsT) {
          terminationReason = 'adaptive_failure';
          terminationDetail = `Reached max adaptive iterations (${maxSteps}) at t=${t.toFixed(6)}`;
        }
      }
    } catch (err) {
      if (err?.code === 'PHYSICS_SINGULARITY') {
        terminationReason = 'singularity';
        terminationDetail = err.message;
      } else {
        throw err;
      }
    }
  }

  const finalState = isStateFinite(state) ? cloneState(state) : null;
  const energyScale = Math.max(1e-6, characteristicScales.EStar * 1e-9);
  const driftSummary = computeDriftSummary(samples, energyScale);

  return {
    id,
    split: spec.split || 'unassigned',
    splitGroup,
    config,
    provenance,
    initialState: isStateFinite(initialState) ? cloneState(initialState) : initialState,
    finalState,
    terminationReason,
    terminationDetail,
    samplingCadence: sampleEvery,
    requestedDuration: duration,
    actualDuration: t,
    acceptedSteps,
    rejectedSteps,
    forceEvaluations,
    driftSummary,
    samples,
  };
}

/**
 * Generate a complete, checksummed dataset bundle with leak-free grouped splits.
 */
export async function generateDataset({
  datasetId = 'three-body-dataset-v1',
  description = 'Reproducible classical Newtonian 3-body reference dataset',
  specs = [],
  splitOptions = null,
  createdAt = null,
  maxTotalSamples = DATASET_LIMITS.MAX_TOTAL_SAMPLES,
  signal = null,
  onProgress = null,
} = {}) {
  if (!Array.isArray(specs) || specs.length === 0) {
    throw new Error('generateDataset requires a non-empty specs array');
  }
  if (specs.length > DATASET_LIMITS.MAX_TRAJECTORIES_PER_DATASET) {
    throw new Error(`specs length ${specs.length} exceeds MAX_TRAJECTORIES_PER_DATASET (${DATASET_LIMITS.MAX_TRAJECTORIES_PER_DATASET})`);
  }
  if (!Number.isInteger(maxTotalSamples) || maxTotalSamples <= 0 || maxTotalSamples > DATASET_LIMITS.MAX_TOTAL_SAMPLES) {
    throw new Error(`Invalid maxTotalSamples=${maxTotalSamples} (must be integer in [1, ${DATASET_LIMITS.MAX_TOTAL_SAMPLES}])`);
  }

  const rawTrajectories = [];
  let totalSamples = 0;
  let cancelled = false;

  for (let i = 0; i < specs.length; i++) {
    if (signal?.aborted) {
      cancelled = true;
      break;
    }
    const traj = generateTrajectory(specs[i], {
      signal,
      onProgress: (p) => {
        onProgress?.({ trajectoryIndex: i, trajectoryCount: specs.length, ...p });
      },
    });
    if (totalSamples + traj.samples.length > maxTotalSamples) {
      throw new Error(
        `Dataset generation exceeded maxTotalSamples limit (${totalSamples + traj.samples.length} > ${maxTotalSamples})`
      );
    }
    rawTrajectories.push(traj);
    totalSamples += traj.samples.length;
    if (traj.terminationReason === 'cancelled') {
      cancelled = true;
      break;
    }
    onProgress?.({
      trajectoryIndex: i + 1,
      trajectoryCount: specs.length,
      id: traj.id,
      fraction: (i + 1) / specs.length,
      samples: totalSamples,
    });
  }

  let trajectories = rawTrajectories;
  let splitMetadata = null;
  if (splitOptions && !cancelled && rawTrajectories.length > 0) {
    const splitRes = assignGroupedSplits(rawTrajectories, splitOptions);
    trajectories = splitRes.trajectories;
    splitMetadata = splitRes.splitMetadata;
  }

  const terminationCounts = {};
  const stepPolicyCounts = {};
  let maxRelEnergyDrift = 0;
  for (const tr of trajectories) {
    terminationCounts[tr.terminationReason] = (terminationCounts[tr.terminationReason] || 0) + 1;
    stepPolicyCounts[tr.config.stepPolicy] = (stepPolicyCounts[tr.config.stepPolicy] || 0) + 1;
    if (tr.driftSummary.maxAbsRelEnergyError > maxRelEnergyDrift) {
      maxRelEnergyDrift = tr.driftSummary.maxAbsRelEnergyError;
    }
  }

  const manifest = {
    datasetId,
    description,
    schemaVersion: DATASET_SCHEMA_VERSION,
    generatorVersion: GENERATOR_VERSION,
    createdAt: createdAt ?? 'deterministic',
    softeningConvention: SOFTENING_CONVENTION,
    methodLabel: METHOD_BADGE_REFERENCE,
    trajectoryCount: trajectories.length,
    totalSamples,
    cancelled,
    terminationCounts,
    stepPolicyCounts,
    maxRelEnergyDrift,
    splitMetadata,
    checksumAlgorithm: 'SHA-256',
  };

  const dataset = {
    schemaVersion: DATASET_SCHEMA_VERSION,
    manifest,
    trajectories,
  };
  manifest.checksum = await computeDatasetChecksum(dataset);
  return dataset;
}
