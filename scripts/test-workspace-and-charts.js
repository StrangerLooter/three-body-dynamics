import assert from 'node:assert';
import {
  computeMultiSeriesMinMax,
  computeTimeBounds,
  downsampleSeries,
  buildTimeSeriesPath,
  findNearestTimeIndex,
} from '../src/features/analysis/chartUtils.js';
import {
  workspaceReducer,
  buildPresetState,
  validateAndMigrateLayout,
} from '../src/features/workspace/state/workspaceReducer.js';
import { selectDashboardSnapshot } from '../src/features/dashboard/data/simulationSelectors.js';

console.log('🧪 Starting Workspace Window Manager & Graphing Test Suite...\n');

// 1. Graph correctness: nonuniform timestamps, NaN gaps, large-array safety, log scale, downsampling
{
  // Large array (50,000 samples) must not overflow call stack
  const large = new Array(50000).fill(0).map((_, i) => Math.sin(i * 0.01));
  const largeT = new Array(50000).fill(0).map((_, i) => i * 0.001);
  const mm = computeMultiSeriesMinMax([{ values: large }]);
  assert(mm.min <= -0.99 && mm.max >= 0.99, 'Loop extrema handles 50k samples');

  const ds = downsampleSeries(large, largeT, 200);
  assert(ds.values.length <= 400, 'Downsampler bounds SVG segment count');

  // Nonuniform timestamps must map proportionally to time, not index
  const tNonuniform = [0, 0.1, 0.9, 1.0];
  const vals = [0, 1, 1, 0];
  const path = buildTimeSeriesPath(vals, tNonuniform, 100, 100, 0, 1, 0, 1);
  assert.ok(path.includes('L10.0,0.0') && path.includes('L90.0,0.0'), `Expected nonuniform time x=10,90; got ${path}`);

  // NaN gap must break path with 'M' instead of connecting across gap
  const gapPath = buildTimeSeriesPath([0, 1, NaN, 2, 3], [0, 1, 2, 3, 4], 100, 100, 0, 3, 0, 4);
  const mCount = (gapPath.match(/M/g) || []).length;
  assert.strictEqual(mCount, 2, `NaN gap must produce 2 M subpaths, got ${mCount}`);

  // Log scale rejects non-positive values
  const logMm = computeMultiSeriesMinMax([{ values: [-5, 0, 10, 100] }], { positiveOnly: true });
  assert.strictEqual(logMm.min, 10);
  assert.strictEqual(logMm.max, 100);

  assert.strictEqual(findNearestTimeIndex([0, 0.5, 2.0, 5.0], 1.8), 2);
  console.log('  ✅ PASS: Graph timestamps, NaN gaps, 50k safety, log bounds & downsampling');
}

// 2. Workspace Window Manager lifecycle, clamping & corrupted layout recovery
{
  let st = buildPresetState('minimalFocus');
  assert.strictEqual(st.windows.length, 1);

  st = workspaceReducer(st, { type: 'OPEN_PANEL', panelType: 'distances-monitor' });
  assert.strictEqual(st.windows.length, 2);

  st = workspaceReducer(st, { type: 'MINIMIZE_WINDOW', id: 'distances-monitor' });
  assert.strictEqual(st.windows.find((w) => w.id === 'distances-monitor').minimized, true);

  st = workspaceReducer(st, { type: 'RESTORE_WINDOW', id: 'distances-monitor' });
  assert.strictEqual(st.windows.find((w) => w.id === 'distances-monitor').minimized, false);

  st = workspaceReducer(st, { type: 'TOGGLE_MAXIMIZE_WINDOW', id: 'distances-monitor' });
  assert.strictEqual(st.windows.find((w) => w.id === 'distances-monitor').maximized, true);

  st = workspaceReducer(st, {
    type: 'MOVE_WINDOW',
    id: 'distances-monitor',
    position: { x: -500, y: 9999 },
    viewport: { width: 1280, height: 720 },
  });
  const moved = st.windows.find((w) => w.id === 'distances-monitor');
  assert(moved.position.x >= 8 && moved.position.y <= 720 - 150, 'Window bounds clamped to viewport');

  st = workspaceReducer(st, { type: 'TOGGLE_PIN_WINDOW', id: 'distances-monitor' });
  assert.strictEqual(st.windows.find((w) => w.id === 'distances-monitor').pinned, true);

  st = workspaceReducer(st, { type: 'TILE_WINDOWS', viewport: { width: 1280, height: 720 } });
  st = workspaceReducer(st, { type: 'CASCADE_WINDOWS', viewport: { width: 1280, height: 720 } });

  st = workspaceReducer(st, { type: 'CLOSE_WINDOW', id: 'distances-monitor' });
  assert.strictEqual(st.windows.length, 1);

  // Corrupted & unknown panel layout recovery
  const recovered = validateAndMigrateLayout('{"windows":[{"type":"evil_unknown"},{"type":"energy-monitor"},{"type":"energy-monitor"}]}');
  assert.strictEqual(recovered.windows.length, 1, 'Deduplicates and drops unknown panel types');
  const fallback = validateAndMigrateLayout('not-valid-json{{{');
  assert.strictEqual(fallback.presetKey, 'missionOverview', 'Corrupted JSON falls back safely');
  console.log('  ✅ PASS: Workspace window lifecycle, clamping & layout migration');
}

// 3. Read-only dashboard selector
{
  const snap = selectDashboardSnapshot({ sim: { dt: 0.01 }, ui: { running: false, simTime: 3.5 }, history: { t: [0, 1] } });
  assert.strictEqual(snap.status.simTime, 3.5);
  assert.strictEqual(snap.history.t.length, 2);
  console.log('  ✅ PASS: Dashboard read-only selector verified\n');
}

console.log('🎉 All Workspace & Graphing tests passed!');
