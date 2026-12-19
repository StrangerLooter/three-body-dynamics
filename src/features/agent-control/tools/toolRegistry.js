/**
 * Authoritative Allowlisted Tool Registry for Project JARVIS.
 * Every tool has a strict JSON schema, risk classification, real domain executor,
 * postcondition verifier, and optional undo descriptor.
 *
 * Notice: No tool evaluates arbitrary code, accesses secrets, or fabricates missing UI features.
 */

import { CAMERA_MODES } from '../../../constants/cameraModes.js';
import { SOFTENING_SQ } from '../../../physics/vectorMath.js';
import { PRESET_PROVENANCE } from '../../../constants/presetMetadata.js';
import { PANEL_CATALOG, WORKSPACE_PRESETS } from '../../workspace/config/panelRegistry.js';
import { RISK_LEVELS } from '../core/policyEngine.js';
import { validateAgainstSchema } from './schemaValidator.js';
import { ALLOWLISTED_ROUTES, UI_MAP, findUiElement } from '../adapters/uiMap.js';

const CHAOS_METHODS_ENUM = Object.freeze([
  'twin_perturbation',
  'benettin_renormalized',
  'variational_tangent',
]);

export const PRESET_KEYS = Object.freeze([
  'solarSystem',
  'solarSystemJPL',
  'sunEarthJupiter',
  'figureEight',
  'lagrangeTriangle',
  'hierarchical',
  'chaos',
  'restricted',
]);

export const INTEGRATOR_IDS = Object.freeze(['rk4', 'verlet', 'yoshida4', 'euler']);

export const CAMERA_MODE_KEYS = Object.freeze(CAMERA_MODES.map((m) => m.key));

export const ANALYSIS_TAB_KEYS = Object.freeze([
  'energy',
  'phasespace',
  'poincare',
  'momentum',
  'angular',
  'distances',
  'error',
  'chaos',
  'research',
  'validation',
]);

export const FIELD_MODE_KEYS = Object.freeze(['off', 'lines', 'vectors', 'particles', 'potential']);

export const WORKSPACE_PANEL_KEYS = Object.freeze(Object.keys(PANEL_CATALOG));
export const WORKSPACE_PRESET_KEYS = Object.freeze(Object.keys(WORKSPACE_PRESETS));

const INTEGRATOR_INFO = Object.freeze({
  rk4: { id: 'rk4', name: 'Runge-Kutta 4th Order', order: 4, symplectic: false },
  verlet: { id: 'verlet', name: 'Velocity Verlet', order: 2, symplectic: true },
  yoshida4: { id: 'yoshida4', name: 'Yoshida 4th-Order Composition', order: 4, symplectic: true },
  euler: { id: 'euler', name: 'Forward Euler', order: 1, symplectic: false },
});

const EMPTY_SCHEMA = { type: 'object', properties: {}, additionalProperties: false };

const FLAG_KEY_MAP = Object.freeze({
  toggle_trails: 'trailsOn',
  toggle_vectors: 'showVectors',
  toggle_axes: 'showAxes',
  toggle_labels: 'showLabels',
  toggle_com_marker: 'showCOM',
  toggle_grid: 'showGrid',
  toggle_potential_relief: 'showSpacetime',
  toggle_lagrange_points: 'showLagrange',
  toggle_ftle_trails: 'ftleTrailsOn',
});

function makeBooleanToggleTool({ name, category, description, flagKey, label }) {
  return {
    name,
    category,
    description,
    inputSchema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
      },
      required: ['enabled'],
      additionalProperties: false,
    },
    risk: RISK_LEVELS.LOW,
    requiresConfirmationByDefault: false,
    undoable: true,
    execute(args, adapter) {
      const prev = Boolean(adapter.getSnapshot().visualization[flagKey]);
      adapter.setVisualFlag(flagKey, args.enabled);
      return {
        prev,
        next: args.enabled,
        undo: {
          description: `${label} -> ${prev ? 'ON' : 'OFF'}`,
          expectedPostValue: args.enabled,
          readCurrent: (ad) => Boolean(ad.getSnapshot().visualization[flagKey]),
          undo: (ad) => ad.setVisualFlag(flagKey, prev),
          redo: (ad) => ad.setVisualFlag(flagKey, args.enabled),
        },
      };
    },
    verify(args, adapter) {
      const actual = Boolean(adapter.getSnapshot().visualization[flagKey]);
      return actual === args.enabled
        ? { ok: true, actual }
        : { ok: false, reason: `Expected ${label} to be ${args.enabled}, got ${actual}.` };
    },
    summarize(args) {
      return `${label} ${args.enabled ? 'enabled' : 'hidden'}.`;
    },
  };
}

function approxEq(a, b, tol = 1e-6) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

function defineTools() {
  const tools = [
    // ======================== READ-ONLY OBSERVATION ========================
    {
      name: 'get_simulation_snapshot',
      category: 'read',
      description: 'Read a compact versioned snapshot of simulation, layout, and visualization state.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return adapter.getSnapshot();
      },
      verify(_args, _adapter, result) {
        return result && typeof result === 'object'
          ? { ok: true }
          : { ok: false, reason: 'Snapshot unavailable.' };
      },
      summarize(_args, res) {
        const s = res.simulation;
        return `Preset ${s.presetKey}, ${s.running ? 'running' : 'paused'} at t=${Number(s.simTime).toFixed(2)}s, integrator ${s.integrator.toUpperCase()}, speed ${s.speed}×, dt ${s.dt}.`;
      },
    },
    {
      name: 'get_selected_body_data',
      category: 'read',
      description: 'Read mass, position, velocity, and speed of the selected body (or a specific index).',
      inputSchema: {
        type: 'object',
        properties: {
          bodyIndex: { type: 'integer', minimum: 0, maximum: 2 },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      async execute(args, adapter) {
        const { recommendTimestep } = await import('../../adaptive-assist/index.js');
        const snap = adapter.getSnapshot();
        const idx = args.bodyIndex ?? snap.simulation.selectedBody;
        const body = adapter.getBodyState(idx);
        return { bodyIndex: idx, ...body };
      },
      verify(_args, _adapter, res) {
        return res && Array.isArray(res.pos)
          ? { ok: true }
          : { ok: false, reason: 'Body state unavailable.' };
      },
      summarize(_args, res) {
        return `Body ${res.bodyIndex + 1}: mass ${Number(res.mass).toFixed(3)}, speed ${Number(res.speed).toFixed(3)}, pos [${res.pos.map((v) => Number(v).toFixed(2)).join(', ')}].`;
      },
    },
    {
      name: 'get_all_body_states',
      category: 'read',
      description: 'Read states for all three bodies.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return { bodies: [0, 1, 2].map((i) => ({ bodyIndex: i, ...adapter.getBodyState(i) })) };
      },
      verify(_args, _adapter, res) {
        return Array.isArray(res?.bodies) && res.bodies.length === 3
          ? { ok: true }
          : { ok: false, reason: 'Failed to read all three body states.' };
      },
      summarize(_args, res) {
        return res.bodies
          .map((b) => `Body ${b.bodyIndex + 1} m=${Number(b.mass).toFixed(2)} |v|=${Number(b.speed).toFixed(2)}`)
          .join('; ') + '.';
      },
    },
    {
      name: 'get_simulation_energy',
      category: 'read',
      description: 'Read kinetic, potential, total energy, and relative energy error.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return adapter.getDiagnostics();
      },
      verify(_args, _adapter, res) {
        return res?.energy ? { ok: true } : { ok: false, reason: 'Energy diagnostics unavailable.' };
      },
      summarize(_args, res) {
        return `Total energy ${Number(res.energy.total).toFixed(4)} (KE ${Number(res.energy.KE).toFixed(4)}, PE ${Number(res.energy.PE).toFixed(4)}), relative error ${Number(res.energyError).toExponential(2)}.`;
      },
    },
    {
      name: 'get_conservation_diagnostics',
      category: 'read',
      description: 'Read energy error, linear momentum |P|, angular momentum |L|, center of mass, and Jacobi validity.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return adapter.getDiagnostics();
      },
      verify(_args, _adapter, res) {
        return res && typeof res.energyError === 'number'
          ? { ok: true }
          : { ok: false, reason: 'Conservation diagnostics unavailable.' };
      },
      summarize(_args, res) {
        const j = res.jacobi?.cj != null
          ? ` Jacobi C_J ${Number(res.jacobi.cj).toFixed(4)} (${res.jacobi.isValidCR3BP ? 'valid CR3BP' : 'estimate only'}).`
          : '';
        return `Relative energy error is ${Number(res.energyError).toExponential(2)}, |P|=${Number(res.momentumMag).toExponential(2)}, |L|=${Number(res.angMomentumMag).toFixed(4)}.${j}`;
      },
    },
    {
      name: 'get_pairwise_distances',
      category: 'read',
      description: 'Read pairwise separations between bodies 1, 2, and 3.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        const d = adapter.getDiagnostics();
        return { pairDist: d.pairDist, minDist: d.minDist, maxDist: d.maxDist };
      },
      verify(_args, _adapter, res) {
        return res?.pairDist ? { ok: true } : { ok: false, reason: 'Pairwise distances unavailable.' };
      },
      summarize(_args, res) {
        const p = res.pairDist;
        return `Separations: d12=${Number(p.d01).toFixed(3)}, d13=${Number(p.d02).toFixed(3)}, d23=${Number(p.d12).toFixed(3)}.`;
      },
    },
    {
      name: 'get_current_integrator',
      category: 'read',
      description: 'Read active numerical integrator, fixed timestep, speed, and adaptive settings.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        const s = adapter.getSnapshot().simulation;
        return {
          integrator: s.integrator,
          info: INTEGRATOR_INFO[s.integrator] || null,
          dt: s.dt,
          speed: s.speed,
          adaptiveOn: s.adaptiveOn,
          adaptiveMethod: s.adaptiveMethod,
        };
      },
      verify(_args, _adapter, res) {
        return Boolean(res?.integrator) ? { ok: true } : { ok: false, reason: 'Integrator state unavailable.' };
      },
      summarize(_args, res) {
        const mode = res.adaptiveOn ? `adaptive (${res.adaptiveMethod})` : `fixed dt=${res.dt}`;
        return `Integrator is ${res.info?.name || res.integrator} with ${mode} at ${res.speed}× speed.`;
      },
    },
    {
      name: 'list_available_presets',
      category: 'read',
      description: 'List all available orbit presets with provenance status.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute() {
        return PRESET_KEYS.map((k) => ({
          key: k,
          family: PRESET_PROVENANCE[k]?.family || 'unknown',
          units: PRESET_PROVENANCE[k]?.units || 'unknown',
          status: PRESET_PROVENANCE[k]?.verificationStatus || 'unknown',
        }));
      },
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        return `Available presets: ${res.map((p) => p.key).join(', ')}.`;
      },
    },
    {
      name: 'list_available_integrators',
      category: 'read',
      description: 'List supported numerical integration schemes.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute: () => Object.values(INTEGRATOR_INFO),
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        return `Integrators: ${res.map((i) => `${i.id} (${i.name})`).join(', ')}.`;
      },
    },
    {
      name: 'get_workspace_state',
      category: 'read',
      description: 'Read Scientific Workspace (TBD-OS) open status, active preset, and open windows.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return {
          workspaceOpen: adapter.getSnapshot().layout.workspaceOpen,
          layout: adapter.getWorkspaceLayout(),
        };
      },
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        const count = res.layout?.windows?.length || 0;
        return `Workspace is ${res.workspaceOpen ? 'open' : 'closed'} with ${count} window${count === 1 ? '' : 's'} (preset ${res.layout?.presetKey || 'missionOverview'}).`;
      },
    },
    {
      name: 'get_analysis_state',
      category: 'read',
      description: 'Read Analysis Drawer visibility and active tab.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        const l = adapter.getSnapshot().layout;
        return { analysisOpen: l.analysisOpen, analysisTab: l.analysisTab };
      },
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        return `Analysis drawer is ${res.analysisOpen ? 'open' : 'closed'} (tab: ${res.analysisTab}).`;
      },
    },
    {
      name: 'get_camera_state',
      category: 'read',
      description: 'Read active camera tracking mode.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        return { cameraMode: adapter.getSnapshot().visualization.cameraMode };
      },
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        return `Camera mode is ${res.cameraMode}.`;
      },
    },
    {
      name: 'get_chaos_state',
      category: 'read',
      description: 'Read Chaos Lab twin-system divergence and finite-time divergence estimate.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        const s = adapter.getSnapshot().simulation;
        const d = adapter.getDiagnostics();
        return {
          chaosOn: s.chaosOn,
          epsilon: s.epsilon,
          perturbTarget: s.perturbTarget,
          perturbType: s.perturbType,
          chaosInitialSep: d.chaosInitialSep,
          chaosSep: d.chaosSep,
          chaosMaxSep: d.chaosMaxSep,
          chaosLyapFiniteTime: d.chaosLyap,
        };
      },
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        if (!res.chaosOn) {
          return `Chaos Lab is off (configured epsilon ${res.epsilon}, target ${res.perturbTarget}).`;
        }
        const ft = res.chaosLyapFiniteTime != null ? Number(res.chaosLyapFiniteTime).toExponential(2) : 'pending';
        return `Chaos Lab active. Twin separation ${Number(res.chaosSep).toExponential(2)}, finite-time divergence λ_FT ${ft} (not a converged asymptotic Lyapunov exponent).`;
      },
    },
    {
      name: 'get_ui_map',
      category: 'read',
      description: 'List semantic UI sections and controls available for highlighting or navigation.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute: () => UI_MAP,
      verify: () => ({ ok: true }),
      summarize(_args, res) {
        return `Mapped ${res.length} UI regions including controls, telemetry, analysis drawer, and workspace.`;
      },
    },

    // ======================== LOW-RISK REVERSIBLE ACTIONS ========================
    {
      name: 'play_simulation',
      category: 'simulation',
      description: 'Start or resume the simulation playback.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = adapter.getSnapshot().simulation.running;
        adapter.play();
        return {
          undo: {
            description: prev ? 'Keep simulation running' : 'Pause simulation',
            expectedPostValue: true,
            readCurrent: (ad) => ad.getSnapshot().simulation.running,
            undo: (ad) => (prev ? ad.play() : ad.pause()),
            redo: (ad) => ad.play(),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().simulation.running === true
          ? { ok: true }
          : { ok: false, reason: 'Simulation failed to enter running state.' };
      },
      summarize: () => 'Simulation running.',
    },
    {
      name: 'pause_simulation',
      category: 'simulation',
      description: 'Pause the simulation playback.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = adapter.getSnapshot().simulation.running;
        adapter.pause();
        return {
          undo: {
            description: prev ? 'Resume simulation' : 'Keep simulation paused',
            expectedPostValue: false,
            readCurrent: (ad) => ad.getSnapshot().simulation.running,
            undo: (ad) => (prev ? ad.play() : ad.pause()),
            redo: (ad) => ad.pause(),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().simulation.running === false
          ? { ok: true }
          : { ok: false, reason: 'Simulation failed to pause.' };
      },
      summarize: () => 'Simulation paused.',
    },
    {
      name: 'step_simulation',
      category: 'simulation',
      description: 'Advance the simulation by a specified number of discrete frames (default 1).',
      inputSchema: {
        type: 'object',
        properties: {
          steps: { type: 'integer', minimum: 1, maximum: 20, default: 1 },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        const beforeTime = adapter.getSnapshot().simulation.simTime;
        const count = args.steps || 1;
        for (let i = 0; i < count; i++) adapter.step();
        return { beforeTime, afterTime: adapter.getSnapshot().simulation.simTime, steps: count };
      },
      verify(_args, adapter, res) {
        return adapter.getSnapshot().simulation.simTime >= res.beforeTime
          ? { ok: true }
          : { ok: false, reason: 'Simulation time did not advance.' };
      },
      summarize(args) {
        return `Stepped simulation forward by ${args.steps || 1} frame${(args.steps || 1) === 1 ? '' : 's'}.`;
      },
    },
    {
      name: 'set_simulation_speed',
      category: 'simulation',
      description: 'Set simulation playback speed multiplier.',
      inputSchema: {
        type: 'object',
        properties: {
          speed: { type: 'number', minimum: 0.05, maximum: 100 },
        },
        required: ['speed'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().simulation.speed;
        adapter.setSpeed(args.speed);
        return {
          undo: {
            description: `Restore speed to ${prev}×`,
            expectedPostValue: args.speed,
            readCurrent: (ad) => ad.getSnapshot().simulation.speed,
            undo: (ad) => ad.setSpeed(prev),
            redo: (ad) => ad.setSpeed(args.speed),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.speed;
        return approxEq(actual, args.speed)
          ? { ok: true }
          : { ok: false, reason: `Expected speed ${args.speed}, got ${actual}.` };
      },
      summarize(args) {
        return `Speed set to ${args.speed}×.`;
      },
    },
    {
      name: 'set_integrator',
      category: 'simulation',
      description: 'Switch the numerical integrator (rk4, verlet, yoshida4, or euler).',
      inputSchema: {
        type: 'object',
        properties: {
          integrator: { type: 'string', enum: INTEGRATOR_IDS },
        },
        required: ['integrator'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().simulation.integrator;
        adapter.setIntegrator(args.integrator);
        return {
          undo: {
            description: `Restore integrator to ${prev.toUpperCase()}`,
            expectedPostValue: args.integrator,
            readCurrent: (ad) => ad.getSnapshot().simulation.integrator,
            undo: (ad) => ad.setIntegrator(prev),
            redo: (ad) => ad.setIntegrator(args.integrator),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.integrator;
        return actual === args.integrator
          ? { ok: true }
          : { ok: false, reason: `Expected integrator ${args.integrator}, got ${actual}.` };
      },
      summarize(args) {
        return `Integrator switched to ${INTEGRATOR_INFO[args.integrator]?.name || args.integrator}.`;
      },
    },
    {
      name: 'set_camera_mode',
      category: 'visualization',
      description: 'Switch the 3D camera tracking mode.',
      inputSchema: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: CAMERA_MODE_KEYS },
        },
        required: ['mode'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().visualization.cameraMode;
        adapter.setCamMode(args.mode);
        return {
          undo: {
            description: `Restore camera to ${prev}`,
            expectedPostValue: args.mode,
            readCurrent: (ad) => ad.getSnapshot().visualization.cameraMode,
            undo: (ad) => ad.setCamMode(prev),
            redo: (ad) => ad.setCamMode(args.mode),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().visualization.cameraMode;
        return actual === args.mode
          ? { ok: true }
          : { ok: false, reason: `Expected camera mode ${args.mode}, got ${actual}.` };
      },
      summarize(args) {
        return `Camera set to ${args.mode}.`;
      },
    },
    {
      name: 'reset_camera',
      category: 'visualization',
      description: 'Reset camera framing to default Auto Orbit.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.resetCamera();
        return { ok: true };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().visualization.cameraMode === 'auto'
          ? { ok: true }
          : { ok: false, reason: 'Camera did not reset to auto.' };
      },
      summarize: () => 'Camera reset to Auto Orbit.',
    },
    {
      name: 'select_body',
      category: 'simulation',
      description: 'Select Body 1, 2, or 3 (index 0, 1, or 2) in the telemetry inspector.',
      inputSchema: {
        type: 'object',
        properties: {
          bodyIndex: { type: 'integer', minimum: 0, maximum: 2 },
        },
        required: ['bodyIndex'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().simulation.selectedBody;
        adapter.selectBody(args.bodyIndex);
        return {
          undo: {
            description: `Select Body ${prev + 1}`,
            expectedPostValue: args.bodyIndex,
            readCurrent: (ad) => ad.getSnapshot().simulation.selectedBody,
            undo: (ad) => ad.selectBody(prev),
            redo: (ad) => ad.selectBody(args.bodyIndex),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.selectedBody;
        return actual === args.bodyIndex
          ? { ok: true }
          : { ok: false, reason: `Expected selected body ${args.bodyIndex}, got ${actual}.` };
      },
      summarize(args) {
        return `Selected Body ${args.bodyIndex + 1}.`;
      },
    },
    makeBooleanToggleTool({
      name: 'toggle_trails',
      category: 'visualization',
      description: 'Show or hide 3D trajectory trails.',
      flagKey: 'trailsOn',
      label: 'Trajectory trails',
    }),
    makeBooleanToggleTool({
      name: 'toggle_vectors',
      category: 'visualization',
      description: 'Show or hide velocity/acceleration vectors.',
      flagKey: 'showVectors',
      label: 'Vectors',
    }),
    makeBooleanToggleTool({
      name: 'toggle_axes',
      category: 'visualization',
      description: 'Show or hide coordinate axes.',
      flagKey: 'showAxes',
      label: 'Axes',
    }),
    makeBooleanToggleTool({
      name: 'toggle_labels',
      category: 'visualization',
      description: 'Show or hide 3D body labels.',
      flagKey: 'showLabels',
      label: 'Body labels',
    }),
    makeBooleanToggleTool({
      name: 'toggle_com_marker',
      category: 'visualization',
      description: 'Show or hide center-of-mass marker.',
      flagKey: 'showCOM',
      label: 'Center-of-mass marker',
    }),
    makeBooleanToggleTool({
      name: 'toggle_grid',
      category: 'visualization',
      description: 'Show or hide reference plane grid.',
      flagKey: 'showGrid',
      label: 'Grid',
    }),
    makeBooleanToggleTool({
      name: 'toggle_potential_relief',
      category: 'visualization',
      description: 'Show or hide the Newtonian scalar potential relief surface Φ(r) (SpaceGrid; not literal spacetime curvature).',
      flagKey: 'showSpacetime',
      label: 'Newtonian potential relief (SpaceGrid)',
    }),
    makeBooleanToggleTool({
      name: 'toggle_lagrange_points',
      category: 'visualization',
      description: 'Show or hide Lagrange points L1-L5.',
      flagKey: 'showLagrange',
      label: 'Lagrange points',
    }),
    makeBooleanToggleTool({
      name: 'toggle_ftle_trails',
      category: 'visualization',
      description: 'Show or hide finite-time divergence (FTLE) trail coloring when Chaos Lab is enabled.',
      flagKey: 'ftleTrailsOn',
      label: 'FTLE trails',
    }),
    {
      name: 'toggle_audio_mute',
      category: 'visualization',
      description: 'Mute or unmute procedural gravitational sonification audio.',
      inputSchema: {
        type: 'object',
        properties: { muted: { type: 'boolean' } },
        required: ['muted'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = Boolean(adapter.getSnapshot().visualization.audioMuted);
        adapter.setAudioMuted(args.muted);
        return {
          undo: {
            description: prev ? 'Mute audio' : 'Unmute audio',
            expectedPostValue: args.muted,
            readCurrent: (ad) => Boolean(ad.getSnapshot().visualization.audioMuted),
            undo: (ad) => ad.setAudioMuted(prev),
            redo: (ad) => ad.setAudioMuted(args.muted),
          },
        };
      },
      verify(args, adapter) {
        return Boolean(adapter.getSnapshot().visualization.audioMuted) === args.muted
          ? { ok: true }
          : { ok: false, reason: 'Audio mute state did not update.' };
      },
      summarize(args) {
        return `Sonification audio ${args.muted ? 'muted' : 'unmuted'}.`;
      },
    },
    {
      name: 'set_field_mode',
      category: 'visualization',
      description: 'Select gravitational field sampling visualization mode.',
      inputSchema: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: FIELD_MODE_KEYS },
        },
        required: ['mode'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().visualization.fieldMode;
        adapter.setFieldMode(args.mode);
        return {
          undo: {
            description: `Restore field mode to ${prev}`,
            expectedPostValue: args.mode,
            readCurrent: (ad) => ad.getSnapshot().visualization.fieldMode,
            undo: (ad) => ad.setFieldMode(prev),
            redo: (ad) => ad.setFieldMode(args.mode),
          },
        };
      },
      verify(args, adapter) {
        return adapter.getSnapshot().visualization.fieldMode === args.mode
          ? { ok: true }
          : { ok: false, reason: 'Field mode did not update.' };
      },
      summarize(args) {
        return `Field visualization set to ${args.mode}.`;
      },
    },
    {
      name: 'clear_trails',
      category: 'visualization',
      description: 'Clear recorded 3D trajectory trail buffers.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.clearTrails();
        return { ok: true };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'Trajectory trails cleared.',
    },
    {
      name: 'set_panel_visibility',
      category: 'layout',
      description: 'Show, hide, or toggle the left control panel or right telemetry panel.',
      inputSchema: {
        type: 'object',
        properties: {
          panel: { type: 'string', enum: ['left', 'right'] },
          visible: { type: 'boolean' },
        },
        required: ['panel', 'visible'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const key = args.panel === 'left' ? 'leftPanelOpen' : 'rightPanelOpen';
        const prev = Boolean(adapter.getSnapshot().layout[key]);
        adapter.setPanelOpen(args.panel, args.visible);
        return {
          undo: {
            description: `${args.panel} panel -> ${prev ? 'open' : 'closed'}`,
            expectedPostValue: args.visible,
            readCurrent: (ad) => Boolean(ad.getSnapshot().layout[key]),
            undo: (ad) => ad.setPanelOpen(args.panel, prev),
            redo: (ad) => ad.setPanelOpen(args.panel, args.visible),
          },
        };
      },
      verify(args, adapter) {
        const key = args.panel === 'left' ? 'leftPanelOpen' : 'rightPanelOpen';
        const actual = Boolean(adapter.getSnapshot().layout[key]);
        return actual === args.visible
          ? { ok: true }
          : { ok: false, reason: `Expected ${args.panel} panel open=${args.visible}, got ${actual}.` };
      },
      summarize(args) {
        return `${args.panel === 'left' ? 'Left controls' : 'Right telemetry panel'} ${args.visible ? 'shown' : 'hidden'}.`;
      },
    },
    {
      name: 'open_analysis_drawer',
      category: 'analysis',
      description: 'Open the bottom Analysis Drawer.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().layout.analysisOpen);
        adapter.setAnalysisOpen(true);
        return {
          undo: {
            description: prev ? 'Keep analysis drawer open' : 'Close analysis drawer',
            expectedPostValue: true,
            readCurrent: (ad) => Boolean(ad.getSnapshot().layout.analysisOpen),
            undo: (ad) => ad.setAnalysisOpen(prev),
            redo: (ad) => ad.setAnalysisOpen(true),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().layout.analysisOpen === true
          ? { ok: true }
          : { ok: false, reason: 'Analysis drawer failed to open.' };
      },
      summarize: () => 'Analysis drawer opened.',
    },
    {
      name: 'close_analysis_drawer',
      category: 'analysis',
      description: 'Close the bottom Analysis Drawer.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().layout.analysisOpen);
        adapter.setAnalysisOpen(false);
        return {
          undo: {
            description: prev ? 'Reopen analysis drawer' : 'Keep analysis drawer closed',
            expectedPostValue: false,
            readCurrent: (ad) => Boolean(ad.getSnapshot().layout.analysisOpen),
            undo: (ad) => ad.setAnalysisOpen(prev),
            redo: (ad) => ad.setAnalysisOpen(false),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().layout.analysisOpen === false
          ? { ok: true }
          : { ok: false, reason: 'Analysis drawer failed to close.' };
      },
      summarize: () => 'Analysis drawer closed.',
    },
    {
      name: 'set_analysis_tab',
      category: 'analysis',
      description: 'Switch the active tab inside the Analysis Drawer (also opens the drawer).',
      inputSchema: {
        type: 'object',
        properties: {
          tab: { type: 'string', enum: ANALYSIS_TAB_KEYS },
        },
        required: ['tab'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().layout.analysisTab;
        adapter.setAnalysisOpen(true);
        adapter.setAnalysisTab(args.tab);
        return {
          undo: {
            description: `Restore analysis tab to ${prev}`,
            expectedPostValue: args.tab,
            readCurrent: (ad) => ad.getSnapshot().layout.analysisTab,
            undo: (ad) => ad.setAnalysisTab(prev),
            redo: (ad) => ad.setAnalysisTab(args.tab),
          },
        };
      },
      verify(args, adapter) {
        const l = adapter.getSnapshot().layout;
        return l.analysisOpen === true && l.analysisTab === args.tab
          ? { ok: true }
          : { ok: false, reason: `Expected analysis tab ${args.tab}, got ${l.analysisTab} (open=${l.analysisOpen}).` };
      },
      summarize(args) {
        return `Showing ${args.tab} analysis.`;
      },
    },
    {
      name: 'open_workspace',
      category: 'workspace',
      description: 'Open the Scientific Workspace (TBD-OS).',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().layout.workspaceOpen);
        adapter.setWorkspaceOpen(true);
        return {
          undo: {
            description: prev ? 'Keep workspace open' : 'Close workspace',
            expectedPostValue: true,
            readCurrent: (ad) => Boolean(ad.getSnapshot().layout.workspaceOpen),
            undo: (ad) => ad.setWorkspaceOpen(prev),
            redo: (ad) => ad.setWorkspaceOpen(true),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().layout.workspaceOpen === true
          ? { ok: true }
          : { ok: false, reason: 'Workspace did not open.' };
      },
      summarize: () => 'Scientific Workspace opened.',
    },
    {
      name: 'close_workspace',
      category: 'workspace',
      description: 'Close the Scientific Workspace (TBD-OS).',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().layout.workspaceOpen);
        adapter.setWorkspaceOpen(false);
        return {
          undo: {
            description: prev ? 'Reopen workspace' : 'Keep workspace closed',
            expectedPostValue: false,
            readCurrent: (ad) => Boolean(ad.getSnapshot().layout.workspaceOpen),
            undo: (ad) => ad.setWorkspaceOpen(prev),
            redo: (ad) => ad.setWorkspaceOpen(false),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().layout.workspaceOpen === false
          ? { ok: true }
          : { ok: false, reason: 'Workspace did not close.' };
      },
      summarize: () => 'Scientific Workspace closed.',
    },
    {
      name: 'workspace_open_panel',
      category: 'workspace',
      description: 'Open or focus a predefined window inside TBD-OS Workspace.',
      inputSchema: {
        type: 'object',
        properties: {
          panelType: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['panelType'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.setWorkspaceOpen(true);
        adapter.dispatchWorkspace({ type: 'OPEN_PANEL', panelType: args.panelType });
        return { panelType: args.panelType };
      },
      verify(args, adapter) {
        const layout = adapter.getWorkspaceLayout();
        const found = layout?.windows?.some((w) => w.type === args.panelType && !w.minimized);
        return found
          ? { ok: true }
          : { ok: false, reason: `Workspace panel ${args.panelType} did not open.` };
      },
      summarize(args) {
        return `Opened ${PANEL_CATALOG[args.panelType]?.title || args.panelType} in workspace.`;
      },
    },
    {
      name: 'workspace_close_window',
      category: 'workspace',
      description: 'Close a window inside TBD-OS Workspace.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.dispatchWorkspace({ type: 'CLOSE_WINDOW', id: args.windowId });
        return { windowId: args.windowId };
      },
      verify(args, adapter) {
        const exists = adapter.getWorkspaceLayout()?.windows?.some((w) => w.id === args.windowId);
        return !exists
          ? { ok: true }
          : { ok: false, reason: `Window ${args.windowId} is still open.` };
      },
      summarize(args) {
        return `Closed ${PANEL_CATALOG[args.windowId]?.title || args.windowId}.`;
      },
    },
    {
      name: 'workspace_minimize_window',
      category: 'workspace',
      description: 'Minimize a window inside TBD-OS Workspace.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.dispatchWorkspace({ type: 'MINIMIZE_WINDOW', id: args.windowId });
        return { windowId: args.windowId };
      },
      verify(args, adapter) {
        const win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        return Boolean(win && win.minimized)
          ? { ok: true }
          : { ok: false, reason: `Window ${args.windowId} is not open or did not minimize.` };
      },
      summarize(args) {
        return `Minimized ${PANEL_CATALOG[args.windowId]?.title || args.windowId}.`;
      },
    },
    {
      name: 'workspace_maximize_window',
      category: 'workspace',
      description: 'Maximize a window inside TBD-OS Workspace (opens it first if not present).',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.setWorkspaceOpen(true);
        const layout = adapter.getWorkspaceLayout();
        let win = layout?.windows?.find((w) => w.id === args.windowId);
        if (!win) {
          adapter.dispatchWorkspace({ type: 'OPEN_PANEL', panelType: args.windowId });
          win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        }
        if (win && !win.maximized) {
          adapter.dispatchWorkspace({ type: 'TOGGLE_MAXIMIZE_WINDOW', id: args.windowId });
        } else if (win && win.minimized) {
          adapter.dispatchWorkspace({ type: 'RESTORE_WINDOW', id: args.windowId });
        }
        return { windowId: args.windowId };
      },
      verify(args, adapter) {
        const win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        return win?.maximized === true
          ? { ok: true }
          : { ok: false, reason: `Window ${args.windowId} is not maximized.` };
      },
      summarize(args) {
        return `Maximized ${PANEL_CATALOG[args.windowId]?.title || args.windowId}.`;
      },
    },
    {
      name: 'workspace_restore_window',
      category: 'workspace',
      description: 'Restore a minimized or maximized window inside TBD-OS Workspace.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        const win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        if (win?.minimized) adapter.dispatchWorkspace({ type: 'RESTORE_WINDOW', id: args.windowId });
        if (win?.maximized) adapter.dispatchWorkspace({ type: 'TOGGLE_MAXIMIZE_WINDOW', id: args.windowId });
        return { windowId: args.windowId };
      },
      verify(args, adapter) {
        const win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        return win && !win.minimized && !win.maximized
          ? { ok: true }
          : { ok: false, reason: `Window ${args.windowId} was not restored.` };
      },
      summarize(args) {
        return `Restored ${PANEL_CATALOG[args.windowId]?.title || args.windowId}.`;
      },
    },
    {
      name: 'workspace_focus_window',
      category: 'workspace',
      description: 'Focus and raise a window in TBD-OS Workspace.',
      inputSchema: {
        type: 'object',
        properties: {
          windowId: { type: 'string', enum: WORKSPACE_PANEL_KEYS },
        },
        required: ['windowId'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.setWorkspaceOpen(true);
        adapter.dispatchWorkspace({ type: 'OPEN_PANEL', panelType: args.windowId });
        return { windowId: args.windowId };
      },
      verify(args, adapter) {
        const win = adapter.getWorkspaceLayout()?.windows?.find((w) => w.id === args.windowId);
        return win && !win.minimized
          ? { ok: true }
          : { ok: false, reason: `Could not focus ${args.windowId}.` };
      },
      summarize(args) {
        return `Focused ${PANEL_CATALOG[args.windowId]?.title || args.windowId}.`;
      },
    },
    {
      name: 'workspace_apply_preset',
      category: 'workspace',
      description: 'Apply a TBD-OS Workspace layout preset.',
      inputSchema: {
        type: 'object',
        properties: {
          presetKey: { type: 'string', enum: WORKSPACE_PRESET_KEYS },
        },
        required: ['presetKey'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.setWorkspaceOpen(true);
        adapter.dispatchWorkspace({ type: 'APPLY_PRESET', presetKey: args.presetKey });
        return { presetKey: args.presetKey };
      },
      verify(args, adapter) {
        return adapter.getWorkspaceLayout()?.presetKey === args.presetKey
          ? { ok: true }
          : { ok: false, reason: `Workspace preset did not switch to ${args.presetKey}.` };
      },
      summarize(args) {
        return `Workspace layout set to ${WORKSPACE_PRESETS[args.presetKey]?.label || args.presetKey}.`;
      },
    },
    {
      name: 'workspace_tile_windows',
      category: 'workspace',
      description: 'Auto-tile open workspace windows in a grid.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.setWorkspaceOpen(true);
        adapter.dispatchWorkspace({ type: 'TILE_WINDOWS' });
        return { ok: true };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'Workspace windows tiled.',
    },
    {
      name: 'workspace_cascade_windows',
      category: 'workspace',
      description: 'Cascade open workspace windows.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.setWorkspaceOpen(true);
        adapter.dispatchWorkspace({ type: 'CASCADE_WINDOWS' });
        return { ok: true };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'Workspace windows cascaded.',
    },
    {
      name: 'highlight_ui_element',
      category: 'guidance',
      description: 'Highlight an allowlisted UI control with a non-intercepting visual outline.',
      inputSchema: {
        type: 'object',
        properties: {
          target: { type: 'string', minLength: 1, maxLength: 64 },
          label: { type: 'string', maxLength: 120 },
        },
        required: ['target'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        const entry = findUiElement(args.target);
        if (!entry) return { found: false, target: args.target };
        const snap = adapter.getSnapshot?.();
        if (entry.panel === 'left' && (!snap?.layout || !snap.layout.leftPanelOpen)) {
          adapter.setPanelOpen?.('left', true);
        } else if (entry.panel === 'right' && (!snap?.layout || !snap.layout.rightPanelOpen)) {
          adapter.setPanelOpen?.('right', true);
        } else if (entry.panel === 'bottom-drawer' && (!snap?.layout || !snap.layout.analysisOpen)) {
          adapter.setAnalysisOpen?.(true);
        }
        adapter.highlightElement(entry.agentId, args.label || entry.label);
        return { found: true, agentId: entry.agentId, label: entry.label };
      },
      verify(_args, _adapter, res) {
        return res.found
          ? { ok: true }
          : { ok: false, reason: `No mapped UI element matched "${res.target}".` };
      },
      summarize(_args, res) {
        return res.found
          ? `Highlighted ${res.label}.`
          : `Could not locate a mapped UI control for "${res.target}".`;
      },
    },
    {
      name: 'navigate_route',
      category: 'navigation',
      description: 'Navigate to an allowlisted in-app route.',
      inputSchema: {
        type: 'object',
        properties: {
          route: { type: 'string', enum: ALLOWLISTED_ROUTES },
        },
        required: ['route'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        adapter.navigate(args.route);
        return { route: args.route };
      },
      verify: () => ({ ok: true }),
      summarize(args) {
        return `Navigating to ${args.route}.`;
      },
    },

    // ======================== MEDIUM-RISK SCIENTIFIC CONFIG ========================
    {
      name: 'load_simulation_preset',
      category: 'simulation',
      description: 'Load one of the built-in orbital presets (replaces current simulation state).',
      inputSchema: {
        type: 'object',
        properties: {
          presetKey: { type: 'string', enum: PRESET_KEYS },
        },
        required: ['presetKey'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prevPreset = adapter.getSnapshot().simulation.presetKey;
        const prevStateBackup = adapter.captureSimBackup?.() || null;
        adapter.loadPreset(args.presetKey);
        return {
          prevPreset,
          undo: prevStateBackup
            ? {
                description: `Restore previous preset (${prevPreset})`,
                expectedPostValue: args.presetKey,
                readCurrent: (ad) => ad.getSnapshot().simulation.presetKey,
                undo: (ad) => ad.restoreSimBackup(prevStateBackup),
                redo: (ad) => ad.loadPreset(args.presetKey),
              }
            : null,
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.presetKey;
        return actual === args.presetKey
          ? { ok: true }
          : { ok: false, reason: `Expected preset ${args.presetKey}, got ${actual}.` };
      },
      summarize(args) {
        return `Loaded preset ${args.presetKey}.`;
      },
    },
    {
      name: 'set_body_mass',
      category: 'simulation',
      description: 'Update the mass of Body 1, 2, or 3.',
      inputSchema: {
        type: 'object',
        properties: {
          bodyIndex: { type: 'integer', minimum: 0, maximum: 2 },
          mass: { type: 'number', minimum: 0.001, maximum: 100 },
        },
        required: ['bodyIndex', 'mass'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().simulation.masses[args.bodyIndex];
        adapter.setMass(args.bodyIndex, args.mass);
        return {
          prev,
          undo: {
            description: `Restore Body ${args.bodyIndex + 1} mass to ${prev}`,
            expectedPostValue: args.mass,
            readCurrent: (ad) => ad.getSnapshot().simulation.masses[args.bodyIndex],
            undo: (ad) => ad.setMass(args.bodyIndex, prev),
            redo: (ad) => ad.setMass(args.bodyIndex, args.mass),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.masses[args.bodyIndex];
        return approxEq(actual, args.mass, 1e-5)
          ? { ok: true }
          : { ok: false, reason: `Expected Body ${args.bodyIndex + 1} mass ${args.mass}, got ${actual}.` };
      },
      summarize(args) {
        return `Body ${args.bodyIndex + 1} mass set to ${args.mass}.`;
      },
    },
    {
      name: 'set_timestep',
      category: 'simulation',
      description: 'Set the fixed integration timestep dt.',
      inputSchema: {
        type: 'object',
        properties: {
          dt: { type: 'number', minimum: 0.00001, maximum: 0.1 },
        },
        required: ['dt'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = adapter.getSnapshot().simulation.dt;
        adapter.setAdaptiveField('dt', args.dt);
        return {
          undo: {
            description: `Restore dt to ${prev}`,
            expectedPostValue: args.dt,
            readCurrent: (ad) => ad.getSnapshot().simulation.dt,
            undo: (ad) => ad.setAdaptiveField('dt', prev),
            redo: (ad) => ad.setAdaptiveField('dt', args.dt),
          },
        };
      },
      verify(args, adapter) {
        const actual = adapter.getSnapshot().simulation.dt;
        return approxEq(actual, args.dt, 1e-6)
          ? { ok: true }
          : { ok: false, reason: `Expected dt=${args.dt}, got ${actual}.` };
      },
      summarize(args) {
        return `Timestep set to ${args.dt}.`;
      },
    },
    {
      name: 'set_adaptive_integration',
      category: 'simulation',
      description: 'Configure adaptive timestepping (on/off, method dopri45 or stepDoubling, bounds, tolerance).',
      inputSchema: {
        type: 'object',
        properties: {
          enabled: { type: 'boolean' },
          method: { type: 'string', enum: ['dopri45', 'stepDoubling'] },
          dtMin: { type: 'number', minimum: 1e-7, maximum: 0.05 },
          dtMax: { type: 'number', minimum: 1e-5, maximum: 0.2 },
          tolerance: { type: 'number', minimum: 1e-12, maximum: 1e-1 },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        const cur = adapter.getSnapshot().simulation;
        const nextMin = args.dtMin != null ? args.dtMin : cur.dtMin;
        const nextMax = args.dtMax != null ? args.dtMax : cur.dtMax;
        if (nextMin != null && nextMax != null && nextMin > nextMax) {
          throw new Error(`Invalid adaptive bounds: dtMin (${nextMin}) must be <= dtMax (${nextMax}).`);
        }
        if (typeof args.enabled === 'boolean') adapter.setAdaptiveField('adaptiveOn', args.enabled);
        if (args.method) adapter.setAdaptiveField('adaptiveMethod', args.method);
        if (args.dtMin != null) adapter.setAdaptiveField('dtMin', args.dtMin);
        if (args.dtMax != null) adapter.setAdaptiveField('dtMax', args.dtMax);
        if (args.tolerance != null) adapter.setAdaptiveField('tolerance', args.tolerance);
        return { ...args };
      },
      verify(args, adapter) {
        const s = adapter.getSnapshot().simulation;
        if (typeof args.enabled === 'boolean' && s.adaptiveOn !== args.enabled) {
          return { ok: false, reason: 'Adaptive flag did not update.' };
        }
        if (args.method && s.adaptiveMethod !== args.method) {
          return { ok: false, reason: 'Adaptive method did not update.' };
        }
        if (args.dtMin != null && !approxEq(s.dtMin, args.dtMin, 1e-6)) {
          return { ok: false, reason: `Expected dtMin ${args.dtMin}, got ${s.dtMin}.` };
        }
        if (args.dtMax != null && !approxEq(s.dtMax, args.dtMax, 1e-6)) {
          return { ok: false, reason: `Expected dtMax ${args.dtMax}, got ${s.dtMax}.` };
        }
        if (args.tolerance != null && !approxEq(s.tolerance, args.tolerance, 1e-6)) {
          return { ok: false, reason: `Expected tolerance ${args.tolerance}, got ${s.tolerance}.` };
        }
        return { ok: true };
      },
      summarize(args) {
        const parts = [];
        if (typeof args.enabled === 'boolean') parts.push(`adaptive ${args.enabled ? 'enabled' : 'disabled'}`);
        if (args.method) parts.push(`method ${args.method}`);
        if (args.tolerance != null) parts.push(`tolerance ${args.tolerance}`);
        return parts.length ? `Updated: ${parts.join(', ')}.` : 'Adaptive settings unchanged.';
      },
    },
    {
      name: 'set_worker_offload',
      category: 'simulation',
      description: 'Enable or disable Web Worker physics offload.',
      inputSchema: {
        type: 'object',
        properties: { enabled: { type: 'boolean' } },
        required: ['enabled'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        const prev = Boolean(adapter.getSnapshot().simulation.workerOn);
        adapter.setAdaptiveField('workerOn', args.enabled);
        return {
          undo: {
            description: `Worker offload -> ${prev ? 'ON' : 'OFF'}`,
            expectedPostValue: args.enabled,
            readCurrent: (ad) => Boolean(ad.getSnapshot().simulation.workerOn),
            undo: (ad) => ad.setAdaptiveField('workerOn', prev),
            redo: (ad) => ad.setAdaptiveField('workerOn', args.enabled),
          },
        };
      },
      verify(args, adapter) {
        return Boolean(adapter.getSnapshot().simulation.workerOn) === args.enabled
          ? { ok: true }
          : { ok: false, reason: 'Worker offload flag did not update.' };
      },
      summarize(args) {
        return `Physics worker offload ${args.enabled ? 'enabled' : 'disabled'}.`;
      },
    },
    {
      name: 'set_chaos_config',
      category: 'analysis',
      description: 'Configure Chaos Lab perturbation epsilon, target body, or type.',
      inputSchema: {
        type: 'object',
        properties: {
          epsilon: { type: 'number', minimum: 1e-12, maximum: 1 },
          perturbTarget: { type: 'string', enum: ['all', '0', '1', '2'] },
          perturbType: { type: 'string', enum: ['position', 'velocity', 'both'] },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(args, adapter) {
        if (args.epsilon != null) adapter.setChaosField('epsilon', args.epsilon);
        if (args.perturbTarget != null) adapter.setChaosField('perturbTarget', args.perturbTarget);
        if (args.perturbType != null) adapter.setChaosField('perturbType', args.perturbType);
        return { ...args };
      },
      verify(args, adapter) {
        const s = adapter.getSnapshot().simulation;
        if (args.epsilon != null && !approxEq(s.epsilon, args.epsilon, 1e-6)) {
          return { ok: false, reason: `Expected epsilon ${args.epsilon}, got ${s.epsilon}.` };
        }
        if (args.perturbTarget && s.perturbTarget !== args.perturbTarget) {
          return { ok: false, reason: `Expected perturbTarget ${args.perturbTarget}, got ${s.perturbTarget}.` };
        }
        if (args.perturbType && s.perturbType !== args.perturbType) {
          return { ok: false, reason: `Expected perturbType ${args.perturbType}, got ${s.perturbType}.` };
        }
        return { ok: true };
      },
      summarize(args) {
        const parts = [];
        if (args.epsilon != null) parts.push(`epsilon=${args.epsilon.toExponential(1)}`);
        if (args.perturbTarget) parts.push(`target=${args.perturbTarget}`);
        if (args.perturbType) parts.push(`type=${args.perturbType}`);
        return `Chaos perturbation updated: ${parts.join(', ')}.`;
      },
    },
    {
      name: 'enable_chaos_lab',
      category: 'analysis',
      description: 'Initialize twin-system Chaos Lab divergence comparison.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        adapter.enableChaos();
        return {
          undo: {
            description: 'Disable Chaos Lab',
            expectedPostValue: true,
            readCurrent: (ad) => Boolean(ad.getSnapshot().simulation.chaosOn),
            undo: (ad) => ad.disableChaos(),
            redo: (ad) => ad.enableChaos(),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().simulation.chaosOn === true
          ? { ok: true }
          : { ok: false, reason: 'Chaos Lab failed to activate.' };
      },
      summarize: () => 'Chaos Lab twin-system comparison enabled.',
    },
    {
      name: 'disable_chaos_lab',
      category: 'analysis',
      description: 'Disable Chaos Lab twin-system divergence comparison.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.LOW,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().simulation.chaosOn);
        adapter.disableChaos();
        return {
          undo: {
            description: prev ? 'Re-enable Chaos Lab' : 'Keep Chaos Lab disabled',
            expectedPostValue: false,
            readCurrent: (ad) => Boolean(ad.getSnapshot().simulation.chaosOn),
            undo: (ad) => (prev ? ad.enableChaos() : ad.disableChaos()),
            redo: (ad) => ad.disableChaos(),
          },
        };
      },
      verify(_args, adapter) {
        return adapter.getSnapshot().simulation.chaosOn === false
          ? { ok: true }
          : { ok: false, reason: 'Chaos Lab did not disable.' };
      },
      summarize: () => 'Chaos Lab disabled.',
    },
    {
      name: 'set_body_state',
      category: 'simulation',
      description: 'Update live position and/or velocity vector [x, y, z] of Body 1, 2, or 3 through App state controls.',
      inputSchema: {
        type: 'object',
        properties: {
          bodyIndex: { type: 'integer', minimum: 0, maximum: 2 },
          pos: {
            type: 'array',
            items: { type: 'number', minimum: -1000, maximum: 1000 },
            minItems: 3,
            maxItems: 3,
          },
          vel: {
            type: 'array',
            items: { type: 'number', minimum: -1000, maximum: 1000 },
            minItems: 3,
            maxItems: 3,
          },
        },
        required: ['bodyIndex'],
        additionalProperties: false,
      },
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(args, adapter) {
        if (!args.pos && !args.vel) {
          throw new Error('Provide pos and/or vel [x, y, z] to update body state.');
        }
        const prev = adapter.getBodyState(args.bodyIndex);
        const patch = {
          ...(args.pos ? { pos: [...args.pos] } : {}),
          ...(args.vel ? { vel: [...args.vel] } : {}),
        };
        adapter.setBodyState(args.bodyIndex, patch);
        const prevPatch = { pos: [...prev.pos], vel: [...prev.vel] };
        const postValue = {
          ...(args.pos ? { pos: [...args.pos] } : {}),
          ...(args.vel ? { vel: [...args.vel] } : {}),
        };
        return {
          undo: {
            description: `Restore Body ${args.bodyIndex + 1} state`,
            expectedPostValue: postValue,
            readCurrent: (ad) => {
              const cur = ad.getBodyState(args.bodyIndex);
              return {
                ...(args.pos ? { pos: [...cur.pos] } : {}),
                ...(args.vel ? { vel: [...cur.vel] } : {}),
              };
            },
            undo: (ad) => ad.setBodyState(args.bodyIndex, prevPatch),
            redo: (ad) => ad.setBodyState(args.bodyIndex, patch),
          },
        };
      },
      verify(args, adapter) {
        const cur = adapter.getBodyState(args.bodyIndex);
        if (args.pos) {
          for (let k = 0; k < 3; k++) {
            if (!approxEq(cur.pos[k], args.pos[k], 1e-5)) {
              return { ok: false, reason: `Body ${args.bodyIndex + 1} pos[${k}] did not update.` };
            }
          }
        }
        if (args.vel) {
          for (let k = 0; k < 3; k++) {
            if (!approxEq(cur.vel[k], args.vel[k], 1e-5)) {
              return { ok: false, reason: `Body ${args.bodyIndex + 1} vel[${k}] did not update.` };
            }
          }
        }
        return { ok: true };
      },
      summarize(args) {
        const parts = [];
        if (args.pos) parts.push(`pos=[${args.pos.join(', ')}]`);
        if (args.vel) parts.push(`vel=[${args.vel.join(', ')}]`);
        return `Body ${args.bodyIndex + 1} state updated (${parts.join(', ')}).`;
      },
    },
    {
      name: 'flip_velocities',
      category: 'analysis',
      description: 'Flip all body velocities (v -> -v) for time-reversal testing.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: true,
      execute(_args, adapter) {
        const prev = Boolean(adapter.getSnapshot().simulation.timeReversed);
        adapter.flipVelocities();
        return {
          expectedReversed: !prev,
          undo: {
            description: 'Flip velocities back',
            expectedPostValue: !prev,
            readCurrent: (ad) => Boolean(ad.getSnapshot().simulation.timeReversed),
            undo: (ad) => ad.flipVelocities(),
            redo: (ad) => ad.flipVelocities(),
          },
        };
      },
      verify(_args, adapter, res) {
        const actual = Boolean(adapter.getSnapshot().simulation.timeReversed);
        return actual === res.expectedReversed
          ? { ok: true }
          : { ok: false, reason: `Expected timeReversed=${res.expectedReversed}, got ${actual}.` };
      },
      summarize: () => 'All body velocities flipped for time-reversal test.',
    },
    {
      name: 'export_simulation_csv',
      category: 'export',
      description: 'Download recorded telemetry history as CSV.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.exportCSV();
        return { format: 'csv' };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'CSV telemetry export triggered.',
    },
    {
      name: 'export_experiment_json',
      category: 'export',
      description: 'Download versioned experiment manifest and history as JSON.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.MEDIUM,
      requiresConfirmationByDefault: false,
      undoable: false,
      execute(_args, adapter) {
        adapter.exportJSON();
        return { format: 'json' };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'Experiment JSON export triggered.',
    },

    // ======================== HIGH-RISK (ALWAYS CONFIRM) ========================
    {
      name: 'reset_simulation',
      category: 'simulation',
      description: 'Reset simulation back to initial conditions, clearing trails and history.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.HIGH,
      requiresConfirmationByDefault: true,
      undoable: false,
      execute(_args, adapter) {
        adapter.reset();
        return { ok: true };
      },
      verify(_args, adapter) {
        const s = adapter.getSnapshot().simulation;
        return s.running === false && s.simTime === 0
          ? { ok: true }
          : { ok: false, reason: `Expected reset state (running=false, t=0), got running=${s.running}, t=${s.simTime}.` };
      },
      summarize: () => 'Simulation reset to initial conditions.',
    },
    {
      name: 'reset_workspace_layout',
      category: 'workspace',
      description: 'Reset all workspace windows to the default Mission Overview layout.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.HIGH,
      requiresConfirmationByDefault: true,
      undoable: false,
      execute(_args, adapter) {
        adapter.dispatchWorkspace({ type: 'RESET_LAYOUT' });
        return { ok: true };
      },
      verify(_args, adapter) {
        return adapter.getWorkspaceLayout()?.presetKey === 'missionOverview'
          ? { ok: true }
          : { ok: false, reason: 'Workspace layout did not reset.' };
      },
      summarize: () => 'Workspace layout reset to Mission Overview.',
    },
    {
      name: 'copy_share_url',
      category: 'export',
      description: 'Encode the current simulation state into the URL hash and copy it to the clipboard.',
      inputSchema: EMPTY_SCHEMA,
      risk: RISK_LEVELS.HIGH,
      requiresConfirmationByDefault: true,
      undoable: false,
      execute(_args, adapter) {
        adapter.copyShareUrl();
        return { ok: true };
      },
      verify: () => ({ ok: true }),
      summarize: () => 'Share URL created and copied to clipboard.',
    },

    // ======================== SCIENTIFIC RESEARCH WORKFLOWS ========================
    {
      name: 'get_neural_baseline_summary',
      category: 'research',
      description: 'Read the verified Phase 2 Neural Lab baseline benchmark summary (reference solvers vs ml-prediction baselines).',
      inputSchema: {
        type: 'object',
        properties: {
          split: { type: 'string', enum: ['train', 'val', 'test', 'ood'], default: 'test' },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      async execute(args, adapter) {
        const split = args.split || 'test';
        const base =
          typeof adapter?.getNeuralBaselineSummary === 'function'
            ? adapter.getNeuralBaselineSummary()
            : (await import('../../neural-lab/data/phase2BaselineSummary.js')).PHASE2_BASELINE_SUMMARY;
        return {
          reportId: base.reportId,
          datasetId: base.datasetId,
          canonicalChecksum: base.canonicalChecksum,
          split,
          excludedFailureCount: base.excludedFailureCount,
          scientificClaims: base.scientificClaims,
          models: base.models.map((m) => ({
            id: m.id,
            name: m.name,
            methodLabel: m.methodLabel,
            isReferenceSolver: Boolean(m.isReferenceSolver),
            parameterCount: m.parameterCount ?? 0,
            metrics: m.metrics[split],
          })),
        };
      },
      verify(_args, _adapter, res) {
        return Boolean(
          res &&
            res.reportId &&
            res.scientificClaims?.mlReplacesReferenceSolver === false &&
            Array.isArray(res.models) &&
            res.models.length > 0
        )
          ? { ok: true }
          : { ok: false, reason: 'Neural baseline summary is invalid or missing scientific claim guard.' };
      },
      summarize(_args, res) {
        const ref = res.models.find((m) => m.isReferenceSolver);
        const ml = res.models
          .filter((m) => m.methodLabel === 'ml-prediction')
          .map((m) => `${m.id} posRMSE=${Number(m.metrics?.positionRmse).toExponential(2)}`)
          .join(', ');
        return `Neural baseline (${res.reportId}, split=${res.split}): reference ${ref?.id} posRMSE=${Number(ref?.metrics?.positionRmse).toExponential(2)}; ML baselines: ${ml}. ML does not replace the reference solver.`;
      },
    },
    {
      name: 'recommend_adaptive_timestep',
      category: 'research',
      description: 'Estimate dynamical difficulty and recommend a bounded adaptive timestep dt within [dtMin, dtMax] with authoritative solver fallback.',
      inputSchema: {
        type: 'object',
        properties: {
          dtMin: { type: 'number', minimum: 1e-7, maximum: 0.05 },
          dtMax: { type: 'number', minimum: 1e-6, maximum: 0.1 },
          baseDt: { type: 'number', minimum: 1e-7, maximum: 0.1 },
          fallbackMethod: { type: 'string', enum: ['dopri45', 'stepDoubling'], default: 'dopri45' },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.READ_ONLY,
      requiresConfirmationByDefault: false,
      undoable: false,
      async execute(args, adapter) {
        const { recommendTimestep } = await import('../../adaptive-assist/index.js');
        const snap = adapter.getSnapshot();
        const sim = snap.simulation;
        const bodies = [0, 1, 2].map((i) => adapter.getBodyState(i));
        const state = {
          pos: bodies.map((b) => b.pos),
          vel: bodies.map((b) => b.vel),
        };
        const masses = bodies.map((b) => b.mass);
        return recommendTimestep({
          state,
          masses,
          G: sim.G ?? 1,
          softeningSq: sim.softeningSq ?? SOFTENING_SQ,
          unitKey: sim.unitSystem || 'normalized',
          baseDt: args.baseDt ?? sim.dt ?? 0.005,
          dtMin: args.dtMin ?? sim.dtMin ?? 1e-5,
          dtMax: args.dtMax ?? sim.dtMax ?? 0.05,
          fallbackMethod: args.fallbackMethod || sim.adaptiveMethod || 'dopri45',
        });
      },
      verify(_args, _adapter, res) {
        if (!res || !Number.isFinite(res.recommendedDt)) {
          return { ok: false, reason: 'Recommended timestep is missing or non-finite.' };
        }
        if (res.recommendedDt < res.dtMin || res.recommendedDt > res.dtMax) {
          return { ok: false, reason: `Recommended dt=${res.recommendedDt} escaped [${res.dtMin}, ${res.dtMax}].` };
        }
        if (!['dopri45', 'stepDoubling'].includes(res.authoritativeSolver)) {
          return { ok: false, reason: 'Missing authoritative fallback solver identifier.' };
        }
        return { ok: true };
      },
      summarize(_args, res) {
        const regime = res.difficulty?.regime || 'unknown';
        return `Recommended dt=${res.recommendedDt.toExponential(3)} (bounds [${res.dtMin}, ${res.dtMax}], regime=${regime}, fallback=${res.usedFallback}, authoritative=${res.authoritativeSolver}).`;
      },
    },
    {
      name: 'run_chaos_perturbation_check',
      category: 'research',
      description: 'Run a bounded deterministic Chaos Lab perturbation / finite-time divergence experiment (always confirms).',
      inputSchema: {
        type: 'object',
        properties: {
          presetKey: { type: 'string', enum: PRESET_KEYS, default: 'figureEight' },
          method: { type: 'string', enum: CHAOS_METHODS_ENUM, default: 'benettin_renormalized' },
          integrator: { type: 'string', enum: ['rk4', 'verlet', 'yoshida4', 'dopri45'], default: 'dopri45' },
          duration: { type: 'number', minimum: 0.05, maximum: 2.0, default: 0.5 },
          dt: { type: 'number', minimum: 0.002, maximum: 0.05, default: 0.02 },
          seed: { type: 'integer', minimum: 0, maximum: 2147483647, default: 1337 },
          perturbationMagnitude: { type: 'number', minimum: 1e-12, maximum: 1e-1, default: 1e-6 },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.HIGH,
      requiresConfirmationByDefault: true,
      undoable: false,
      async execute(args) {
        const estSteps = Math.ceil(args.duration / args.dt - 1e-9);
        if (!Number.isFinite(estSteps) || estSteps > 500) {
          throw new Error(`Chaos perturbation check step budget exceeded (${estSteps} > 500).`);
        }
        const { runPerturbationExperiment } = await import('../../chaos-lab/index.js');
        return runPerturbationExperiment({
          presetKey: args.presetKey,
          method: args.method,
          integrator: args.integrator,
          duration: args.duration,
          dt: args.dt,
          seed: args.seed,
          perturbationMagnitude: args.perturbationMagnitude,
          renormEvery: 10,
          recordSeries: false,
        });
      },
      verify(_args, _adapter, res) {
        return Boolean(
          res &&
            res.methodLabel === 'reference-numerical' &&
            res.isMathematicalProof === false &&
            typeof res.terminationReason === 'string'
        )
          ? { ok: true }
          : { ok: false, reason: 'Chaos check result failed scientific provenance verification.' };
      },
      summarize(_args, res) {
        const val =
          res.metrics?.finiteTimeLyapunovEstimate ??
          res.metrics?.finiteTimeDivergenceRate ??
          null;
        const metricText = val !== null ? Number(val).toExponential(2) : 'n/a';
        return `Chaos check (${res.config.presetKey}, ${res.method}): ${res.terminationReason}, outcome=${res.referenceOutcome}, ${res.metricType}=${metricText} (not a mathematical proof).`;
      },
    },
    {
      name: 'run_quantum_sim_demo',
      category: 'research',
      description: 'Run a bounded 1–4 qubit exact classical quantum-simulation demo (Bell state or 2–3 qubit orbital QAOA toy demo; zero quantum advantage; always confirms).',
      inputSchema: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['bell', 'orbital_qaoa'], default: 'orbital_qaoa' },
          numQubits: { type: 'integer', minimum: 1, maximum: 4, default: 2 },
          presetKey: { type: 'string', enum: PRESET_KEYS, default: 'figureEight' },
          layers: { type: 'integer', minimum: 1, maximum: 3, default: 1 },
          maxIterations: { type: 'integer', minimum: 1, maximum: 25, default: 9 },
          shots: { type: 'integer', minimum: 10, maximum: 2000, default: 256 },
          seed: { type: 'integer', minimum: 0, maximum: 2147483647, default: 1337 },
        },
        additionalProperties: false,
      },
      risk: RISK_LEVELS.HIGH,
      requiresConfirmationByDefault: true,
      undoable: false,
      async execute(args) {
        const {
          createBellStateCircuit,
          runOrbitalQaoaDemo,
          simulateCircuit,
        } = await import('../../quantum-lab/index.js');
        if (args.mode === 'bell') {
          if (args.numQubits !== 2) {
            throw new Error('bell mode strictly uses 2 qubits.');
          }
          return simulateCircuit(createBellStateCircuit(), {
            shots: args.shots,
            seed: args.seed,
          });
        }
        if (args.numQubits !== 2 && args.numQubits !== 3) {
          throw new Error('orbital_qaoa mode supports only 2 or 3 qubits (max 8 discrete states).');
        }
        return runOrbitalQaoaDemo({
          numQubits: args.numQubits,
          presetKey: args.presetKey,
          layers: args.layers,
          maxIterations: args.maxIterations,
          shots: args.shots,
          seed: args.seed,
        });
      },
      verify(_args, _adapter, res) {
        if (!res || res.methodLabel !== 'quantum-simulation') {
          return { ok: false, reason: 'Quantum demo must carry methodLabel="quantum-simulation".' };
        }
        if (res.hardwareExecuted !== false || res.quantumAdvantageClaimed !== false) {
          return { ok: false, reason: 'Quantum demo must explicitly disclaim hardware execution and quantum advantage.' };
        }
        const unitarityOk = res.unitarityOk ?? res.quantumSimulation?.unitarityOk;
        return unitarityOk === true
          ? { ok: true }
          : { ok: false, reason: 'Statevector unitarity/norm check failed.' };
      },
      summarize(args, res) {
        if (args.mode === 'bell') {
          return `Quantum simulation (Bell state, 2 qubits, ${res.shots} shots, normError=${res.normError.toExponential(1)}). Zero quantum advantage.`;
        }
        return `Quantum simulation (orbital QAOA, ${res.numQubits} qubits): classical-exhaustive best=${res.classicalExhaustive.bestBitstring} (${res.classicalExhaustive.bestCost.toExponential(2)}), simulated best=${res.quantumSimulation.bestSampledBitstring}, gap=${res.quantumSimulation.optimalityGap?.toExponential(2)}. Zero quantum advantage.`;
      },
    },
  ];

  const map = new Map();
  for (const t of tools) {
    map.set(t.name, Object.freeze(t));
  }
  return map;
}

export const TOOL_REGISTRY = defineTools();
export const FLAG_KEYS = FLAG_KEY_MAP;

export function getTool(name) {
  return typeof name === 'string' ? TOOL_REGISTRY.get(name) || null : null;
}

export function listTools() {
  return Array.from(TOOL_REGISTRY.values());
}

export function getToolCatalogSummary() {
  return listTools().map((t) => ({
    name: t.name,
    category: t.category,
    risk: t.risk,
    undoable: t.undoable,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}

export function validateToolCall(name, rawArgs) {
  const tool = getTool(name);
  if (!tool) {
    return { ok: false, code: 'disallowed', reason: `Tool "${String(name)}" is not allowlisted.` };
  }
  const schemaRes = validateAgainstSchema(rawArgs ?? {}, tool.inputSchema);
  if (!schemaRes.ok) {
    return { ok: false, code: 'invalid_args', reason: schemaRes.error };
  }
  return { ok: true, tool, args: schemaRes.value };
}

export function exportAsMcpToolList() {
  return listTools().map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.inputSchema,
  }));
}
