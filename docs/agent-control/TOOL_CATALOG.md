# Project JARVIS — Tool Catalog & Workflow Recipes

**Total Allowlisted Tools:** 70  
**Source of truth:** `src/features/agent-control/tools/toolRegistry.js`

| Tool | Category | Risk | Undoable | Description |
| --- | --- | --- | --- | --- |
| `get_simulation_snapshot` | read | `read_only` | no | Read a compact versioned snapshot of simulation, layout, and visualization state. |
| `get_selected_body_data` | read | `read_only` | no | Read mass, position, velocity, and speed of the selected body (or a specific index). |
| `get_all_body_states` | read | `read_only` | no | Read states for all three bodies. |
| `get_simulation_energy` | read | `read_only` | no | Read kinetic, potential, total energy, and relative energy error. |
| `get_conservation_diagnostics` | read | `read_only` | no | Read energy error, linear momentum \|P\|, angular momentum \|L\|, center of mass, and Jacobi validity. |
| `get_pairwise_distances` | read | `read_only` | no | Read pairwise separations between bodies 1, 2, and 3. |
| `get_current_integrator` | read | `read_only` | no | Read active numerical integrator, fixed timestep, speed, and adaptive settings. |
| `list_available_presets` | read | `read_only` | no | List all available orbit presets with provenance status. |
| `list_available_integrators` | read | `read_only` | no | List supported numerical integration schemes. |
| `get_workspace_state` | read | `read_only` | no | Read Scientific Workspace (TBD-OS) open status, active preset, and open windows. |
| `get_analysis_state` | read | `read_only` | no | Read Analysis Drawer visibility and active tab. |
| `get_camera_state` | read | `read_only` | no | Read active camera tracking mode. |
| `get_chaos_state` | read | `read_only` | no | Read Chaos Lab twin-system divergence and finite-time divergence estimate. |
| `get_ui_map` | read | `read_only` | no | List semantic UI sections and controls available for highlighting or navigation. |
| `play_simulation` | simulation | `low_risk` | yes | Start or resume the simulation playback. |
| `pause_simulation` | simulation | `low_risk` | yes | Pause the simulation playback. |
| `step_simulation` | simulation | `low_risk` | no | Advance the simulation by a specified number of discrete frames (default 1). |
| `set_simulation_speed` | simulation | `low_risk` | yes | Set simulation playback speed multiplier (`0.05`–`100`). |
| `set_integrator` | simulation | `low_risk` | yes | Switch numerical integrator (`rk4`, `verlet`, `yoshida4`, `euler`). |
| `set_camera_mode` | visualization | `low_risk` | yes | Switch the 3D camera tracking mode. |
| `reset_camera` | visualization | `low_risk` | no | Reset camera framing to default Auto Orbit. |
| `select_body` | simulation | `low_risk` | yes | Select Body 1, 2, or 3 (index `0`–`2`) in the telemetry inspector. |
| `toggle_trails` | visualization | `low_risk` | yes | Show or hide 3D trajectory trails. |
| `toggle_vectors` | visualization | `low_risk` | yes | Show or hide velocity/acceleration vectors. |
| `toggle_axes` | visualization | `low_risk` | yes | Show or hide coordinate axes. |
| `toggle_labels` | visualization | `low_risk` | yes | Show or hide 3D body labels. |
| `toggle_com_marker` | visualization | `low_risk` | yes | Show or hide center-of-mass marker. |
| `toggle_grid` | visualization | `low_risk` | yes | Show or hide reference plane grid. |
| `toggle_potential_relief` | visualization | `low_risk` | yes | Show or hide Newtonian scalar potential relief surface Φ(r) (SpaceGrid; not literal spacetime curvature). |
| `toggle_lagrange_points` | visualization | `low_risk` | yes | Show or hide Lagrange points L1–L5. |
| `toggle_ftle_trails` | visualization | `low_risk` | yes | Show or hide finite-time divergence (FTLE) trail coloring when Chaos Lab is enabled. |
| `toggle_audio_mute` | visualization | `low_risk` | yes | Mute or unmute procedural gravitational sonification audio. |
| `set_field_mode` | visualization | `low_risk` | yes | Select gravitational field sampling mode (`off`, `lines`, `vectors`, `particles`, `potential`). |
| `clear_trails` | visualization | `low_risk` | no | Clear recorded 3D trajectory trail buffers. |
| `set_panel_visibility` | layout | `low_risk` | yes | Show or hide `left` controls or `right` telemetry panel. |
| `open_analysis_drawer` | analysis | `low_risk` | yes | Open the bottom Analysis Drawer. |
| `close_analysis_drawer` | analysis | `low_risk` | yes | Close the bottom Analysis Drawer. |
| `set_analysis_tab` | analysis | `low_risk` | yes | Switch active tab inside the Analysis Drawer (also opens it). |
| `open_workspace` | workspace | `low_risk` | yes | Open the Scientific Workspace (TBD-OS). |
| `close_workspace` | workspace | `low_risk` | yes | Close the Scientific Workspace (TBD-OS). |
| `workspace_open_panel` | workspace | `low_risk` | no | Open or focus a predefined window inside TBD-OS Workspace. |
| `workspace_close_window` | workspace | `low_risk` | no | Close a window inside TBD-OS Workspace. |
| `workspace_minimize_window` | workspace | `low_risk` | no | Minimize a window inside TBD-OS Workspace. |
| `workspace_maximize_window` | workspace | `low_risk` | no | Maximize a window inside TBD-OS Workspace (opens it first if needed). |
| `workspace_restore_window` | workspace | `low_risk` | no | Restore a minimized or maximized window inside TBD-OS Workspace. |
| `workspace_focus_window` | workspace | `low_risk` | no | Focus and raise a window in TBD-OS Workspace. |
| `workspace_apply_preset` | workspace | `low_risk` | no | Apply a TBD-OS Workspace layout preset. |
| `workspace_tile_windows` | workspace | `low_risk` | no | Auto-tile open workspace windows in a grid. |
| `workspace_cascade_windows` | workspace | `low_risk` | no | Cascade open workspace windows. |
| `highlight_ui_element` | guidance | `low_risk` | no | Highlight an allowlisted UI control with a non-intercepting outline. |
| `navigate_route` | navigation | `low_risk` | no | Navigate to an allowlisted in-app route (`/app`, `/`, `/learn`, `/science`, `/guide`). |
| `load_simulation_preset` | simulation | `medium_risk` | yes | Load one of the 8 built-in orbital presets (with state backup undo). |
| `set_body_mass` | simulation | `medium_risk` | yes | Update mass of Body 1, 2, or 3 (`0.001`–`100`). |
| `set_body_state` | simulation | `medium_risk` | yes | Update live position and/or velocity vector `[x, y, z]` of Body 1, 2, or 3 through App state controls. |
| `set_timestep` | simulation | `medium_risk` | yes | Set fixed integration timestep `dt` (`0.00001`–`0.1`). |
| `set_adaptive_integration` | simulation | `medium_risk` | no | Configure adaptive timestepping (`dopri45` or `stepDoubling`, bounds, tolerance). |
| `set_worker_offload` | simulation | `low_risk` | yes | Enable or disable Web Worker physics offload. |
| `set_chaos_config` | analysis | `medium_risk` | no | Configure Chaos Lab perturbation `epsilon`, `perturbTarget`, or `perturbType`. |
| `enable_chaos_lab` | analysis | `medium_risk` | yes | Initialize twin-system Chaos Lab divergence comparison. |
| `disable_chaos_lab` | analysis | `low_risk` | yes | Disable Chaos Lab twin-system divergence comparison. |
| `flip_velocities` | analysis | `medium_risk` | yes | Flip all body velocities (`v -> -v`) for time-reversal testing. |
| `export_simulation_csv` | export | `medium_risk` | no | Download recorded telemetry history as CSV. |
| `export_experiment_json` | export | `medium_risk` | no | Download versioned experiment manifest and history as JSON. |
| `reset_simulation` | simulation | `high_risk` | no | Reset simulation to initial conditions (always confirms). |
| `reset_workspace_layout` | workspace | `high_risk` | no | Reset workspace windows to Mission Overview (always confirms). |
| `copy_share_url` | export | `high_risk` | no | Encode state into URL hash and copy to clipboard (always confirms). |
| `get_neural_baseline_summary` | research | `read_only` | no | Read verified Phase 2 Neural Lab baseline benchmark summary (`reference-numerical` vs `ml-prediction`). |
| `recommend_adaptive_timestep` | research | `read_only` | no | Estimate dynamical difficulty and recommend a bounded timestep `dt ∈ [dtMin, dtMax]` with authoritative solver fallback. |
| `run_chaos_perturbation_check` | research | `high_risk` | no | Run a bounded deterministic Chaos Lab perturbation / finite-time divergence check (always confirms). |
| `run_quantum_sim_demo` | research | `high_risk` | no | Run a bounded 1–4 qubit exact classical `quantum-simulation` demo (Bell or 2–3 qubit orbital QAOA; zero quantum advantage; always confirms). |

## Declarative Workflow Recipes (`workflows.js`)

1. `load-figure8-run` — Load Figure-8 Orbit & start playback.
2. `energy-diagnostics-view` — Pause & open Analysis Drawer on Energy tab.
3. `chaos-divergence-lab` — Set `epsilon = 1e-6`, enable Chaos Lab, open Chaos tab.
4. `symplectic-verlet-setup` — Switch to Velocity Verlet, `dt = 0.002`, open Numerical Error tab.
5. `poincare-inspection` — Open Analysis Drawer directly to Poincaré section.
6. `minimal-focus-workspace` — Open TBD-OS Workspace in Minimal Focus preset & maximize Energy Monitor.
