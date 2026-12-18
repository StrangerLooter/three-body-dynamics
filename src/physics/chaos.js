/**
 * Positional separation metric between twin systems A & B:
 * Euclidean distance across each body's position coordinates.
 */
export function computeSeparation(stateA, stateB) {
  if (!stateA || !stateB || !stateA.pos || !stateB.pos) return 0;
  let sumSq = 0;
  const posA = stateA.pos;
  const posB = stateB.pos;
  const len = Math.min(posA.length, posB.length);
  for (let i = 0; i < len; i++) {
    const pA = posA[i];
    const pB = posB[i];
    const dx = pA[0] - pB[0];
    const dy = pA[1] - pB[1];
    const dz = pA[2] - pB[2];
    sumSq += dx * dx + dy * dy + dz * dz;
  }
  return Math.sqrt(sumSq);
}

/**
 * Dimensionless 6N phase-space separation norm between twin systems A & B:
 * sqrt(sum_i (|dr_i / L*|^2 + |dv_i / V*|^2)), where V* = L* / T*.
 */
export function computePhaseSpaceSeparation(stateA, stateB, options = {}) {
  if (!stateA || !stateB || !stateA.pos || !stateB.pos) return 0;
  const LStar = typeof options === 'number' ? 1.0 : (options.LStar || 1.0);
  const TStar = typeof options === 'number' ? 1.0 : (options.TStar || 1.0);
  const VStar = LStar / TStar;
  const invL2 = 1 / (LStar * LStar);
  const invV2 = typeof options === 'number' ? options : 1 / (VStar * VStar);

  let sumSq = 0;
  const len = Math.min(stateA.pos.length, stateB.pos.length);
  for (let i = 0; i < len; i++) {
    const pA = stateA.pos[i];
    const pB = stateB.pos[i];
    const vA = stateA.vel[i];
    const vB = stateB.vel[i];
    const dx = pA[0] - pB[0];
    const dy = pA[1] - pB[1];
    const dz = pA[2] - pB[2];
    const dvx = vA[0] - vB[0];
    const dvy = vA[1] - vB[1];
    const dvz = vA[2] - vB[2];
    sumSq += (dx * dx + dy * dy + dz * dz) * invL2 + (dvx * dvx + dvy * dvy + dvz * dvz) * invV2;
  }
  return Math.sqrt(sumSq);
}

/**
 * Benettin-style tangent-vector renormalization in dimensionless 6N phase space:
 * Rescales stateB's offset from stateA back to `targetSep` while preserving direction.
 * Returns { stateB, logFactor, currentSep }.
 */
export function renormalizeTwinState(stateA, stateB, targetSep = 1e-6, scales = {}) {
  const currentSep = computePhaseSpaceSeparation(stateA, stateB, scales);
  if (currentSep <= 0 || targetSep <= 0) {
    return { stateB, logFactor: 0, currentSep };
  }
  const scale = targetSep / currentSep;
  const nextPos = stateB.pos.map((pB, i) => {
    const pA = stateA.pos[i];
    return [
      pA[0] + (pB[0] - pA[0]) * scale,
      pA[1] + (pB[1] - pA[1]) * scale,
      pA[2] + (pB[2] - pA[2]) * scale,
    ];
  });
  const nextVel = stateB.vel.map((vB, i) => {
    const vA = stateA.vel[i];
    return [
      vA[0] + (vB[0] - vA[0]) * scale,
      vA[1] + (vB[1] - vA[1]) * scale,
      vA[2] + (vB[2] - vA[2]) * scale,
    ];
  });
  return {
    stateB: { pos: nextPos, vel: nextVel },
    logFactor: Math.log(currentSep / targetSep),
    currentSep,
  };
}

/**
 * Finite-time positional divergence rate estimate:
 * lambda_FT ≈ ln(d(t) / d(0)) / (t - t0)
 * Note: For unrenormalized twin trajectories, this is a finite-time divergence rate,
 * not a true infinite-time Benettin maximum Lyapunov exponent.
 */
export function estimateLyapunov(initialSep, currentSep, elapsed) {
  if (elapsed <= 1e-6 || initialSep <= 0 || currentSep <= 0) return null;
  return Math.log(currentSep / initialSep) / elapsed;
}
