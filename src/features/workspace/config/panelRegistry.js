/**
 * Declarative Panel Catalog and Dashboard Workspace Presets.
 */

export const PANEL_CATALOG = {
  'energy-monitor': {
    type: 'energy-monitor',
    title: 'Energy & Drift Monitor',
    category: 'Visualization',
    defaultSize: { width: 520, height: 280 },
    minSize: { minWidth: 300, minHeight: 210 },
  },
  'distances-monitor': {
    type: 'distances-monitor',
    title: 'Pairwise Distances',
    category: 'Visualization',
    defaultSize: { width: 480, height: 270 },
    minSize: { minWidth: 300, minHeight: 210 },
  },
  'momentum-monitor': {
    type: 'momentum-monitor',
    title: 'Momentum & Angular Momentum',
    category: 'Visualization',
    defaultSize: { width: 480, height: 270 },
    minSize: { minWidth: 300, minHeight: 210 },
  },
  'numerical-diagnostics': {
    type: 'numerical-diagnostics',
    title: 'Numerical Diagnostics',
    category: 'Diagnostics',
    defaultSize: { width: 380, height: 240 },
    minSize: { minWidth: 280, minHeight: 190 },
  },
  'body-inspector': {
    type: 'body-inspector',
    title: 'Body Telemetry Inspector',
    category: 'Telemetry',
    defaultSize: { width: 380, height: 250 },
    minSize: { minWidth: 280, minHeight: 190 },
  },
  'chaos-monitor': {
    type: 'chaos-monitor',
    title: 'Chaos & Lyapunov Monitor',
    category: 'Advanced Dynamics',
    defaultSize: { width: 480, height: 270 },
    minSize: { minWidth: 300, minHeight: 210 },
  },
  'cr3bp-jacobi': {
    type: 'cr3bp-jacobi',
    title: 'CR3BP & Jacobi Validity',
    category: 'Advanced Dynamics',
    defaultSize: { width: 380, height: 220 },
    minSize: { minWidth: 280, minHeight: 180 },
  },
  'event-log': {
    type: 'event-log',
    title: 'Simulation Event Log',
    category: 'Logs',
    defaultSize: { width: 460, height: 240 },
    minSize: { minWidth: 300, minHeight: 180 },
  },
  'validation-lab': {
    type: 'validation-lab',
    title: 'Validation Laboratory',
    category: 'Research',
    defaultSize: { width: 640, height: 320 },
    minSize: { minWidth: 360, minHeight: 240 },
  },
  'system-controls': {
    type: 'system-controls',
    title: 'Simulation Kernel & Presets',
    category: 'System',
    defaultSize: { width: 380, height: 310 },
    minSize: { minWidth: 300, minHeight: 240 },
  },
  'batch-studio': {
    type: 'batch-studio',
    title: 'Monte Carlo Batch Studio',
    category: 'Research',
    defaultSize: { width: 520, height: 300 },
    minSize: { minWidth: 340, minHeight: 220 },
  },
};

export const PANEL_LIST = Object.values(PANEL_CATALOG);

export const WORKSPACE_PRESETS = {
  missionOverview: {
    key: 'missionOverview',
    label: 'Mission Overview',
    windows: [
      { type: 'energy-monitor', position: { x: 20, y: 16 }, size: { width: 520, height: 270 } },
      { type: 'distances-monitor', position: { x: 560, y: 16 }, size: { width: 480, height: 270 } },
      { type: 'numerical-diagnostics', position: { x: 20, y: 304 }, size: { width: 380, height: 230 } },
      { type: 'event-log', position: { x: 420, y: 304 }, size: { width: 620, height: 230 } },
    ],
  },
  scientificAnalysis: {
    key: 'scientificAnalysis',
    label: 'Scientific Analysis',
    windows: [
      { type: 'energy-monitor', position: { x: 20, y: 16 }, size: { width: 540, height: 280 } },
      { type: 'momentum-monitor', position: { x: 580, y: 16 }, size: { width: 500, height: 280 } },
      { type: 'distances-monitor', position: { x: 20, y: 312 }, size: { width: 540, height: 260 } },
      { type: 'validation-lab', position: { x: 580, y: 312 }, size: { width: 540, height: 260 } },
    ],
  },
  chaosStability: {
    key: 'chaosStability',
    label: 'Chaos & Stability',
    windows: [
      { type: 'chaos-monitor', position: { x: 20, y: 16 }, size: { width: 520, height: 280 } },
      { type: 'cr3bp-jacobi', position: { x: 560, y: 16 }, size: { width: 400, height: 240 } },
      { type: 'body-inspector', position: { x: 20, y: 312 }, size: { width: 420, height: 240 } },
    ],
  },
  minimalFocus: {
    key: 'minimalFocus',
    label: 'Minimal Focus',
    windows: [
      { type: 'energy-monitor', position: { x: 24, y: 20 }, size: { width: 640, height: 340 } },
    ],
  },
};
