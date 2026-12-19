/**
 * Declarative, validated multi-step Workflow Recipes for Project JARVIS.
 */

export const WORKFLOW_RECIPES = Object.freeze([
  {
    id: 'load-figure8-run',
    title: 'Load Figure-8 & Run',
    description: 'Load the planar Chenciner–Montgomery Figure-8 choreography and start playback.',
    steps: [
      { tool: 'load_simulation_preset', arguments: { presetKey: 'figureEight' } },
      { tool: 'play_simulation', arguments: {} },
    ],
    rollback: 'Undo restores the prior preset snapshot when available.',
  },
  {
    id: 'energy-diagnostics-view',
    title: 'Inspect Energy Diagnostics',
    description: 'Pause the simulation and open the Analysis Drawer on the Energy tab.',
    steps: [
      { tool: 'pause_simulation', arguments: {} },
      { tool: 'open_analysis_drawer', arguments: {} },
      { tool: 'set_analysis_tab', arguments: { tab: 'energy' } },
    ],
    rollback: 'Undo closes the drawer and resumes playback if it was running.',
  },
  {
    id: 'chaos-divergence-lab',
    title: 'Configure Chaos Comparison',
    description: 'Set perturbation epsilon to 1e-6, initialize twin-system Chaos Lab, and open the Chaos tab.',
    steps: [
      { tool: 'set_chaos_config', arguments: { epsilon: 1e-6 } },
      { tool: 'enable_chaos_lab', arguments: {} },
      { tool: 'set_analysis_tab', arguments: { tab: 'chaos' } },
    ],
    rollback: 'Undo disables Chaos Lab and restores the previous analysis tab.',
  },
  {
    id: 'symplectic-verlet-setup',
    title: 'Symplectic Velocity Verlet Check',
    description: 'Switch to Velocity Verlet with fixed dt = 0.002 and show numerical error diagnostics.',
    steps: [
      { tool: 'set_integrator', arguments: { integrator: 'verlet' } },
      { tool: 'set_timestep', arguments: { dt: 0.002 } },
      { tool: 'set_analysis_tab', arguments: { tab: 'error' } },
    ],
    rollback: 'Undo restores the previous integrator, timestep, and tab.',
  },
  {
    id: 'poincare-inspection',
    title: 'Poincaré Surface of Section',
    description: 'Open the Analysis Drawer directly to the interpolated y = 0 (v_y > 0) Poincaré section.',
    steps: [
      { tool: 'open_analysis_drawer', arguments: {} },
      { tool: 'set_analysis_tab', arguments: { tab: 'poincare' } },
    ],
    rollback: 'Undo restores the previous analysis tab.',
  },
  {
    id: 'minimal-focus-workspace',
    title: 'Minimal Energy Focus Workspace',
    description: 'Open TBD-OS Workspace in Minimal Focus preset and maximize the Energy & Drift Monitor.',
    steps: [
      { tool: 'open_workspace', arguments: {} },
      { tool: 'workspace_apply_preset', arguments: { presetKey: 'minimalFocus' } },
      { tool: 'workspace_maximize_window', arguments: { windowId: 'energy-monitor' } },
    ],
    rollback: 'Close workspace to return directly to the 3D viewport.',
  },
]);
