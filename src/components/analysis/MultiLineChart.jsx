import React, { useState, useRef } from 'react';
import {
  computeArrayMinMax,
  computeMultiSeriesMinMax,
  computeTimeBounds,
  downsampleSeries,
  buildTimeSeriesPath,
  buildScatterPath,
  findNearestTimeIndex,
} from '../../features/analysis/chartUtils.js';

export function MultiLineChart({
  series = [],
  tArr = [],
  isPhaseSpace = false,
  isScatter = false,
  logScale = false,
  xUnit = 's',
  yUnit = '',
}) {
  const width = 600;
  const height = 128;
  const svgRef = useRef(null);
  const [hiddenSeries, setHiddenSeries] = useState({});
  const [hoverIdx, setHoverIdx] = useState(null);

  const visibleSeries = series.filter((s) => !hiddenSeries[s.name]);

  if (isPhaseSpace) {
    let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
    for (const s of visibleSeries) {
      const xb = computeArrayMinMax(s.xValues);
      const yb = computeArrayMinMax(s.yValues);
      if (!xb.empty) { xMin = Math.min(xMin, xb.min); xMax = Math.max(xMax, xb.max); }
      if (!yb.empty) { yMin = Math.min(yMin, yb.min); yMax = Math.max(yMax, yb.max); }
    }
    if (xMin === Infinity) { xMin = -1; xMax = 1; }
    if (yMin === Infinity) { yMin = -1; yMax = 1; }
    if (xMin === xMax) { xMin -= 1; xMax += 1; }
    if (yMin === yMax) { yMin -= 1; yMax += 1; }

    const xPad = (xMax - xMin) * 0.1;
    const yPad = (yMax - yMin) * 0.1;
    xMin -= xPad; xMax += xPad;
    yMin -= yPad; yMax += yPad;

    const xZero = ((0 - xMin) / (xMax - xMin)) * width;
    const yZero = height - ((0 - yMin) / (yMax - yMin)) * height;

    return (
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full select-none" preserveAspectRatio="none">
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={width} y1={f * height} y2={f * height} stroke="#ffffff" strokeOpacity="0.06" />
        ))}
        {xMin < 0 && xMax > 0 && (
          <line x1={xZero} x2={xZero} y1={0} y2={height} stroke="#ffffff" strokeOpacity="0.18" strokeDasharray="2 2" />
        )}
        {yMin < 0 && yMax > 0 && (
          <line x1={0} x2={width} y1={yZero} y2={yZero} stroke="#ffffff" strokeOpacity="0.18" strokeDasharray="2 2" />
        )}
        {isScatter
          ? visibleSeries.map((s) => {
              const xVals = s.xValues || [];
              const yVals = s.yValues || [];
              const nv = Math.min(xVals.length, yVals.length);
              const xRange = xMax - xMin || 1;
              const yRange = yMax - yMin || 1;
              const pts = [];
              for (let i = 0; i < nv; i++) {
                if (!Number.isFinite(xVals[i]) || !Number.isFinite(yVals[i])) continue;
                const cx = ((xVals[i] - xMin) / xRange) * width;
                const cy = height - ((yVals[i] - yMin) / yRange) * height;
                pts.push(<circle key={i} cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="2.1" fill={s.color} opacity="0.88" />);
              }
              return <g key={s.name}>{pts}</g>;
            })
          : visibleSeries.map((s) => (
              <path
                key={s.name}
                d={buildScatterPath(s.xValues, s.yValues, width, height, xMin, xMax, yMin, yMax)}
                fill="none"
                stroke={s.color}
                strokeWidth="1.4"
                opacity="0.85"
              />
            ))}
        <text x={6} y={12} fill="#64748b" fontSize="9" fontFamily="monospace">Vx={yMax.toFixed(2)}</text>
        <text x={6} y={height - 4} fill="#64748b" fontSize="9" fontFamily="monospace">Vx={yMin.toFixed(2)}</text>
        <text x={width - 6} y={height - 4} fill="#64748b" fontSize="9" fontFamily="monospace" textAnchor="end">X={xMax.toFixed(2)}</text>
        <text x={6} y={height - 4} dx="52" fill="#64748b" fontSize="9" fontFamily="monospace">X={xMin.toFixed(2)}</text>
      </svg>
    );
  }

  // Time-series mode (strictly uses simulation timestamps tArr)
  let { min, max, empty } = computeMultiSeriesMinMax(visibleSeries, { positiveOnly: logScale });
  if (empty) { min = logScale ? 1e-6 : 0; max = 1; }
  if (min === max) { min = logScale ? min * 0.5 : min - 1; max = logScale ? max * 2 : max + 1; }
  if (!logScale) {
    const pad = (max - min) * 0.1;
    min -= pad;
    max += pad;
  }

  const { tMin, tMax, valid: tValid } = computeTimeBounds(tArr);
  const tRange = tMax - tMin || 1;

  const handlePointerMove = (e) => {
    if (!svgRef.current || !tValid) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = findNearestTimeIndex(tArr, tMin + frac * tRange);
    if (idx >= 0) setHoverIdx(idx);
  };

  const hoverX =
    hoverIdx != null && tValid && Number.isFinite(tArr[hoverIdx])
      ? ((tArr[hoverIdx] - tMin) / tRange) * width
      : null;

  return (
    <div className="relative w-full h-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-full select-none cursor-crosshair"
        preserveAspectRatio="none"
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoverIdx(null)}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <line key={f} x1={0} x2={width} y1={f * height} y2={f * height} stroke="#ffffff" strokeOpacity="0.06" />
        ))}

        {!logScale && min < 0 && max > 0 && (
          <line
            x1={0}
            x2={width}
            y1={height - ((0 - min) / (max - min)) * height}
            y2={height - ((0 - min) / (max - min)) * height}
            stroke="#ffffff"
            strokeOpacity="0.2"
            strokeDasharray="3 3"
          />
        )}

        {visibleSeries.map((s) => {
          const ds = downsampleSeries(s.values, tArr, 260);
          return (
            <path
              key={s.name}
              d={buildTimeSeriesPath(ds.values, ds.tArr, width, height, min, max, tMin, tMax, { logScale })}
              fill="none"
              stroke={s.color}
              strokeWidth="1.6"
            />
          );
        })}

        {hoverX != null && (
          <line x1={hoverX} x2={hoverX} y1={0} y2={height} stroke="#22d3ee" strokeOpacity="0.65" strokeDasharray="2 2" />
        )}

        <text x={6} y={12} fill="#64748b" fontSize="9" fontFamily="monospace">
          {max.toExponential(2)}{yUnit ? ` ${yUnit}` : ''}
        </text>
        <text x={6} y={height - 4} fill="#64748b" fontSize="9" fontFamily="monospace">
          {min.toExponential(2)}{yUnit ? ` ${yUnit}` : ''}
        </text>
        <text x={width - 6} y={height - 4} fill="#64748b" fontSize="9" fontFamily="monospace" textAnchor="end">
          T={Number(tMax).toFixed(1)}{xUnit}
        </text>
        <text x={6} y={height - 4} dx="64" fill="#64748b" fontSize="9" fontFamily="monospace">
          T={Number(tMin).toFixed(1)}{xUnit}
        </text>
      </svg>

      {hoverIdx != null && tValid && (
        <div className="pointer-events-none absolute top-1 right-2 bg-[#040812]/90 border border-cyan-400/40 px-2 py-1 text-[10px] font-mono text-slate-200 shadow-lg space-y-0.5">
          <div className="text-cyan-300">T = {Number(tArr[hoverIdx]).toFixed(3)}{xUnit}</div>
          {visibleSeries.map((s) => {
            const v = s.values?.[hoverIdx];
            return (
              <div key={s.name} className="flex items-center justify-between gap-2">
                <span style={{ color: s.color }}>{s.name}:</span>
                <span className="tabular-nums">{Number.isFinite(v) ? v.toExponential(3) : '—'}</span>
              </div>
            );
          })}
        </div>
      )}

      {series.length > 1 && (
        <div className="absolute top-1 left-20 flex gap-1">
          {series.map((s) => (
            <button
              key={s.name}
              type="button"
              onClick={() => setHiddenSeries((p) => ({ ...p, [s.name]: !p[s.name] }))}
              className={`px-1 py-0 text-[9px] font-mono border rounded-xs ${
                hiddenSeries[s.name]
                  ? 'border-white/10 text-slate-500 opacity-50'
                  : 'border-white/20 text-slate-200 bg-black/50'
              }`}
              title={`Toggle ${s.name}`}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
