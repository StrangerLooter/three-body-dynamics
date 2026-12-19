/**
 * Pure Comparison Selector for Neural Network Lab Reports
 *
 * Zero `three`, `katex`, or ML runtime imports.
 * Preserves explicit `reference-numerical` vs `ml-prediction` badges and
 * never collapses distinct metrics or tasks into one headline accuracy score.
 */

import { REQUIRED_SPLITS, validateNeuralBenchmarkReport } from '../schemas/neuralReportSchema.js';

export const COMPARISON_METRICS = Object.freeze([
  'positionRmse',
  'positionMae',
  'velocityRmse',
  'velocityMae',
  'energyDriftMax',
  'relEnergyDriftMax',
  'angularMomentumDriftMax',
  'inferenceLatencyMsPerStep',
]);

/**
 * Format an unambiguous badge object distinguishing numerical references from ML predictions.
 */
export function formatMethodBadge(model) {
  if (model?.isReferenceSolver) {
    return { label: 'reference-numerical', display: 'Reference Solver', tone: 'trusted' };
  }
  if (model?.methodLabel === 'reference-numerical') {
    return { label: 'reference-numerical', display: 'Classical Baseline', tone: 'baseline' };
  }
  return { label: 'ml-prediction', display: 'ML Prediction', tone: 'experimental' };
}

/**
 * Filter report models by optional model IDs, method label, or task.
 */
export function selectComparisonModels(report, { ids = null, methodLabel = null, task = null } = {}) {
  const check = validateNeuralBenchmarkReport(report);
  if (!check.ok) {
    throw new Error(`Invalid neural benchmark report: ${check.errors.join('; ')}`);
  }
  const idSet = Array.isArray(ids) ? new Set(ids) : null;
  return report.models.filter((m) => {
    if (idSet && !idSet.has(m.id)) return false;
    if (methodLabel && m.methodLabel !== methodLabel) return false;
    if (task && m.task !== task) return false;
    return true;
  });
}

/**
 * Build a comparison table array for a single split (e.g. 'test' or 'ood'),
 * sorted ascending by the selected metric (nulls placed last).
 */
export function buildComparisonTable(
  report,
  { split = 'test', sortBy = 'positionRmse', ids = null, includeReference = true } = {}
) {
  if (!REQUIRED_SPLITS.includes(split)) {
    throw new Error(`Unsupported split "${split}". Expected one of [${REQUIRED_SPLITS.join(', ')}]`);
  }
  if (!COMPARISON_METRICS.includes(sortBy)) {
    throw new Error(`Unsupported metric "${sortBy}". Expected one of [${COMPARISON_METRICS.join(', ')}]`);
  }
  const models = selectComparisonModels(report, { ids }).filter(
    (m) => includeReference || !m.isReferenceSolver
  );

  const rows = models.map((m) => {
    const sm = m.metrics[split] || {};
    return {
      id: m.id,
      name: m.name,
      version: m.version,
      badge: formatMethodBadge(m),
      methodLabel: m.methodLabel,
      isReferenceSolver: Boolean(m.isReferenceSolver),
      parameterCount: m.training?.parameterCount ?? 0,
      serializedBytes: m.training?.serializedBytes ?? 0,
      trainTimeMs: m.training?.trainTimeMs ?? 0,
      windowCount: sm.windowCount ?? 0,
      positionRmse: sm.positionRmse ?? null,
      positionMae: sm.positionMae ?? null,
      velocityRmse: sm.velocityRmse ?? null,
      velocityMae: sm.velocityMae ?? null,
      energyDriftMax: sm.energyDriftMax ?? null,
      relEnergyDriftMax: sm.relEnergyDriftMax ?? null,
      angularMomentumDriftMax: sm.angularMomentumDriftMax ?? null,
      inferenceLatencyMsPerStep: sm.inferenceLatencyMsPerStep ?? null,
      byRegime: sm.byRegime ?? {},
    };
  });

  rows.sort((a, b) => {
    const av = a[sortBy];
    const bv = b[sortBy];
    if (av === null && bv === null) return 0;
    if (av === null) return 1;
    if (bv === null) return -1;
    return av - bv;
  });

  return {
    reportId: report.reportId,
    datasetId: report.dataset.datasetId,
    datasetChecksum: report.dataset.canonicalChecksum,
    split,
    sortBy,
    excludedFailureCount: report.dataset.excludedFailureCount ?? 0,
    rows,
  };
}

/**
 * Extract multi-step rollout error curves for horizon plotting.
 */
export function getHorizonCurveData(report, { split = 'test', metric = 'positionRmse', ids = null } = {}) {
  if (!REQUIRED_SPLITS.includes(split)) {
    throw new Error(`Unsupported split "${split}"`);
  }
  if (metric !== 'positionRmse' && metric !== 'velocityRmse') {
    throw new Error(`Unsupported horizon metric "${metric}"`);
  }
  const models = selectComparisonModels(report, { ids });
  return models.map((m) => ({
    id: m.id,
    name: m.name,
    methodLabel: m.methodLabel,
    isReferenceSolver: Boolean(m.isReferenceSolver),
    badge: formatMethodBadge(m),
    points: (m.metrics[split]?.horizonCurve || []).map((pt) => ({
      step: pt.step,
      value: pt[metric],
      trajectoryCount: pt.trajectoryCount,
    })),
  }));
}

/**
 * Summarize the best `ml-prediction` model vs the `reference-numerical` solver
 * for each requested metric separately (explicitly avoids collapsing metrics).
 */
export function summarizeBestByMetric(report, { split = 'test' } = {}) {
  const table = buildComparisonTable(report, { split, sortBy: 'positionRmse' });
  const refRow = table.rows.find((r) => r.isReferenceSolver) || null;
  const mlRows = table.rows.filter((r) => r.methodLabel === 'ml-prediction');

  const summary = {};
  for (const metric of ['positionRmse', 'velocityRmse', 'energyDriftMax', 'angularMomentumDriftMax']) {
    const validMl = mlRows.filter((r) => typeof r[metric] === 'number' && Number.isFinite(r[metric]));
    validMl.sort((a, b) => a[metric] - b[metric]);
    const bestMl = validMl[0] || null;
    summary[metric] = {
      bestMlModelId: bestMl?.id ?? null,
      bestMlValue: bestMl?.[metric] ?? null,
      referenceSolverId: refRow?.id ?? null,
      referenceSolverValue: refRow?.[metric] ?? null,
      beatsReference:
        bestMl !== null && refRow !== null && typeof refRow[metric] === 'number'
          ? bestMl[metric] < refRow[metric]
          : false,
    };
  }
  return summary;
}
