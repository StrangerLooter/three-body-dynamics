/**
 * Interpretable Heuristic / Logistic Outcome Classifier for Chaos Intelligence
 *
 * Strictly labeled as `ml-classification-heuristic` with `isMathematicalProof: false`.
 * NEVER overwrites the authoritative `referenceOutcome` or `terminationReason`, and
 * NEVER presents classifier confidence as proof of ergodicity, chaos, or orbital stability.
 */

export const CLASSIFIER_METHOD_LABEL = 'ml-classification-heuristic';
export const CLASSIFIER_DISCLAIMER =
  'Heuristic statistical confidence from finite-window numerical features; NOT a mathematical proof of ergodicity, chaos, or long-term orbital stability.';

function sigmoid(z) {
  if (z >= 40) return 1.0;
  if (z <= -40) return 0.0;
  return 1.0 / (1.0 + Math.exp(-z));
}

/**
 * Extract finite numerical features from a chaos perturbation result or map cell.
 * Returns `null` if the sample lacks valid numerical telemetry (e.g., failed / unknown).
 */
export function extractChaosFeatures(record) {
  if (!record) return null;
  const term = record.terminationReason;
  if (term !== undefined && term !== 'completed') {
    return null;
  }

  const m = record.metrics || record;
  const scales = record.characteristicScales || { LStar: 1, TStar: 1 };
  const lStar = scales.LStar > 0 ? scales.LStar : 1;
  const tStar = scales.TStar > 0 ? scales.TStar : 1;

  const rate =
    m.finiteTimeLyapunovEstimate ??
    m.lyapunovEstimate ??
    m.finiteTimeDivergenceRate ??
    m.divergenceRate ??
    null;
  const minD = m.minPairDistance;
  const maxD = m.maxPairDistance;
  const relE = m.maxAbsRelEnergyError;

  if (
    typeof rate !== 'number' || !Number.isFinite(rate) ||
    typeof minD !== 'number' || !Number.isFinite(minD) ||
    typeof maxD !== 'number' || !Number.isFinite(maxD) ||
    typeof relE !== 'number' || !Number.isFinite(relE)
  ) {
    return null;
  }

  // Nondimensionalize growth rate by T* and distances by L*
  return {
    nondimGrowthRate: rate * tStar,
    invMinPairDist: 1.0 / Math.max(minD / lStar, 1e-3),
    maxPairDistNorm: maxD / lStar,
    logRelEnergyErr: Math.log10(Math.max(relE, 1e-16)),
  };
}

/**
 * Default interpretable heuristic logistic weights for predicting whether a cell
 * exhibits strong finite-time instability / scattering (`high_divergence_heuristic`).
 */
export const DEFAULT_LOGISTIC_MODEL = Object.freeze({
  modelId: 'chaos-heuristic-logistic-v1',
  version: '1.0.0',
  featureNames: ['nondimGrowthRate', 'invMinPairDist', 'maxPairDistNorm', 'logRelEnergyErr'],
  weights: [1.6, 0.25, 0.35, 0.05],
  bias: -1.8,
  threshold: 0.5,
  trainingNote: 'Hand-calibrated interpretable baseline weights; fitLogisticOutcomeModel() supports empirical fitting on labeled reference runs.',
});

/**
 * Fit an interpretable L2-regularized binary logistic regression model using gradient descent
 * on labeled reference chaos records (target: 1 = escape_observed or close_encounter, 0 = bound_like).
 * Explicitly skips `numerical_failure`, `collision_or_singularity`, and `unknown` records.
 */
export function fitLogisticOutcomeModel(records, { epochs = 300, lr = 0.05, l2 = 0.05 } = {}) {
  const X = [];
  const y = [];
  let skipped = 0;

  for (const r of records || []) {
    const label = r.referenceOutcome;
    if (label !== 'bound_like' && label !== 'close_encounter' && label !== 'escape_observed') {
      skipped++;
      continue;
    }
    const feat = extractChaosFeatures(r);
    if (!feat) {
      skipped++;
      continue;
    }
    X.push([feat.nondimGrowthRate, feat.invMinPairDist, feat.maxPairDistNorm, feat.logRelEnergyErr]);
    y.push(label === 'bound_like' ? 0 : 1);
  }

  if (X.length < 2) {
    return {
      ...DEFAULT_LOGISTIC_MODEL,
      modelId: 'chaos-heuristic-logistic-fallback-v1',
      fittedSampleCount: X.length,
      skippedSampleCount: skipped,
      note: 'Insufficient valid labeled samples (< 2); retaining interpretable default weights.',
    };
  }

  const d = 4;
  const mean = new Array(d).fill(0);
  const std = new Array(d).fill(0);
  for (const row of X) {
    for (let j = 0; j < d; j++) mean[j] += row[j];
  }
  for (let j = 0; j < d; j++) mean[j] /= X.length;
  for (const row of X) {
    for (let j = 0; j < d; j++) std[j] += (row[j] - mean[j]) ** 2;
  }
  for (let j = 0; j < d; j++) {
    std[j] = Math.sqrt(std[j] / X.length);
    if (std[j] < 1e-8) std[j] = 1.0;
  }

  const w = new Array(d).fill(0);
  let b = 0;
  const n = X.length;
  const boundedEpochs = Math.max(1, Math.min(2000, epochs));

  for (let ep = 0; ep < boundedEpochs; ep++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < d; j++) {
        z += w[j] * ((X[i][j] - mean[j]) / std[j]);
      }
      const err = sigmoid(z) - y[i];
      gb += err;
      for (let j = 0; j < d; j++) {
        gw[j] += err * ((X[i][j] - mean[j]) / std[j]);
      }
    }
    b -= lr * (gb / n);
    for (let j = 0; j < d; j++) {
      w[j] -= lr * (gw[j] / n + (l2 / n) * w[j]);
    }
  }

  return {
    modelId: 'chaos-heuristic-logistic-fitted-v1',
    version: '1.0.0',
    featureNames: ['nondimGrowthRate', 'invMinPairDist', 'maxPairDistNorm', 'logRelEnergyErr'],
    mean,
    std,
    weights: w,
    bias: b,
    threshold: 0.5,
    fittedSampleCount: n,
    skippedSampleCount: skipped,
    epochs: boundedEpochs,
  };
}

/**
 * Classify a single chaos experiment or map cell without mutating its reference outcome.
 */
export function classifyChaosOutcome(record, model = DEFAULT_LOGISTIC_MODEL) {
  const referenceOutcome = record?.referenceOutcome ?? 'unknown';
  const feat = extractChaosFeatures(record);

  if (!feat) {
    return {
      methodLabel: CLASSIFIER_METHOD_LABEL,
      isMathematicalProof: false,
      disclaimer: CLASSIFIER_DISCLAIMER,
      referenceOutcome,
      predictedLabel: 'unknown_or_failed',
      heuristicConfidence: null,
      instabilityProbability: null,
      modelId: model.modelId,
      modelVersion: model.version,
      reason: 'Missing or failed numerical diagnostics; classifier refuses to guess.',
    };
  }

  const rawVec = [
    feat.nondimGrowthRate,
    feat.invMinPairDist,
    feat.maxPairDistNorm,
    feat.logRelEnergyErr,
  ];
  let z = model.bias;
  for (let j = 0; j < rawVec.length; j++) {
    const x = model.mean && model.std ? (rawVec[j] - model.mean[j]) / model.std[j] : rawVec[j];
    z += model.weights[j] * x;
  }

  const prob = sigmoid(z);
  const threshold = model.threshold ?? 0.5;
  const predictedLabel = prob >= threshold ? 'high_divergence_heuristic' : 'bound_like_heuristic';
  const confidence = prob >= threshold ? prob : 1 - prob;

  return {
    methodLabel: CLASSIFIER_METHOD_LABEL,
    isMathematicalProof: false,
    disclaimer: CLASSIFIER_DISCLAIMER,
    referenceOutcome,
    predictedLabel,
    instabilityProbability: prob,
    heuristicConfidence: confidence,
    threshold,
    features: feat,
    modelId: model.modelId,
    modelVersion: model.version,
  };
}

/**
 * Evaluate heuristic classifier accuracy against reference numerical labels,
 * reporting `unknown` and `numerical_failure` counts separately (never hidden).
 */
export function evaluateOutcomeClassifier(records, model = DEFAULT_LOGISTIC_MODEL) {
  let evaluated = 0;
  let correct = 0;
  let unknownOrFailed = 0;
  const details = [];

  for (const r of records || []) {
    const pred = classifyChaosOutcome(r, model);
    details.push(pred);
    if (
      pred.predictedLabel === 'unknown_or_failed' ||
      (pred.referenceOutcome !== 'bound_like' &&
        pred.referenceOutcome !== 'close_encounter' &&
        pred.referenceOutcome !== 'escape_observed')
    ) {
      unknownOrFailed++;
      continue;
    }
    evaluated++;
    const refIsUnstable = pred.referenceOutcome !== 'bound_like';
    const predIsUnstable = pred.predictedLabel === 'high_divergence_heuristic';
    if (refIsUnstable === predIsUnstable) correct++;
  }

  return {
    methodLabel: CLASSIFIER_METHOD_LABEL,
    isMathematicalProof: false,
    disclaimer: CLASSIFIER_DISCLAIMER,
    modelId: model.modelId,
    totalRecords: (records || []).length,
    evaluatedCount: evaluated,
    unknownOrFailedCount: unknownOrFailed,
    agreementRate: evaluated > 0 ? correct / evaluated : null,
    details,
  };
}
