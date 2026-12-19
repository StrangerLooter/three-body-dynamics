/**
 * Application Domain Adapter connecting Project JARVIS AgentRuntime to Three-Body Dynamics.
 * Exposes versioned immutable state snapshots (never API keys/secrets/raw audio) and invokes
 * only established App.jsx callbacks and workspaceReducer actions.
 */

import { computeEnergy, vLen } from '../../../physics/index.js';
import { SOFTENING_SQ } from '../../../physics/vectorMath.js';
import {
  workspaceReducer,
  loadWorkspaceLayout,
  saveWorkspaceLayout,
} from '../../workspace/state/workspaceReducer.js';

export function createAppAdapter({
  getSim,
  getUi,
  getSysB,
  actionsRef,
  workspaceBridgeRef,
  onHighlight,
  onNavigate,
} = {}) {
  let revision = 1;
  const bumpRevision = () => {
    revision += 1;
    return revision;
  };

  function getWorkspaceLayout() {
    if (workspaceBridgeRef?.current?.getLayout) {
      return workspaceBridgeRef.current.getLayout();
    }
    return loadWorkspaceLayout();
  }

  function dispatchWorkspace(action) {
    bumpRevision();
    if (workspaceBridgeRef?.current?.dispatch) {
      workspaceBridgeRef.current.dispatch(action);
      return;
    }
    // Persist directly so opening the workspace reflects the action immediately
    const vp = typeof window !== 'undefined' ? { width: window.innerWidth, height: window.innerHeight } : { width: 1280, height: 720 };
    const next = workspaceReducer(loadWorkspaceLayout(vp), { ...action, viewport: action.viewport || vp });
    saveWorkspaceLayout(next);
  }

  function getSnapshot() {
    const sim = getSim?.() || {};
    const ui = getUi?.() || {};
    const ws = getWorkspaceLayout();
    return {
      schemaVersion: 1,
      revision,
      route: typeof window !== 'undefined' ? window.location.pathname : '/app',
      simulation: {
        running: Boolean(sim.running ?? ui.running),
        simTime: Number(sim.simTime ?? ui.simTime ?? 0),
        presetKey: sim.presetKey || ui.presetKey || 'solarSystem',
        integrator: sim.integrator || ui.integrator || 'rk4',
        dt: Number(sim.dt ?? ui.dt ?? 0.006),
        speed: Number(sim.speed ?? ui.speed ?? 1),
        selectedBody: Number(sim.selected ?? ui.selected ?? 0),
        masses: Array.isArray(sim.masses) ? [...sim.masses] : [...(ui.masses || [1, 1, 1])],
        G: Number(sim.G ?? 1),
        softeningSq: Number(sim.softeningSq ?? SOFTENING_SQ),
        unitSystem:
          sim.unitSystem ||
          (Math.abs(Number(sim.G ?? 1) - 4 * Math.PI * Math.PI) < 1e-6 ? 'astronomical' : 'normalized'),
        energyError: Number(ui.energyError ?? 0),
        chaosOn: Boolean(sim.chaosOn ?? ui.chaosOn),
        epsilon: Number(sim.epsilon ?? ui.epsilon ?? 1e-6),
        perturbTarget: String(sim.perturbTarget ?? ui.perturbTarget ?? 'all'),
        perturbType: String(sim.perturbType ?? ui.perturbType ?? 'position'),
        adaptiveOn: Boolean(sim.adaptiveOn ?? ui.adaptiveOn),
        adaptiveMethod: sim.adaptiveMethod || ui.adaptiveMethod || 'dopri45',
        dtMin: Number(sim.dtMin ?? ui.dtMin ?? 0.0005),
        dtMax: Number(sim.dtMax ?? ui.dtMax ?? 0.02),
        tolerance: Number(sim.tolerance ?? ui.tolerance ?? 1e-6),
        workerOn: Boolean(sim.workerOn ?? ui.workerOn),
        timeReversed: Boolean(sim.timeReversed ?? ui.timeReversed),
      },
      layout: {
        workspaceOpen: Boolean(ui.workspaceOpen),
        workspacePreset: ws?.presetKey || 'missionOverview',
        openWindowIds: Array.isArray(ws?.windows) ? ws.windows.map((w) => w.id) : [],
        analysisOpen: Boolean(ui.analysisOpen),
        analysisTab: ui.analysisTab || 'energy',
        leftPanelOpen: Boolean(ui.panelLeft),
        rightPanelOpen: Boolean(ui.panelRight),
      },
      visualization: {
        cameraMode: ui.camMode || 'auto',
        trailsOn: Boolean(sim.trailsOn ?? ui.trailsOn),
        showVectors: Boolean(sim.showVectors ?? ui.showVectors),
        showCOM: Boolean(sim.showCOM ?? ui.showCOM),
        showGrid: Boolean(sim.showGrid ?? ui.showGrid),
        showAxes: Boolean(sim.showAxes ?? ui.showAxes),
        showLabels: Boolean(sim.showLabels ?? ui.showLabels),
        showSpacetime: Boolean(sim.showSpacetime ?? ui.showSpacetime),
        showLagrange: Boolean(sim.showLagrange ?? ui.showLagrange),
        ftleTrailsOn: Boolean(sim.ftleTrailsOn ?? ui.ftleTrailsOn),
        audioMuted: Boolean(ui.audioMuted),
        fieldMode: sim.fieldMode || ui.fieldMode || 'off',
      },
    };
  }

  function getBodyState(idx) {
    const sim = getSim?.() || {};
    const i = Math.max(0, Math.min(2, Number(idx) || 0));
    const pos = sim.state?.pos?.[i] ? [...sim.state.pos[i]] : [0, 0, 0];
    const vel = sim.state?.vel?.[i] ? [...sim.state.vel[i]] : [0, 0, 0];
    return {
      mass: Number(sim.masses?.[i] ?? 1),
      pos,
      vel,
      speed: Number(vLen(vel) || 0),
    };
  }

  function getDiagnostics() {
    const sim = getSim?.() || {};
    const ui = getUi?.() || {};
    const energy = sim.state && sim.masses
      ? computeEnergy(sim.state, sim.masses, sim.G ?? 1, sim.softeningSq ?? SOFTENING_SQ)
      : ui.energy || { KE: 0, PE: 0, total: 0 };
    const e0 = Number(sim.initialEnergy ?? energy.total);
    const energyError = Math.abs(e0) > 1e-12 ? Math.abs(energy.total - e0) / Math.abs(e0) : Number(ui.energyError || 0);
    return {
      energy,
      energyError,
      momentumMag: Number(ui.momentumMag || 0),
      angMomentumMag: Number(ui.angMomentumMag || 0),
      com: Array.isArray(ui.com) ? [...ui.com] : [0, 0, 0],
      pairDist: ui.pairDist ? { ...ui.pairDist } : { d01: 0, d02: 0, d12: 0 },
      minDist: Number(ui.minDist || 0),
      maxDist: Number(ui.maxDist || 0),
      jacobi: ui.jacobi || null,
      chaosInitialSep: Number(sim.chaosInitialSep ?? ui.chaosInitialSep ?? 0),
      chaosSep: Number(ui.chaosSep ?? 0),
      chaosMaxSep: Number(sim.chaosMaxSep ?? ui.chaosMaxSep ?? 0),
      chaosLyap: ui.chaosLyap ?? null,
    };
  }

  function cloneSafe(val) {
    if (val == null) return val;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(val); } catch (_e) { /* fall back */ }
    }
    return JSON.parse(JSON.stringify(val));
  }

  function captureSimBackup() {
    const sim = getSim?.();
    if (!sim) return null;
    const sysB = getSysB?.();
    return {
      sim: cloneSafe(sim),
      sysB: sysB ? cloneSafe(sysB) : null,
    };
  }

  const call = (fnName, ...args) => {
    bumpRevision();
    const fn = actionsRef?.current?.[fnName];
    if (typeof fn !== 'function') {
      throw new Error(`Simulator action "${fnName}" is unavailable.`);
    }
    return fn(...args);
  };

  return {
    getSnapshot,
    getBodyState,
    getDiagnostics,
    getWorkspaceLayout,
    dispatchWorkspace,
    bumpRevision,
    captureSimBackup,
    restoreSimBackup: (backup) => call('restoreSimBackup', backup),
    play: () => call('play'),
    pause: () => call('pause'),
    reset: () => call('reset'),
    step: () => call('step'),
    setSpeed: (v) => call('setSpeed', v),
    loadPreset: (key) => call('loadPreset', key),
    setIntegrator: (id) => call('setIntegrator', id),
    setCamMode: (m) => call('setCamMode', m),
    resetCamera: () => call('resetCamera'),
    selectBody: (i) => call('selectBody', i),
    setMass: (i, v) => call('setMass', i, v),
    setBodyState: (i, patch) => call('setBodyState', i, patch),
    setVisualFlag: (flagKey, val) => call('setVisualFlag', flagKey, val),
    setAudioMuted: (muted) => call('setAudio', muted),
    setFieldMode: (mode) => call('setFieldMode', mode),
    clearTrails: () => call('clearTrails'),
    setPanelOpen: (panel, visible) => call('setPanelOpen', panel, visible),
    setAnalysisOpen: (open) => call('setAnalysisOpen', open),
    setAnalysisTab: (tab) => call('setAnalysisTab', tab),
    setWorkspaceOpen: (open) => call('setWorkspaceOpen', open),
    setAdaptiveField: (key, val) => call('setAdaptiveField', key, val),
    setChaosField: (key, val) => call('setChaosField', key, val),
    enableChaos: () => call('enableChaos'),
    disableChaos: () => call('disableChaos'),
    flipVelocities: () => call('flipVelocities'),
    exportCSV: () => call('exportCSV'),
    exportJSON: () => call('exportJSON'),
    copyShareUrl: () => call('copyShareUrl'),
    highlightElement: (agentId, label) => {
      onHighlight?.({ agentId, label, ts: Date.now() });
    },
    navigate: (route) => {
      if (onNavigate) onNavigate(route);
      else if (typeof window !== 'undefined') window.location.assign(route);
    },
  };
}
