/**
 * Finite-time local Lyapunov exponent (FTLE) over a time window:
 * lambda_FT = ln(sepEnd / sepStart) / windowTime
 */
export function computeSegmentFTLE(sepStart, sepEnd, windowTime) {
  if (!(windowTime > 1e-9) || !(sepStart > 0) || !(sepEnd > 0)) return 0;
  return Math.log(sepEnd / sepStart) / windowTime;
}

/**
 * Map FTLE value to RGB color:
 * regular (<= 0) -> blue [0.18, 0.55, 0.98]
 * chaotic (>= scale) -> red [0.98, 0.22, 0.22]
 */
export function ftleToRGB(lambda, scale = 1.5) {
  const t = Math.max(0, Math.min(1, lambda / Math.max(scale, 1e-6)));
  if (t < 0.5) {
    const u = t * 2;
    return [
      0.18 + u * (0.22 - 0.18),
      0.55 + u * (0.85 - 0.55),
      0.98 + u * (0.45 - 0.98),
    ];
  }
  const u = (t - 0.5) * 2;
  return [
    0.22 + u * (0.98 - 0.22),
    0.85 + u * (0.22 - 0.85),
    0.45 + u * (0.22 - 0.45),
  ];
}
