/**
 * Scientific Dataset Validator & Integrity Auditor (v1.0.0)
 *
 * Validates UTF-8 byte limits, prototype-pollution safety, schema conformance,
 * finiteness, shape, positive masses, strict time monotonicity, duplicate
 * timestamps, missing samples, recomputed drift summaries, provenance
 * completeness, grouped-split leakage, and SHA-256 checksums.
 */

import {
  DATASET_SCHEMA_VERSION,
  SOFTENING_CONVENTION,
  EXPECTED_BODY_COUNT,
  ALLOWED_SPLITS,
  ALLOWED_TERMINATION_REASONS,
  ALLOWED_METHOD_LABELS,
  DATASET_LIMITS,
  findForbiddenKey,
  safeParseDatasetJSON,
  computeDatasetChecksum,
  computeSha256Hex,
  isFiniteVec3,
  validateStateShape,
  validateExperimentConfig,
  validateProvenance,
  validateSplitGroup,
  isValidNonEmptyString,
} from '../schemas/experimentSchema.js';
import { computeDriftSummary } from './datasetGenerator.js';
import { validateGroupedSplit } from './groupedSplit.js';

function validateSample(sample, path) {
  const errors = [];
  if (!sample || typeof sample !== 'object' || Array.isArray(sample)) {
    return [`${path}: must be a plain object`];
  }
  if (typeof sample.t !== 'number' || !Number.isFinite(sample.t) || sample.t < 0) {
    errors.push(`${path}.t: must be a finite number >= 0`);
  }
  for (const field of ['pos', 'vel', 'acc']) {
    if (!Array.isArray(sample[field]) || sample[field].length !== EXPECTED_BODY_COUNT) {
      errors.push(`${path}.${field}: expected array of length ${EXPECTED_BODY_COUNT}`);
    } else {
      for (let i = 0; i < EXPECTED_BODY_COUNT; i++) {
        if (!isFiniteVec3(sample[field][i])) {
          errors.push(`${path}.${field}[${i}]: expected finite [x, y, z] vector`);
        }
      }
    }
  }
  const d = sample.diagnostics;
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    errors.push(`${path}.diagnostics: required object`);
  } else {
    for (const sField of ['KE', 'PE', 'Etot', 'd01', 'd02', 'd12']) {
      if (typeof d[sField] !== 'number' || !Number.isFinite(d[sField])) {
        errors.push(`${path}.diagnostics.${sField}: must be a finite number`);
      }
    }
    if (typeof d.KE === 'number' && Number.isFinite(d.KE) && d.KE < 0) {
      errors.push(`${path}.diagnostics.KE: kinetic energy cannot be negative (${d.KE})`);
    }
    for (const distField of ['d01', 'd02', 'd12']) {
      if (typeof d[distField] === 'number' && Number.isFinite(d[distField]) && d[distField] < 0) {
        errors.push(`${path}.diagnostics.${distField}: pair distance cannot be negative (${d[distField]})`);
      }
    }
    for (const vField of ['P', 'L', 'com']) {
      if (!isFiniteVec3(d[vField])) {
        errors.push(`${path}.diagnostics.${vField}: must be a finite [x, y, z] vector`);
      }
    }
  }
  return errors;
}

/**
 * Validate a single trajectory record.
 */
export function validateTrajectory(traj, index = 0) {
  const prefix = `trajectories[${index}]`;
  const errors = [];
  const warnings = [];

  if (!traj || typeof traj !== 'object' || Array.isArray(traj)) {
    return {
      ok: false,
      errors: [`${prefix}: must be a plain object`],
      warnings,
      stats: null,
    };
  }

  if (!isValidNonEmptyString(traj.id, 128)) {
    errors.push(`${prefix}.id: required non-empty string`);
  }
  if (!ALLOWED_SPLITS.includes(traj.split)) {
    errors.push(`${prefix}.split: invalid split "${traj.split}"`);
  }
  if (!ALLOWED_TERMINATION_REASONS.includes(traj.terminationReason)) {
    errors.push(
      `${prefix}.terminationReason: must be one of [${ALLOWED_TERMINATION_REASONS.join(', ')}], got ${JSON.stringify(traj.terminationReason)}`
    );
  }

  errors.push(...validateSplitGroup(traj.splitGroup, `${prefix}.splitGroup`));
  errors.push(...validateExperimentConfig(traj.config, `${prefix}.config`));
  errors.push(...validateProvenance(traj.provenance, `${prefix}.provenance`));

  // Failure trajectories labeled non_finite are allowed to carry a non-finite initialState
  // so that bad-input runs can be preserved honestly in research logs.
  if (traj.terminationReason !== 'non_finite') {
    errors.push(...validateStateShape(traj.initialState, EXPECTED_BODY_COUNT, `${prefix}.initialState`));
  }
  if (traj.finalState !== null) {
    errors.push(...validateStateShape(traj.finalState, EXPECTED_BODY_COUNT, `${prefix}.finalState`));
  }

  if (!Array.isArray(traj.samples)) {
    errors.push(`${prefix}.samples: must be an array`);
    return { ok: errors.length === 0, errors, warnings, stats: null };
  }

  if (traj.samples.length > DATASET_LIMITS.MAX_SAMPLES_PER_TRAJECTORY) {
    errors.push(
      `${prefix}.samples: length ${traj.samples.length} exceeds cap ${DATASET_LIMITS.MAX_SAMPLES_PER_TRAJECTORY}`
    );
    return { ok: false, errors, warnings, stats: null };
  }

  let prevT = -Infinity;
  let duplicateTimestamps = 0;
  let nonMonotonicSteps = 0;
  let validSamples = true;

  for (let s = 0; s < traj.samples.length; s++) {
    const sample = traj.samples[s];
    const sErrs = validateSample(sample, `${prefix}.samples[${s}]`);
    if (sErrs.length > 0) {
      errors.push(...sErrs);
      validSamples = false;
      continue;
    }
    if (s > 0) {
      if (sample.t === prevT) {
        duplicateTimestamps++;
        errors.push(`${prefix}.samples[${s}].t: duplicate timestamp ${sample.t}`);
      } else if (sample.t < prevT) {
        nonMonotonicSteps++;
        errors.push(`${prefix}.samples[${s}].t: non-monotonic timestamp (${sample.t} < ${prevT})`);
      }
    }
    prevT = sample.t;
  }

  // Completed trajectory must contain at least one sample
  if (traj.terminationReason === 'completed' && traj.samples.length === 0) {
    errors.push(`${prefix}: completed trajectory must contain at least one sample`);
  }

  // Missing-sample warning for completed runs
  if (
    traj.terminationReason === 'completed' &&
    traj.samples.length > 0 &&
    typeof traj.config?.duration === 'number' &&
    typeof traj.config?.sampleEvery === 'number' &&
    traj.config.sampleEvery > 0
  ) {
    const expectedMin = Math.max(2, Math.floor(traj.config.duration / traj.config.sampleEvery));
    if (traj.samples.length < expectedMin) {
      warnings.push(
        `${prefix}: completed trajectory has ${traj.samples.length} samples (expected at least ~${expectedMin})`
      );
    }
  }

  // Recompute drift summary and compare ALL recorded fields strictly
  let recomputedDrift = null;
  if (validSamples && traj.samples.length > 0) {
    const eStar = traj.config?.characteristicScales?.EStar ?? 1.0;
    const energyScale = Math.max(1e-6, eStar * 1e-9);
    recomputedDrift = computeDriftSummary(traj.samples, energyScale);

    if (traj.driftSummary && typeof traj.driftSummary === 'object' && !Array.isArray(traj.driftSummary)) {
      const recorded = traj.driftSummary;
      if (recorded.sampleCount !== recomputedDrift.sampleCount) {
        errors.push(
          `${prefix}.driftSummary.sampleCount (${recorded.sampleCount}) != actual samples (${recomputedDrift.sampleCount})`
        );
      }
      const numericFields = [
        'initialEnergy',
        'finalEnergy',
        'maxAbsRelEnergyError',
        'finalRelEnergyError',
        'maxMomentumDrift',
        'maxAngularMomentumDrift',
        'maxComDrift',
        'minPairDistance',
        'maxPairDistance',
      ];
      for (const field of numericFields) {
        if (!(field in recorded)) continue;
        const val = recorded[field];
        const expected = recomputedDrift[field];
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          errors.push(`${prefix}.driftSummary.${field}: must be a finite number, got ${JSON.stringify(val)}`);
        } else if (Math.abs(val - expected) > 1e-9 * Math.max(1, Math.abs(expected))) {
          errors.push(`${prefix}.driftSummary.${field} mismatch (${val} vs ${expected})`);
        }
      }
    } else if (traj.driftSummary !== undefined) {
      errors.push(`${prefix}.driftSummary: must be a plain object`);
    } else {
      warnings.push(`${prefix}: missing driftSummary object`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      id: traj.id,
      sampleCount: traj.samples.length,
      duplicateTimestamps,
      nonMonotonicSteps,
      terminationReason: traj.terminationReason,
      driftSummary: recomputedDrift,
    },
  };
}

/**
 * Validate a parsed dataset object (manifest + trajectories + optional checksum & split checks).
 */
export async function validateDataset(
  dataset,
  {
    verifyChecksum = true,
    checkSplitLeakage = false,
    splitMode = 'disjoint',
    splitFields = ['familyId', 'regimeId', 'seed'],
    allowUnassignedSplits = true,
  } = {}
) {
  const errors = [];
  const warnings = [];

  const forbidden = findForbiddenKey(dataset);
  if (forbidden) {
    return {
      ok: false,
      errors: [`Security violation: ${forbidden}`],
      warnings,
      checksumVerified: false,
      stats: null,
    };
  }

  if (!dataset || typeof dataset !== 'object' || Array.isArray(dataset)) {
    return {
      ok: false,
      errors: ['Dataset root must be a plain object'],
      warnings,
      checksumVerified: false,
      stats: null,
    };
  }

  if (dataset.schemaVersion !== DATASET_SCHEMA_VERSION) {
    errors.push(
      `schemaVersion: expected "${DATASET_SCHEMA_VERSION}", got ${JSON.stringify(dataset.schemaVersion)}`
    );
  }

  const manifest = dataset.manifest;
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    errors.push('manifest: required object');
  } else {
    if (!isValidNonEmptyString(manifest.datasetId, 128)) {
      errors.push('manifest.datasetId: required non-empty string');
    }
    if (manifest.schemaVersion !== DATASET_SCHEMA_VERSION) {
      errors.push(`manifest.schemaVersion: expected "${DATASET_SCHEMA_VERSION}"`);
    }
    if (manifest.softeningConvention !== SOFTENING_CONVENTION) {
      errors.push(`manifest.softeningConvention: expected "${SOFTENING_CONVENTION}"`);
    }
    if (!isValidNonEmptyString(manifest.generatorVersion, 64)) {
      errors.push('manifest.generatorVersion: required non-empty string');
    }
    if (manifest.methodLabel !== undefined && !ALLOWED_METHOD_LABELS.includes(manifest.methodLabel)) {
      errors.push(`manifest.methodLabel: must be one of [${ALLOWED_METHOD_LABELS.join(', ')}]`);
    }
    if (manifest.checksumAlgorithm && manifest.checksumAlgorithm !== 'SHA-256') {
      errors.push(`manifest.checksumAlgorithm: unsupported "${manifest.checksumAlgorithm}"`);
    }
  }

  if (!Array.isArray(dataset.trajectories)) {
    errors.push('trajectories: must be an array');
    return {
      ok: false,
      errors,
      warnings,
      checksumVerified: false,
      stats: null,
    };
  }

  if (dataset.trajectories.length > DATASET_LIMITS.MAX_TRAJECTORIES_PER_DATASET) {
    errors.push(
      `trajectories: count ${dataset.trajectories.length} exceeds cap ${DATASET_LIMITS.MAX_TRAJECTORIES_PER_DATASET}`
    );
  }

  const seenIds = new Set();
  const trajectoryStats = [];
  let totalSamples = 0;

  for (let i = 0; i < dataset.trajectories.length; i++) {
    const tr = dataset.trajectories[i];
    if (tr?.id) {
      if (seenIds.has(tr.id)) {
        errors.push(`trajectories[${i}].id: duplicate trajectory id "${tr.id}"`);
      }
      seenIds.add(tr.id);
    }
    const res = validateTrajectory(tr, i);
    errors.push(...res.errors);
    warnings.push(...res.warnings);
    if (res.stats) {
      totalSamples += res.stats.sampleCount;
      trajectoryStats.push(res.stats);
    }
  }

  if (totalSamples > DATASET_LIMITS.MAX_TOTAL_SAMPLES) {
    errors.push(`totalSamples (${totalSamples}) exceeds cap ${DATASET_LIMITS.MAX_TOTAL_SAMPLES}`);
  }

  if (manifest && manifest.trajectoryCount !== undefined) {
    if (!Number.isInteger(manifest.trajectoryCount) || manifest.trajectoryCount !== dataset.trajectories.length) {
      errors.push(
        `manifest.trajectoryCount (${JSON.stringify(manifest.trajectoryCount)}) != actual trajectories (${dataset.trajectories.length})`
      );
    }
  }
  if (manifest && manifest.totalSamples !== undefined) {
    if (!Number.isInteger(manifest.totalSamples) || manifest.totalSamples !== totalSamples) {
      errors.push(
        `manifest.totalSamples (${JSON.stringify(manifest.totalSamples)}) != actual totalSamples (${totalSamples})`
      );
    }
  }

  if (checkSplitLeakage) {
    const splitCheck = validateGroupedSplit(dataset.trajectories, {
      fields: splitFields,
      mode: splitMode,
      allowUnassigned: allowUnassignedSplits,
    });
    if (!splitCheck.ok) {
      errors.push(...splitCheck.errors);
    }
  }

  let checksumVerified = false;
  let computedChecksum = null;
  if (verifyChecksum && errors.length === 0) {
    if (!manifest?.checksum || typeof manifest.checksum !== 'string') {
      errors.push('manifest.checksum: missing SHA-256 checksum');
    } else if (!/^[a-f0-9]{64}$/.test(manifest.checksum)) {
      errors.push('manifest.checksum: must be a 64-character lowercase hex SHA-256 digest');
    } else {
      computedChecksum = await computeDatasetChecksum(dataset);
      if (computedChecksum !== manifest.checksum) {
        errors.push(
          `SHA-256 checksum mismatch: expected ${manifest.checksum}, computed ${computedChecksum}`
        );
      } else {
        checksumVerified = true;
      }
    }
  } else if (verifyChecksum && manifest?.checksum) {
    warnings.push('Checksum verification skipped due to prior schema/data errors');
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    checksumVerified,
    computedChecksum,
    stats: {
      datasetId: manifest?.datasetId ?? null,
      trajectoryCount: dataset.trajectories.length,
      totalSamples,
      trajectories: trajectoryStats,
    },
  };
}

/**
 * Parse a raw JSON string safely (UTF-8 byte limit + prototype-pollution rejection)
 * and run full dataset validation.
 */
export async function validateDatasetJSON(jsonText, options = {}) {
  let parsed;
  try {
    const maxBytes = options.maxBytes ?? DATASET_LIMITS.MAX_DATASET_IMPORT_BYTES;
    parsed = safeParseDatasetJSON(jsonText, maxBytes);
  } catch (err) {
    return {
      ok: false,
      errors: [err.message],
      warnings: [],
      checksumVerified: false,
      stats: null,
    };
  }

  let fileSha256 = null;
  let fileSha256Verified = false;
  if (options.expectedFileSha256 !== undefined) {
    if (
      typeof options.expectedFileSha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(options.expectedFileSha256)
    ) {
      return {
        ok: false,
        errors: ['expectedFileSha256: must be a 64-character lowercase hex SHA-256 digest'],
        warnings: [],
        checksumVerified: false,
        fileSha256Verified: false,
        stats: null,
      };
    }
    fileSha256 = await computeSha256Hex(jsonText);
    if (fileSha256 !== options.expectedFileSha256) {
      return {
        ok: false,
        errors: [
          `Raw UTF-8 file SHA-256 mismatch: expected ${options.expectedFileSha256}, computed ${fileSha256}`,
        ],
        warnings: [],
        checksumVerified: false,
        fileSha256,
        fileSha256Verified: false,
        stats: null,
      };
    }
    fileSha256Verified = true;
  }

  const result = await validateDataset(parsed, options);
  return {
    ...result,
    ...(options.expectedFileSha256 !== undefined ? { fileSha256, fileSha256Verified } : {}),
  };
}
