# Graphing System Specification

Implemented in `src/features/analysis/chartUtils.js` and `src/components/analysis/MultiLineChart.jsx`:
- **Actual Simulation Timestamps:** Time-series x-coordinates map proportionally to `tArr[i]`, never array indices.
- **Non-Finite Gap Handling:** `NaN`/`Infinity` entries break the SVG path (`M` after gap) instead of drawing misleading segments.
- **Large-History Safety:** Loop-based extrema (`computeMultiSeriesMinMax`) avoid `Math.min(...arr)` stack limits; `downsampleSeries` applies shape-preserving min/max envelope bucketing.
- **Interactive Inspection:** Hover crosshair + nearest-point tooltip (`findNearestTimeIndex`), unit labels, and clickable series visibility toggles.
