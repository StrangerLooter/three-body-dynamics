/**
 * Semantic UI Map of real Three-Body Dynamics routes, panels, tabs, and controls.
 * Used by highlight_ui_element, get_ui_map, and accessibility guidance.
 */

export const ALLOWLISTED_ROUTES = Object.freeze(['/app', '/', '/learn', '/science', '/guide']);

export const UI_MAP = Object.freeze([
  {
    agentId: 'transport-bar',
    label: 'Transport Bar',
    route: '/app',
    panel: 'bottom',
    description: 'Play/Pause, Reset, Step, Left/Right panel toggles, and Analysis Drawer toggle.',
  },
  {
    agentId: 'left-control-panel',
    label: 'Left Control Panel',
    route: '/app',
    panel: 'left',
    description: 'Simulation playback, visual toggles, presets, physics integrator, camera, field sampling, chaos lab, and body masses.',
  },
  {
    agentId: 'right-telemetry-panel',
    label: 'Right Telemetry Panel',
    route: '/app',
    panel: 'right',
    description: 'Live energy, momentum, angular momentum, pairwise distances, selected body inspector, and coordinate editor.',
  },
  {
    agentId: 'analysis-drawer',
    label: 'Analysis Drawer',
    route: '/app',
    panel: 'bottom-drawer',
    description: 'Charts and tabs for Energy, Phase Space, Poincaré, Momentum, Angular Momentum, Distances, Error, Chaos Lab, Research & Batch, and Validation Lab.',
  },
  {
    agentId: 'workspace-shell',
    label: 'Scientific Workspace (TBD-OS)',
    route: '/app',
    panel: 'overlay',
    description: 'Multi-window scientific dashboard with tile/cascade layout presets and draggable telemetry windows.',
  },
  {
    agentId: 'preset-selector',
    label: 'Orbit Presets',
    route: '/app',
    panel: 'left',
    description: 'Switch between normalized analogue, JPL J2000.0, Sun-Earth-Jupiter, Figure-8, Lagrange Triangle, Hierarchical Triple, Equal-Mass Chaos, and Restricted Three-Body.',
  },
  {
    agentId: 'integrator-select',
    label: 'Numerical Integrator Selector',
    route: '/app',
    panel: 'left',
    description: 'Choose fixed-step integrator: RK4, Velocity Verlet, Yoshida 4, or Forward Euler.',
  },
  {
    agentId: 'chaos-lab-section',
    label: 'Chaos Lab Controls',
    route: '/app',
    panel: 'left',
    description: 'Configure perturbation epsilon, target body, type, enable/disable twin-system comparison, and flip velocities.',
  },
  {
    agentId: 'body-masses-section',
    label: 'Body Mass Sliders',
    route: '/app',
    panel: 'left',
    description: 'Adjust masses for Body 1, Body 2, and Body 3.',
  },
  {
    agentId: 'top-status-bar',
    label: 'Top Status Bar',
    route: '/app',
    panel: 'top',
    description: 'Simulation status, time, FPS, dt, active integrator, camera mode, Workspace button, Quality tier, and Copilot toggle.',
  },
]);

export function findUiElement(query) {
  if (!query || typeof query !== 'string') return null;
  const q = query.trim().toLowerCase();
  return (
    UI_MAP.find((item) => item.agentId === q) ||
    UI_MAP.find((item) => item.label.toLowerCase() === q) ||
    UI_MAP.find((item) => item.agentId.includes(q)) ||
    UI_MAP.find((item) => item.label.toLowerCase().includes(q)) ||
    UI_MAP.find((item) => item.description.toLowerCase().includes(q)) ||
    null
  );
}
