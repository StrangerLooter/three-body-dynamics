/**
 * Bounded Adaptive Timestep Recommender with Authoritative Numerical Fallback
 *
 * Strictly clamps every recommendation to `[dtMin, dtMax]`.
 * If the estimator, custom `advisorFn`, or inputs fail / throw / produce NaN or Infinity,
 * falls back cleanly to the authoritative numerical solver (`dopri45` or `stepDoubling`)
 * so advisor failure can NEVER corrupt simulation state.
 */

import { SOFTENING_SQ } from '../../physics/index.js';
import {
  ADAPTIVE_ASSIST_SCHEMA_VERSION,
  estimateDynamicalDifficulty,
} from './difficultyEstimator.js';

export const ALLOWED_FALLBACK_SOLVERS = Object.freeze(['dopri45', 'stepDoubling']);
const DEFAULT_DT_MIN = 1e-5;
const DEFAULT_DT_MAX = 0.05;
const DEFAULT_BASE_DT = 0.005;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function sanitizeBounds(dtMin, dtMax, baseDt) {
  let boundsSanitized = false;
  let safeMin = typeof dtMin === 'number' && Number.isFinite(dtMin) && dtMin > 0 ? dtMin : DEFAULT_DT_MIN;
  let safeMax = typeof dtMax === 'number' && Number.isFinite(dtMax) && dtMax > 0 ? dtMax : DEFAULT_DT_MAX;
  if (safeMin !== dtMin || safeMax !== dtMax) boundsSanitized = true;
  if (safeMin > safeMax) {
    const lo = Math.min(safeMin, safeMax);
    const hi = Math.max(safeMin, safeMax);
    safeMin = lo;
    safeMax = hi;
    boundsSanitized = true;
  }
  const safeBase =
    typeof baseDt === 'number' && Number.isFinite(baseDt) && baseDt > 0
      ? clamp(baseDt, safeMin, safeMax)
      : clamp(DEFAULT_BASE_DT, safeMin, safeMax);
  return { safeMin, safeMax, safeBase, boundsSanitized };
}

function sanitizeFallbackSolver(fallbackMethod) {
  return ALLOWED_FALLBACK_SOLVERS.includes(fallbackMethod) ? fallbackMethod : 'dopri45';
}

/**
 * Recommend a bounded integration timestep `dt ∈ [dtMin, dtMax]`.
 *
 * Guarantees:
 * - Never throws.
 * - Never mutates `state` or `masses`.
 * - Always returns a finite `recommendedDt` with `dtMin <= recommendedDt <= dtMax`.
 * - Sets `usedFallback: true` and `authoritativeSolver: 'dopri45' | 'stepDoubling'` on any invalid/NaN/error path.
 */
export function recommendTimestep({
  state,
  masses,
  G = 1,
  softeningSq = SOFTENING_SQ,
  baseDt = DEFAULT_BASE_DT,
  dtMin = DEFAULT_DT_MIN,
  dtMax = DEFAULT_DT_MAX,
  unitKey = 'normalized',
  scales = null,
  fallbackMethod = 'dopri45',
  advisorFn = null,
  weights = null,
} = {}) {
  const authoritativeSolver = sanitizeFallbackSolver(fallbackMethod);
  const { safeMin, safeMax, safeBase, boundsSanitized } = sanitizeBounds(dtMin, dtMax, baseDt);

  const buildFallback = (reason, difficulty = null) => ({
    schemaVersion: ADAPTIVE_ASSIST_SCHEMA_VERSION,
    recommendedDt: safeBase,
    rawRecommendation: null,
    clamped: false,
    usedFallback: true,
    source: 'authoritative-fallback',
    methodLabel: 'reference-numerical',
    authoritativeSolver,
    dtMin: safeMin,
    dtMax: safeMax,
    boundsSanitized,
    stateCorrupted: false,
    difficulty,
    reason,
  });

  // Always compute interpretable difficulty safely (never throws)
  let difficulty;
  try {
    difficulty = estimateDynamicalDifficulty(state, masses, G, softeningSq, {
      unitKey,
      scales,
      ...(weights ? { weights } : {}),
    });
  } catch (err) {
    return buildFallback(`Difficulty estimator threw: ${err?.message || String(err)}`);
  }

  if (!difficulty.ok) {
    return buildFallback(
      `Invalid physics input (${difficulty.reason}); falling back to ${authoritativeSolver}.`,
      difficulty
    );
  }

  // Optional custom advisor function (e.g. learned model or test fault-injection hook)
  let rawDt;
  let source = 'heuristic-advisor';
  if (advisorFn !== null && advisorFn !== undefined) {
    if (typeof advisorFn !== 'function') {
      return buildFallback(
        `Invalid advisorFn (expected function); falling back to ${authoritativeSolver}.`,
        difficulty
      );
    }
    try {
      const advisorOut = advisorFn({
        state,
        masses,
        G,
        softeningSq,
        baseDt: safeBase,
        dtMin: safeMin,
        dtMax: safeMax,
        features: difficulty.features,
        difficulty,
      });
      if (typeof advisorOut === 'number') {
        rawDt = advisorOut;
      } else if (advisorOut && typeof advisorOut === 'object' && 'dt' in advisorOut) {
        rawDt = advisorOut.dt;
      } else {
        return buildFallback(
          `Custom advisor returned invalid shape; falling back to ${authoritativeSolver}.`,
          difficulty
        );
      }
      source = 'custom-advisor';
    } catch (err) {
      return buildFallback(
        `Custom advisor threw (${err?.message || String(err)}); falling back to ${authoritativeSolver}.`,
        difficulty
      );
    }
  } else {
    rawDt = safeBase * difficulty.recommendedScaleFactor;
  }

  if (typeof rawDt !== 'number' || !Number.isFinite(rawDt) || rawDt <= 0) {
    return buildFallback(
      `Advisor produced invalid timestep (${String(rawDt)}); falling back to ${authoritativeSolver}.`,
      difficulty
    );
  }

  const clampedDt = clamp(rawDt, safeMin, safeMax);
  const clamped = clampedDt !== rawDt;

  return {
    schemaVersion: ADAPTIVE_ASSIST_SCHEMA_VERSION,
    recommendedDt: clampedDt,
    rawRecommendation: rawDt,
    clamped,
    usedFallback: false,
    source,
    methodLabel: 'ml-assisted-advisor',
    authoritativeSolver,
    dtMin: safeMin,
    dtMax: safeMax,
    boundsSanitized,
    stateCorrupted: false,
    difficulty,
    reason: clamped
      ? `Advisor output ${rawDt.toExponential(3)} clamped to [${safeMin}, ${safeMax}] (authoritative error control: ${authoritativeSolver}).`
      : `Advisor recommended ${clampedDt.toExponential(3)} within [${safeMin}, ${safeMax}] (authoritative error control: ${authoritativeSolver}).`,
  };
}

