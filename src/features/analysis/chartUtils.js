/**
 * Pure scientific charting utilities:
 * - Actual simulation timestamp mapping (no index-based distortion)
 * - NaN / Infinity gap preservation (breaks SVG path with 'M')
 * - Stack-safe loop extrema (no spread/flatMap overhead)
 * - Shape-preserving min/max envelope downsampling
 */

export function computeArrayMinMax(arr, { positiveOnly = false } = {}) {
  let min = Infinity;
  let max = -Infinity;
  if (!Array.isArray(arr)) return { min: 0, max: 1, empty: true };
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (!Number.isFinite(v)) continue;
    if (positiveOnly && v <= 0) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return min === Infinity ? { min: 0, max: 1, empty: true } : { min, max, empty: false };
}

export function computeMultiSeriesMinMax(seriesList = [], { positiveOnly = false } = {}) {
  let min = Infinity;
  let max = -Infinity;
  for (let s = 0; s < seriesList.length; s++) {
    const vals = seriesList[s]?.values;
    if (!Array.isArray(vals)) continue;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!Number.isFinite(v)) continue;
      if (positiveOnly && v <= 0) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  return min === Infinity ? { min: 0, max: 1, empty: true } : { min, max, empty: false };
}

export function computeTimeBounds(tArr, maxLen = Infinity) {
  if (!Array.isArray(tArr) || tArr.length === 0) return { tMin: 0, tMax: 1, valid: false };
  const n = Math.min(tArr.length, maxLen);
  let tMin = Infinity;
  let tMax = -Infinity;
  for (let i = 0; i < n; i++) {
    const t = tArr[i];
    if (!Number.isFinite(t)) continue;
    if (t < tMin) tMin = t;
    if (t > tMax) tMax = t;
  }
  if (tMin === Infinity || tMax <= tMin) return { tMin: 0, tMax: 1, valid: false };
  return { tMin, tMax, valid: true };
}

/**
 * Min/max envelope downsampling preserving local extrema & spikes.
 */
export function downsampleSeries(values, tArr, maxBuckets = 260) {
  const n = Math.min(values?.length || 0, tArr?.length || 0);
  if (n <= maxBuckets * 2 || maxBuckets < 10) {
    return { values, tArr };
  }
  const outV = [];
  const outT = [];
  const bucketSize = n / maxBuckets;
  for (let b = 0; b < maxBuckets; b++) {
    const start = Math.floor(b * bucketSize);
    const end = Math.min(n, Math.floor((b + 1) * bucketSize));
    let minV = Infinity, maxV = -Infinity;
    let minIdx = -1, maxIdx = -1;
    for (let i = start; i < end; i++) {
      const v = values[i];
      if (!Number.isFinite(v) || !Number.isFinite(tArr[i])) continue;
      if (v < minV) { minV = v; minIdx = i; }
      if (v > maxV) { maxV = v; maxIdx = i; }
    }
    if (minIdx !== -1 && maxIdx !== -1) {
      if (minIdx <= maxIdx) {
        outV.push(minV); outT.push(tArr[minIdx]);
        if (maxIdx !== minIdx) { outV.push(maxV); outT.push(tArr[maxIdx]); }
      } else {
        outV.push(maxV); outT.push(tArr[maxIdx]);
        outV.push(minV); outT.push(tArr[minIdx]);
      }
    } else if (start < end) {
      // Preserve gap marker
      outV.push(NaN);
      outT.push(tArr[start]);
    }
  }
  return { values: outV, tArr: outT };
}

export function buildTimeSeriesPath(values, tArr, w, h, min, max, tMin, tMax, { logScale = false } = {}) {
  const nv = Math.min(values?.length || 0, tArr?.length || 0);
  if (nv < 2 || !(tMax > tMin)) return '';
  const yMin = logScale ? Math.log10(Math.max(1e-15, min)) : min;
  const yMax = logScale ? Math.log10(Math.max(1e-15, max)) : max;
  const range = yMax - yMin || 1;
  const tRange = tMax - tMin || 1;

  let d = '';
  let penDown = false;
  for (let i = 0; i < nv; i++) {
    const v = values[i];
    const t = tArr[i];
    if (!Number.isFinite(v) || !Number.isFinite(t) || (logScale && v <= 0)) {
      penDown = false;
      continue;
    }
    const yVal = logScale ? Math.log10(v) : v;
    const x = ((t - tMin) / tRange) * w;
    const y = h - ((yVal - yMin) / range) * h;
    d += `${penDown ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
    penDown = true;
  }
  return d;
}

export function buildScatterPath(xVals, yVals, w, h, xMin, xMax, yMin, yMax) {
  const nv = Math.min(xVals?.length || 0, yVals?.length || 0);
  if (nv < 2) return '';
  const xRange = xMax - xMin || 1;
  const yRange = yMax - yMin || 1;
  let d = '';
  let penDown = false;
  for (let i = 0; i < nv; i++) {
    const xv = xVals[i];
    const yv = yVals[i];
    if (!Number.isFinite(xv) || !Number.isFinite(yv)) {
      penDown = false;
      continue;
    }
    const x = ((xv - xMin) / xRange) * w;
    const y = h - ((yv - yMin) / yRange) * h;
    d += `${penDown ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `;
    penDown = true;
  }
  return d;
}

export function findNearestTimeIndex(tArr, targetT) {
  if (!Array.isArray(tArr) || tArr.length === 0) return -1;
  let lo = 0;
  let hi = tArr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (tArr[mid] < targetT) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(tArr[lo - 1] - targetT) < Math.abs(tArr[lo] - targetT)) {
    return lo - 1;
  }
  return lo;
}
