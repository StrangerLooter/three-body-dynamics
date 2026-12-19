/**
 * Reproducible Parameter-Space Chaos Map Generator
 *
 * Samples bounded 2D grids over approved dynamical parameters using
 * `runPerturbationExperiment`, preserving exact cell reproduction metadata,
 * explicit `unknown` / `numerical_failure` counts, and JSON/CSV-safe summaries.
 */

import { toBarycentricFrame } from '../../../physics/index.js';
import {
  CHAOS_SCHEMA_VERSION,
  validateChaosMapConfig,
  sanitizeChaosCsvCell,
} from '../schemas/chaosSchema.js';
import { resolveChaosBaseConfig, runPerturbationExperiment } from './perturbationRunner.js';

function linspace(min, max, steps) {
  if (steps === 1) return [min];
  const out = new Array(steps);
  const delta = (max - min) / (steps - 1);
  for (let i = 0; i < steps; i++) {
    out[i] = min + i * delta;
  }
  return out;
}

function applyAxisParam(spec, paramName, value) {
  if (paramName === 'massRatio') {
    spec.masses = [spec.masses[0] * value, spec.masses[1], spec.masses[2]];
  } else if (paramName === 'separationScale') {
    spec.initialState = {
      pos: spec.initialState.pos.map((p) => [p[0] * value, p[1] * value, p[2] * value]),
      vel: spec.initialState.vel.map((v) => [v[0], v[1], v[2]]),
    };
  } else if (paramName === 'velocityScale') {
    spec.initialState = {
      pos: spec.initialState.pos.map((p) => [p[0], p[1], p[2]]),
      vel: spec.initialState.vel.map((v) => [v[0] * value, v[1] * value, v[2] * value]),
    };
  } else if (paramName === 'perturbationMagnitude') {
    spec.perturbationMagnitude = value;
  } else if (paramName === 'angularMomentumScale') {
    // Rotate velocities slightly out-of-plane / tangentially scaled by factor while keeping COM frame
    const scaledVel = spec.initialState.vel.map((v) => [v[0] * value, v[1] * value, v[2]]);
    spec.initialState = toBarycentricFrame(spec.initialState.pos, scaledVel, spec.masses);
  }
}

/**
 * Generate a bounded, reproducible 2D chaos map over `xAxis` x `yAxis`.
 */
export function generateChaosMap(mapConfig, { signal = null, onProgress = null } = {}) {
  const check = validateChaosMapConfig(mapConfig);
  if (!check.ok) {
    throw new Error(`Invalid chaos map config: ${check.errors.join('; ')}`);
  }

  const base = resolveChaosBaseConfig(mapConfig);
  const xValues = linspace(mapConfig.xAxis.min, mapConfig.xAxis.max, mapConfig.xAxis.steps);
  const yValues = linspace(mapConfig.yAxis.min, mapConfig.yAxis.max, mapConfig.yAxis.steps);
  const totalCells = xValues.length * yValues.length;

  const cells = [];
  const outcomeCounts = {
    bound_like: 0,
    escape_observed: 0,
    close_encounter: 0,
    collision_or_singularity: 0,
    numerical_failure: 0,
    unknown: 0,
  };
  let cancelled = false;
  let cellIdx = 0;

  for (let yi = 0; yi < yValues.length; yi++) {
    for (let xi = 0; xi < xValues.length; xi++) {
      if (signal?.aborted) {
        cancelled = true;
        break;
      }

      const xVal = xValues[xi];
      const yVal = yValues[yi];
      const cellSeed = (mapConfig.seed + yi * 1009 + xi * 37) | 0;

      const cellSpec = {
        experimentId: `${mapConfig.mapId || 'chaos_map'}_r${yi}_c${xi}`,
        method: mapConfig.method || 'benettin_renormalized',
        presetKey: base.presetKey,
        unitKey: base.unitKey,
        masses: [...base.masses],
        G: base.G,
        softeningSq: base.softeningSq,
        initialState: {
          pos: base.initialState.pos.map((p) => [p[0], p[1], p[2]]),
          vel: base.initialState.vel.map((v) => [v[0], v[1], v[2]]),
        },
        integrator: mapConfig.integrator || 'dopri45',
        dt: mapConfig.dt ?? 0.01,
        duration: mapConfig.duration ?? 1.0,
        seed: cellSeed,
        perturbationMagnitude: mapConfig.perturbationMagnitude ?? 1e-6,
        renormEvery: mapConfig.renormEvery ?? 20,
        ...(mapConfig.closeEncounterFactor !== undefined ? { closeEncounterFactor: mapConfig.closeEncounterFactor } : {}),
        ...(mapConfig.escapeFactor !== undefined ? { escapeFactor: mapConfig.escapeFactor } : {}),
        ...(mapConfig.collisionFactor !== undefined ? { collisionFactor: mapConfig.collisionFactor } : {}),
        ...(mapConfig.energyFailThreshold !== undefined ? { energyFailThreshold: mapConfig.energyFailThreshold } : {}),
        ...(mapConfig.rtol !== undefined ? { rtol: mapConfig.rtol } : {}),
        ...(mapConfig.atolPosition !== undefined ? { atolPosition: mapConfig.atolPosition } : {}),
        ...(mapConfig.atolVelocity !== undefined ? { atolVelocity: mapConfig.atolVelocity } : {}),
        ...(mapConfig.dtMin !== undefined ? { dtMin: mapConfig.dtMin } : {}),
        ...(mapConfig.dtMax !== undefined ? { dtMax: mapConfig.dtMax } : {}),
        recordSeries: false,
      };

      applyAxisParam(cellSpec, mapConfig.xAxis.param, xVal);
      applyAxisParam(cellSpec, mapConfig.yAxis.param, yVal);

      const result = runPerturbationExperiment(cellSpec, { signal });
      if (result.terminationReason === 'cancelled') {
        cancelled = true;
        break;
      }
      const outcome = result.referenceOutcome || 'unknown';
      outcomeCounts[outcome] = (outcomeCounts[outcome] ?? 0) + 1;

      const reproductionSpec = {
        presetKey: cellSpec.presetKey,
        unitKey: cellSpec.unitKey,
        masses: cellSpec.masses,
        G: cellSpec.G,
        softeningSq: cellSpec.softeningSq,
        integrator: cellSpec.integrator,
        dt: cellSpec.dt,
        duration: cellSpec.duration,
        seed: cellSpec.seed,
        perturbationMagnitude: cellSpec.perturbationMagnitude,
        renormEvery: cellSpec.renormEvery,
        method: cellSpec.method,
        initialState: cellSpec.initialState,
        ...(result.config?.closeEncounterFactor !== undefined ? { closeEncounterFactor: result.config.closeEncounterFactor } : {}),
        ...(result.config?.escapeFactor !== undefined ? { escapeFactor: result.config.escapeFactor } : {}),
        ...(result.config?.collisionFactor !== undefined ? { collisionFactor: result.config.collisionFactor } : {}),
        ...(result.config?.energyFailThreshold !== undefined ? { energyFailThreshold: result.config.energyFailThreshold } : {}),
        ...(result.config?.rtol !== undefined ? { rtol: result.config.rtol } : {}),
        ...(result.config?.atolPosition !== undefined ? { atolPosition: result.config.atolPosition } : {}),
        ...(result.config?.atolVelocity !== undefined ? { atolVelocity: result.config.atolVelocity } : {}),
        ...(result.config?.dtMin !== undefined ? { dtMin: result.config.dtMin } : {}),
        ...(result.config?.dtMax !== undefined ? { dtMax: result.config.dtMax } : {}),
      };

      cells.push({
        cellId: cellSpec.experimentId,
        xi,
        yi,
        xValue: xVal,
        yValue: yVal,
        seed: cellSeed,
        methodLabel: 'reference-numerical',
        terminationReason: result.terminationReason,
        referenceOutcome: outcome,
        metricType: result.metricType,
        lyapunovEstimate: result.metrics?.finiteTimeLyapunovEstimate ?? null,
        divergenceRate: result.metrics?.finiteTimeDivergenceRate ?? null,
        maxAbsRelEnergyError: result.metrics?.maxAbsRelEnergyError ?? null,
        maxAngularMomentumDrift: result.metrics?.maxAngularMomentumDrift ?? null,
        minPairDistance: result.metrics?.minPairDistance ?? null,
        maxPairDistance: result.metrics?.maxPairDistance ?? null,
        characteristicScales: result.characteristicScales,
        error: result.error || null,
        reproductionSpec,
      });

      cellIdx++;
      if (typeof onProgress === 'function') {
        onProgress({ completed: cellIdx, total: totalCells, xi, yi, outcome });
      }
    }
    if (cancelled) break;
  }

  return {
    schemaVersion: CHAOS_SCHEMA_VERSION,
    mapId: mapConfig.mapId || `chaos_map_${base.presetKey}_s${mapConfig.seed}`,
    methodLabel: 'reference-numerical',
    isMathematicalProof: false,
    disclaimer:
      'Finite-window parameter-space map from numerical perturbation experiments; not a mathematical proof of chaos, ergodicity, or long-term stability.',
    metadata: {
      presetKey: base.presetKey,
      unitKey: base.unitKey,
      seed: mapConfig.seed,
      method: mapConfig.method || 'benettin_renormalized',
      integrator: mapConfig.integrator || 'dopri45',
      dt: mapConfig.dt ?? 0.01,
      duration: mapConfig.duration ?? 1.0,
      softeningSq: base.softeningSq,
      xAxis: { ...mapConfig.xAxis, values: xValues },
      yAxis: { ...mapConfig.yAxis, values: yValues },
    },
    summary: {
      totalPlanned: totalCells,
      completedCells: cells.length,
      cancelled,
      outcomeCounts,
      numericalFailureCount: outcomeCounts.numerical_failure + outcomeCounts.collision_or_singularity,
      unknownCount: outcomeCounts.unknown,
    },
    cells,
  };
}

/**
 * Serialize a chaos map result into formula-safe CSV text.
 */
export function chaosMapToCSV(mapResult) {
  const headers = [
    'cellId',
    'xi',
    'yi',
    mapResult.metadata.xAxis.param,
    mapResult.metadata.yAxis.param,
    'seed',
    'methodLabel',
    'terminationReason',
    'referenceOutcome',
    'lyapunovEstimate',
    'divergenceRate',
    'maxAbsRelEnergyError',
    'maxAngularMomentumDrift',
    'minPairDistance',
    'maxPairDistance',
    'LStar',
    'TStar',
  ];
  const lines = [headers.join(',')];
  for (const c of mapResult.cells) {
    const row = [
      c.cellId,
      c.xi,
      c.yi,
      c.xValue,
      c.yValue,
      c.seed,
      c.methodLabel,
      c.terminationReason,
      c.referenceOutcome,
      c.lyapunovEstimate ?? '',
      c.divergenceRate ?? '',
      c.maxAbsRelEnergyError ?? '',
      c.maxAngularMomentumDrift ?? '',
      c.minPairDistance ?? '',
      c.maxPairDistance ?? '',
      c.characteristicScales?.LStar ?? '',
      c.characteristicScales?.TStar ?? '',
    ];
    lines.push(row.map(sanitizeChaosCsvCell).join(','));
  }
  return lines.join('\n') + '\n';
}
