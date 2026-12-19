import React, { useRef, useState, useEffect, useCallback, Suspense, lazy } from 'react';
import * as THREE from 'three';
import {
  PRESETS,
  SOFTENING_SQ,
  computeEnergy,
  computePhaseSpaceSeparation,
  flipVelocities,
  vAdd,
  integrateStep,
  advanceSimulationFrame,
} from './physics/index.js';
import {
  BODY_HEX,
  BODY_NAMES,
  CAMERA_MODES,
  TRAIL_LENGTH,
  DEFAULT_MODEL_ID,
  makeEmptyHistory,
} from './constants/index.js';
import { useAssistant } from './features/assistant/hooks/useAssistant.js';
import { audio } from './services/audioService.js';
import {
  buildExportCSV,
  buildExperimentJSON,
  parseAndValidateExperimentJSON,
  downloadTextFile,
  captureCanvasScreenshot,
} from './services/exportService.js';
import { encodeSimulationToUrl, decodeSimulationFromHash } from './services/shareUrlService.js';
import { useThreeSimulation } from './hooks/useThreeSimulation.js';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';

import { TopStatusBar } from './components/panels/TopStatusBar.jsx';
import { TransportBar } from './components/panels/TransportBar.jsx';
import { LeftControlPanel } from './components/panels/LeftControlPanel.jsx';
import { RightTelemetryPanel } from './components/panels/RightTelemetryPanel.jsx';
const AnalysisDrawer = lazy(() =>
  import('./components/analysis/AnalysisDrawer.jsx').then((m) => ({ default: m.AnalysisDrawer }))
);
const ChatPanel = lazy(() =>
  import('./components/chat/ChatPanel.jsx').then((m) => ({ default: m.ChatPanel }))
);
const WorkspaceShell = lazy(() =>
  import('./features/workspace/components/WorkspaceShell.jsx').then((m) => ({ default: m.WorkspaceShell }))
);
import { createEventRecord } from './features/dashboard/data/eventLog.js';
import { ApiKeyModal } from './components/chat/ApiKeyModal.jsx';
import { WelcomeScreen } from './components/overlay/WelcomeScreen.jsx';
import { ShortcutsModal } from './components/overlay/ShortcutsModal.jsx';
import { WebglErrorModal } from './components/overlay/WebglErrorModal.jsx';
import { WarningNotificationManager } from './components/hud/WarningNotificationManager.jsx';
import { createAppAdapter } from './features/agent-control/adapters/appAdapter.js';
import { HighlightOverlay } from './features/agent-control/components/HighlightOverlay.jsx';
import { StandaloneJarvisDock } from './features/agent-control/components/StandaloneJarvisDock.jsx';

function makeInitialSimState(presetKey = 'solarSystem') {
  const preset = PRESETS[presetKey]();
  const softeningSq = preset.softeningSq ?? SOFTENING_SQ;
  const G = preset.G ?? 1;
  const state = JSON.parse(JSON.stringify(preset.state));
  const masses = [...preset.masses];
  const initialEnergy = computeEnergy(state, masses, G, softeningSq).total;
  return {
    presetKey,
    units: preset.units || 'Normalized (G = 1)',
    frame: preset.frame || 'Barycentric',
    bodyLabels: preset.bodyLabels || ['Body 1', 'Body 2', 'Body 3'],
    masses,
    radii: [...(preset.radii || [0.16, 0.14, 0.11])],
    state,
    initialState: JSON.parse(JSON.stringify(preset.state)),
    G,
    softeningSq,
    dt: preset.dtDefault || 0.006,
    integrator: 'rk4',
    speed: 1,
    running: false,
    simTime: 0,
    simAccum: 0,
    initialEnergy: initialEnergy,
    adaptiveRejections: 0,
    trailsOn: true,
    showVectors: false,
    showCOM: true,
    showGrid: true,
    showAxes: false,
    showLabels: false,
    showSpacetime: false,
    showAtmosphere: true,
    showLagrange: false,
    adaptiveOn: false,
    adaptiveMethod: 'dopri45',
    workerOn: false,
    dtMin: 0.0005,
    dtMax: 0.02,
    tolerance: 1e-6,
    selected: 0,
    chaosOn: false,
    ftleTrailsOn: false,
    timeReversed: false,
    epsilon: 1e-6,
    perturbTarget: 'all',
    perturbType: 'position',
    chaosInitialSep: 0,
    chaosMaxSep: 0,
    chaosT0: 0,
    fieldMode: 'off',
  };
}

export default function App({ initialEntered = false } = {}) {
  const [entered, setEntered] = useState(initialEntered);
  const rootRef = useRef(null);
  const labelRefs = useRef([]);
  const historyRef = useRef(makeEmptyHistory());
  const sysBRef = useRef(null);
  const simRef = useRef(makeInitialSimState());

  const camStateRef = useRef({
    theta: 0.9,
    phi: 1.15,
    dist: 6.5,
    target: new THREE.Vector3(0, 0, 0),
    desiredTarget: new THREE.Vector3(0, 0, 0),
    mode: 'auto',
  });

  // UI Telemetry and Panel State
  const [ui, setUi] = useState({
    running: false,
    integrator: 'rk4',
    speed: 1,
    simTime: 0,
    fps: 0,
    dt: 0.006,
    energy: { KE: 0, PE: 0, total: 0 },
    energyError: 0,
    momentumMag: 0,
    angMomentumMag: 0,
    com: [0, 0, 0],
    minDist: 0,
    maxDist: 0,
    pairDist: { d01: 0, d02: 0, d12: 0 },
    selected: 0,
    masses: [5.0, 0.03, 0.015],
    presetKey: 'solarSystem',
    warning: null,
    panelLeft: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    panelRight: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
    qualityTier: 'auto',
    effectiveQuality: 'balanced',
    tvMode: false,
    workspaceOpen: false,
    camMode: 'auto',
    trailsOn: true,
    showVectors: false,
    showCOM: true,
    showGrid: true,
    showAxes: false,
    showLabels: false,
    showSpacetime: false,
    showAtmosphere: true,
    showLagrange: false,
    audioMuted: audio.isMuted,
    adaptiveOn: false,
    adaptiveMethod: 'dopri45',
    workerOn: false,
    dtMin: 0.0005,
    dtMax: 0.02,
    tolerance: 1e-6,
    editMode: 'live',
    bodyData: { pos: [0, 0, 0], vel: [0, 0, 0], speed: 0, distNext: 0 },
    analysisOpen: false,
    analysisTab: 'energy',
    chaosOn: false,
    ftleTrailsOn: false,
    timeReversed: false,
    epsilon: 1e-6,
    perturbTarget: 'all',
    perturbType: 'position',
    chaosInitialSep: 0,
    chaosSep: 0,
    chaosMaxSep: 0,
    chaosLyap: null,
    jacobi: null,
    fieldMode: 'off',
    demoMode: false,
    webglError: false,
    isFullscreen: false,
    helpOpen: false,
    apiKeyModalOpen: false,
  });

  const [editVals, setEditVals] = useState({
    px: '0',
    py: '0',
    pz: '0',
    vx: '0',
    vy: '0',
    vz: '0',
  });
  const [chartTick, setChartTick] = useState(0);

  // Cinematic Red Sci-Fi HUD Warnings State
  const [warnings, setWarnings] = useState([]);
  const [eventLog, setEventLog] = useState([]);
  const warningSlotCounter = useRef(0);

  const logEvent = useCallback((severity, source, code, message) => {
    setEventLog((prev) => {
      const next = [...prev, createEventRecord({ severity, source, code, message, simulationTime: simRef.current?.simTime || 0 })];
      return next.length > 100 ? next.slice(next.length - 100) : next;
    });
  }, []);

  const handleWarningAlert = useCallback((alertData) => {
    logEvent('warning', 'physics', alertData.title || 'WARNING', alertData.description || '');
    const now = new Date();
    const timestamp = now.toTimeString().split(' ')[0];
    const id = Date.now() + Math.random();
    const slotIndex = warningSlotCounter.current++;

    const newWarning = {
      id,
      level: alertData.level || 'WARNING',
      title: alertData.title || 'CLOSE ENCOUNTER DETECTED',
      bodies: alertData.bodies || 'Body 1 and Body 2',
      description: alertData.description || 'Timestep automatically reduced to maintain stability.',
      timestamp,
      duration: alertData.level === 'CRITICAL' ? 6 : 8,
      slotIndex,
      screenX: alertData.screenX !== undefined ? alertData.screenX : 0.5,
      screenY: alertData.screenY !== undefined ? alertData.screenY : 0.5,
    };

    setWarnings((prev) => {
      const next = [...prev, newWarning];
      if (next.length > 3) next.shift();
      return next;
    });
  }, []);

  const handleDismissWarning = useCallback((id) => {
    setWarnings((prev) => prev.filter((w) => w.id !== id));
  }, []);

  // AI Physics Copilot Hook
  const getSimulationState = useCallback(
    () => ({ sim: simRef.current, sysB: sysBRef.current }),
    []
  );
  const commandActionsRef = useRef({});
  const workspaceBridgeRef = useRef(null);
  const uiStateRef = useRef(null);
  const agentAdapterRef = useRef(null);
  const [highlight, setHighlight] = useState(null);
  const getCommandActions = useCallback(() => commandActionsRef.current, []);
  const assistant = useAssistant({ getSimulationState, getCommandActions });
  const chatOpen = assistant.open;
  const setChatOpen = assistant.setOpen;

  // Three Engine Hook
  const { mountRef, rendererRef, trailBuffersRef, trailLinesRef } = useThreeSimulation({
    entered,
    simRef,
    sysBRef,
    historyRef,
    camStateRef,
    labelRefs,
    onSelectBody: (idx) => setUi((p) => ({ ...p, selected: idx })),
    onCamModeChange: (mode) => setUi((p) => ({ ...p, camMode: mode })),
    onTelemetryUpdate: (telemetry) => setUi((p) => ({ ...p, ...telemetry })),
    onChartTick: () => setChartTick((c) => c + 1),
    onWarningAlert: handleWarningAlert,
    onWebglError: () => setUi((p) => ({ ...p, webglError: true })),
  });

  // Coordinate Editor Synchronization
  const loadEditVals = useCallback((idx, mode) => {
    const s = simRef.current;
    if (!s) return;
    const src = mode === 'initial' ? s.initialState : s.state;
    if (src && src.pos && src.pos[idx]) {
      const p = src.pos[idx];
      const v = src.vel[idx];
      setEditVals({
        px: p[0].toFixed(4),
        py: p[1].toFixed(4),
        pz: p[2].toFixed(4),
        vx: v[0].toFixed(4),
        vy: v[1].toFixed(4),
        vz: v[2].toFixed(4),
      });
    }
  }, []);

  useEffect(() => {
    loadEditVals(ui.selected, ui.editMode);
  }, [ui.selected, ui.editMode, loadEditVals]);

  const clearHistoryArrays = () => {
    const H = historyRef.current;
    if (H) Object.keys(H).forEach((k) => (H[k] = []));
  };

  const togglePlay = useCallback(() => {
    audio.init();
    audio.resume();
    audio.playUiBeep(480, 0.05);
    const s = simRef.current;
    s.running = !s.running;
    logEvent('info', 'transport', s.running ? 'SIM_PLAY' : 'SIM_PAUSE', s.running ? 'Simulation started' : 'Simulation paused');
    setUi((p) => ({ ...p, running: s.running }));
  }, []);

  const resetSim = useCallback(() => {
    audio.playUiBeep(380, 0.08);
    const s = simRef.current;
    s.state = JSON.parse(JSON.stringify(s.initialState));
    s.simTime = 0;
    s.simAccum = 0;
    s.running = false;
    s.initialEnergy = computeEnergy(s.state, s.masses, s.G, s.softeningSq ?? SOFTENING_SQ).total;
    if (trailBuffersRef.current) {
      trailBuffersRef.current.forEach((b) => {
        b.count = 0;
        b.head = 0;
        b.dirty = false;
      });
    }
    if (trailLinesRef.current) {
      trailLinesRef.current.forEach((l) => l?.geometry?.setDrawRange(0, 0));
    }
    clearHistoryArrays();
    setWarnings([]);
    if (s.chaosOn && sysBRef.current) {
      sysBRef.current.state = JSON.parse(JSON.stringify(sysBRef.current.initialState));
      s.chaosMaxSep = s.chaosInitialSep;
      s.chaosT0 = 0;
      s.chaosLogAccum = 0;
      s.chaosRenormCount = 0;
      s.chaosRenormAccum = 0;
    }
    setUi((p) => ({
      ...p,
      running: false,
      simTime: 0,
      warning: null,
      chaosSep: s.chaosInitialSep,
      chaosLyap: null,
    }));
  }, [trailBuffersRef, trailLinesRef]);

  const clearTrails = useCallback(() => {
    audio.playUiBeep(480, 0.04);
    if (trailBuffersRef.current) {
      trailBuffersRef.current.forEach((b) => {
        b.count = 0;
        b.head = 0;
        b.dirty = false;
      });
    }
    if (trailLinesRef.current) {
      trailLinesRef.current.forEach((l) => l?.geometry?.setDrawRange(0, 0));
    }
  }, [trailBuffersRef, trailLinesRef]);

  const stepOnce = useCallback(() => {
    audio.playUiBeep(560, 0.03);
    const s = simRef.current;
    const prevAccum = s.simAccum || 0;
    s.simAccum = 0;
    s.running = true;
    advanceSimulationFrame(s, {
      frameDt: Math.min(0.05, s.dt / Math.max(s.speed, 1e-6)),
      sysB: sysBRef.current,
      maxSubsteps: s.adaptiveOn ? 16 : 1,
    });
    s.running = false;
    s.simAccum = prevAccum;
    if (trailBuffersRef.current && s.trailsOn) {
      for (let i = 0; i < 3; i++) {
        const buf = trailBuffersRef.current[i];
        if (buf) {
          const pos = s.state.pos[i];
          const ring = buf.ring || buf.pos;
          const idx = buf.head !== undefined ? buf.head * 3 : Math.min(buf.count, TRAIL_LENGTH - 1) * 3;
          if (buf.ring) {
            ring[idx] = pos[0];
            ring[idx + 1] = pos[1];
            ring[idx + 2] = pos[2];
            buf.head = (buf.head + 1) % TRAIL_LENGTH;
            buf.count = Math.min(buf.count + 1, TRAIL_LENGTH);
            buf.dirty = true;
          } else if (buf.count < TRAIL_LENGTH) {
            const cIdx = buf.count * 3;
            buf.pos[cIdx] = pos[0];
            buf.pos[cIdx + 1] = pos[1];
            buf.pos[cIdx + 2] = pos[2];
            buf.count++;
          }
        }
      }
    }
  }, [trailBuffersRef]);

  const setIntegrator = (method) => {
    simRef.current.integrator = method;
    setUi((p) => ({ ...p, integrator: method }));
  };

  const setSpeed = (v) => {
    simRef.current.speed = v;
    setUi((p) => ({ ...p, speed: v }));
  };

  const setMass = (i, v) => {
    const s = simRef.current;
    s.masses[i] = v;
    s.initialEnergy = computeEnergy(s.state, s.masses, s.G, s.softeningSq ?? SOFTENING_SQ).total;
    clearHistoryArrays();
    setUi((p) => {
      const masses = [...p.masses];
      masses[i] = v;
      return { ...p, masses, energyError: 0 };
    });
  };

  const loadPreset = (key) => {
    audio.playUiBeep(620, 0.07);
    const fresh = makeInitialSimState(key);
    simRef.current = fresh;
    sysBRef.current = null;
    if (trailBuffersRef.current) {
      trailBuffersRef.current.forEach((b) => {
        b.count = 0;
        b.head = 0;
        b.dirty = false;
      });
    }
    if (trailLinesRef.current) {
      trailLinesRef.current.forEach((l) => l?.geometry?.setDrawRange(0, 0));
    }
    clearHistoryArrays();
    setWarnings([]);

    // Optimal camera distance auto-framing per preset
    const presetDistances = {
      solarSystem: 7.0,
      solarSystemJPL: 9.5,
      sunEarthJupiter: 11.5,
      figureEight: 6.5,
      lagrangeTriangle: 6.2,
      hierarchical: 7.2,
      chaos: 6.8,
      restricted: 8.0,
    };
    camStateRef.current.mode = 'auto';
    camStateRef.current.dist = presetDistances[key] || 6.5;
    camStateRef.current.target.set(0, 0, 0);

    setUi((p) => ({
      ...p,
      running: false,
      simTime: 0,
      integrator: fresh.integrator,
      speed: fresh.speed,
      masses: [...fresh.masses],
      presetKey: key,
      warning: null,
      camMode: 'auto',
      selected: 0,
      chaosOn: false,
      chaosSep: 0,
      chaosLyap: null,
      chaosMaxSep: 0,
      chaosInitialSep: 0,
    }));
  };

  const setCamMode = (mode) => {
    camStateRef.current.mode = mode;
    setUi((p) => ({ ...p, camMode: mode }));
  };

  const cycleCameraMode = () => {
    const idx = CAMERA_MODES.findIndex((m) => m.key === camStateRef.current.mode);
    const next = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length].key;
    setCamMode(next);
  };

  const resetCamera = () => {
    const cs = camStateRef.current;
    cs.mode = 'auto';
    cs.theta = 0.9;
    cs.phi = 1.15;
    cs.dist = 6.5;
    cs.target.set(0, 0, 0);
    setUi((p) => ({ ...p, camMode: 'auto' }));
  };

  const toggleFlag = (key) => {
    simRef.current[key] = !simRef.current[key];
    setUi((p) => ({ ...p, [key]: simRef.current[key] }));
  };

  const toggleAudio = () => {
    const isMuted = audio.toggleMute();
    setUi((p) => ({ ...p, audioMuted: isMuted }));
  };

  const setAdaptiveField = (key, value) => {
    simRef.current[key] = value;
    setUi((p) => ({ ...p, [key]: value }));
  };

  const setChaosField = (key, value) => {
    simRef.current[key] = value;
    setUi((p) => ({ ...p, [key]: value }));
  };

  const flipSimulationVelocities = () => {
    audio.playUiBeep(540, 0.05);
    const s = simRef.current;
    s.state = flipVelocities(s.state);
    if (s.chaosOn && sysBRef.current) {
      sysBRef.current.state = flipVelocities(sysBRef.current.state);
    }
    s.timeReversed = !s.timeReversed;
    setUi((p) => ({ ...p, timeReversed: s.timeReversed }));
  };

  const enableChaosLab = () => {
    audio.playUiBeep(700, 0.08);
    const s = simRef.current;
    const cloneState = JSON.parse(JSON.stringify(s.state));
    const targets = s.perturbTarget === 'all' ? [0, 1, 2] : [Number(s.perturbTarget)];
    targets.forEach((idx) => {
      if (s.perturbType === 'position' || s.perturbType === 'both') {
        cloneState.pos[idx] = vAdd(cloneState.pos[idx], [s.epsilon, 0, 0]);
      }
      if (s.perturbType === 'velocity' || s.perturbType === 'both') {
        cloneState.vel[idx] = vAdd(cloneState.vel[idx], [0, s.epsilon, 0]);
      }
    });
    sysBRef.current = { state: cloneState, initialState: JSON.parse(JSON.stringify(cloneState)) };
    const sep0 = computePhaseSpaceSeparation(s.state, cloneState, { LStar: 1, TStar: 1 });
    s.chaosOn = true;
    s.chaosInitialSep = sep0;
    s.chaosMaxSep = sep0;
    s.chaosT0 = s.simTime;
    s.chaosLogAccum = 0;
    s.chaosRenormCount = 0;
    s.chaosRenormAccum = 0;
    const H = historyRef.current;
    if (H) {
      H.chaosT = [];
      H.sep = [];
    }
    setUi((p) => ({
      ...p,
      chaosOn: true,
      chaosInitialSep: sep0,
      chaosSep: sep0,
      chaosMaxSep: sep0,
      chaosLyap: null,
    }));
  };

  const disableChaosLab = () => {
    simRef.current.chaosOn = false;
    sysBRef.current = null;
    setUi((p) => ({ ...p, chaosOn: false }));
  };

  const setFieldMode = (mode) => {
    simRef.current.fieldMode = mode;
    setUi((p) => ({ ...p, fieldMode: mode }));
  };

  const enableDemoMode = () => {
    loadPreset('figureEight');
    camStateRef.current.mode = 'auto';
    simRef.current.trailsOn = true;
    simRef.current.running = true;
    setUi((p) => ({
      ...p,
      running: true,
      trailsOn: true,
      camMode: 'auto',
      panelLeft: true,
      panelRight: true,
      demoMode: true,
      analysisOpen: false,
    }));
  };

  const exitDemoMode = () => {
    simRef.current.running = false;
    setUi((p) => ({ ...p, running: false, demoMode: false }));
  };

  const applyEditVals = () => {
    const s = simRef.current;
    const idx = ui.selected;
    const p = [
      parseFloat(editVals.px) || 0,
      parseFloat(editVals.py) || 0,
      parseFloat(editVals.pz) || 0,
    ];
    const v = [
      parseFloat(editVals.vx) || 0,
      parseFloat(editVals.vy) || 0,
      parseFloat(editVals.vz) || 0,
    ];
    const target = ui.editMode === 'initial' ? s.initialState : s.state;
    target.pos[idx] = p;
    target.vel[idx] = v;
    if (ui.editMode === 'live') {
      s.initialEnergy = computeEnergy(s.state, s.masses, s.G, s.softeningSq ?? SOFTENING_SQ).total;
      clearHistoryArrays();
    }
  };

  // Fullscreen Handlers
  useEffect(() => {
    const onFsChange = () => setUi((p) => ({ ...p, isFullscreen: !!document.fullscreenElement }));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen?.().catch(() => { });
    } else {
      document.exitFullscreen?.().catch(() => { });
    }
  };

  const handleTakeScreenshot = () => {
    captureCanvasScreenshot(rendererRef.current);
  };

  const handleExportCSV = () => {
    downloadTextFile(
      buildExportCSV(historyRef.current),
      `three-body-telemetry-${Date.now()}.csv`,
      'text/csv'
    );
  };

  const handleExportJSON = () => {
    downloadTextFile(
      buildExperimentJSON(simRef.current, historyRef.current),
      `three-body-experiment-${Date.now()}.json`,
      'application/json'
    );
  };

  const handleImportJSON = (jsonText) => {
    try {
      const parsed = parseAndValidateExperimentJSON(jsonText);
      if (parsed.kind !== 'experiment-v1') {
        window.alert('Legacy history-only JSON cannot restore simulation initial conditions. Please select a versioned experiment JSON file.');
        return;
      }
      const exp = parsed.experiment;
      const msg =
        `Import experiment "${exp.config.presetKey}"?\n` +
        `Integrator: ${exp.config.integrator.toUpperCase()} | Masses: [${exp.config.masses.join(', ')}]\n` +
        `History samples: ${exp.history?.length || 0}\n\n` +
        `This will replace the current simulation state.`;
      if (!window.confirm(msg)) return;

      const s = simRef.current;
      s.running = false;
      s.simAccum = 0;
      s.presetKey = exp.config.presetKey;
      s.masses = [...exp.config.masses];
      s.radii = exp.config.radii ? [...exp.config.radii] : [...s.radii];
      s.G = exp.config.G ?? 1;
      s.softeningSq = exp.config.softeningSq ?? SOFTENING_SQ;
      s.integrator = exp.config.integrator || 'rk4';
      s.dt = exp.config.dt ?? 0.006;
      s.adaptiveOn = !!exp.config.adaptiveOn;
      s.dtMin = exp.config.dtMin ?? 0.0005;
      s.dtMax = exp.config.dtMax ?? 0.02;
      s.tolerance = exp.config.tolerance ?? 1e-6;
      s.speed = exp.config.speed ?? 1;
      s.initialState = JSON.parse(JSON.stringify(exp.initialState));
      s.state = JSON.parse(JSON.stringify(exp.currentState || exp.initialState));
      s.simTime = exp.baselines?.simTime ?? 0;
      s.initialEnergy =
        exp.baselines?.initialEnergy ??
        computeEnergy(s.initialState, s.masses, s.G, s.softeningSq).total;
      sysBRef.current = null;
      s.chaosOn = false;
      clearTrails();
      clearHistoryArrays();
      setUi((p) => ({
        ...p,
        running: false,
        simTime: s.simTime,
        integrator: s.integrator,
        speed: s.speed,
        masses: [...s.masses],
        presetKey: s.presetKey,
        adaptiveOn: s.adaptiveOn,
        chaosOn: false,
      }));
    } catch (err) {
      window.alert(`Failed to import experiment JSON: ${err.message}`);
    }
  };

  const handleCopyShareUrl = () => {
    try {
      const url = encodeSimulationToUrl(simRef.current, `${window.location.origin}/app`);
      window.history.replaceState({}, '', `${window.location.pathname}${new URL(url).hash}`);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).catch(() => { });
      }
    } catch (err) {
      window.alert(`Could not build share URL: ${err.message}`);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash.startsWith('#sim=')) return;
    const decoded = decodeSimulationFromHash(window.location.hash);
    if (!decoded) return;
    const s = simRef.current;
    s.running = false;
    s.simAccum = 0;
    s.masses = [...decoded.masses];
    s.G = decoded.G;
    s.softeningSq = decoded.softeningSq;
    s.integrator = decoded.integrator;
    s.dt = decoded.dt;
    s.adaptiveOn = decoded.adaptiveOn;
    s.initialState = JSON.parse(JSON.stringify(decoded.state));
    s.state = JSON.parse(JSON.stringify(decoded.state));
    s.simTime = 0;
    s.initialEnergy = computeEnergy(s.initialState, s.masses, s.G, s.softeningSq).total;
    sysBRef.current = null;
    s.chaosOn = false;
    clearTrails();
    clearHistoryArrays();
    setUi((p) => ({
      ...p,
      running: false,
      simTime: 0,
      integrator: s.integrator,
      masses: [...s.masses],
      adaptiveOn: s.adaptiveOn,
      chaosOn: false,
    }));
  }, []);

  // Keep latest UI snapshot accessible synchronously to Project JARVIS adapter
  uiStateRef.current = ui;
  const syncUi = (updater) => {
    if (uiStateRef.current) {
      uiStateRef.current = typeof updater === 'function' ? updater(uiStateRef.current) : updater;
    }
    setUi(updater);
  };

  // Wire narrow simulator command interface for Physics Copilot & Project JARVIS
  commandActionsRef.current = {
    play: () => {
      simRef.current.running = true;
      syncUi((p) => ({ ...p, running: true }));
    },
    pause: () => {
      simRef.current.running = false;
      syncUi((p) => ({ ...p, running: false }));
    },
    reset: () => {
      resetSim();
      if (uiStateRef.current) {
        uiStateRef.current = {
          ...uiStateRef.current,
          running: false,
          simTime: 0,
          warning: null,
          chaosSep: simRef.current.chaosInitialSep,
          chaosLyap: null,
        };
      }
    },
    step: stepOnce,
    setSpeed: (spd) => {
      simRef.current.speed = spd;
      syncUi((p) => ({ ...p, speed: spd }));
    },
    loadPreset: (key) => {
      loadPreset(key);
      if (uiStateRef.current) {
        uiStateRef.current = {
          ...uiStateRef.current,
          running: false,
          simTime: 0,
          integrator: simRef.current.integrator,
          speed: simRef.current.speed,
          masses: [...simRef.current.masses],
          presetKey: key,
          camMode: 'auto',
          selected: 0,
          chaosOn: false,
        };
      }
    },
    setIntegrator: (method) => {
      simRef.current.integrator = method;
      syncUi((p) => ({ ...p, integrator: method }));
    },
    setCamMode: (mode) => {
      camStateRef.current.mode = mode;
      syncUi((p) => ({ ...p, camMode: mode }));
    },
    resetCamera: () => {
      resetCamera();
      if (uiStateRef.current) {
        uiStateRef.current = { ...uiStateRef.current, camMode: 'auto' };
      }
    },
    selectBody: (idx) => {
      simRef.current.selected = idx;
      syncUi((p) => ({ ...p, selected: idx }));
    },
    setVisualFlag: (flagKey, val) => {
      simRef.current[flagKey] = Boolean(val);
      syncUi((p) => ({ ...p, [flagKey]: Boolean(val) }));
    },
    setTrails: (val) => {
      simRef.current.trailsOn = val;
      syncUi((p) => ({ ...p, trailsOn: val }));
    },
    clearTrails: clearTrails,
    enableChaos: () => {
      enableChaosLab();
      if (uiStateRef.current) {
        uiStateRef.current = { ...uiStateRef.current, chaosOn: true };
      }
    },
    disableChaos: () => {
      disableChaosLab();
      if (uiStateRef.current) {
        uiStateRef.current = { ...uiStateRef.current, chaosOn: false };
      }
    },
    setChaosField: (key, value) => {
      simRef.current[key] = value;
      syncUi((p) => ({ ...p, [key]: value }));
    },
    setAdaptiveField: (key, value) => {
      simRef.current[key] = value;
      syncUi((p) => ({ ...p, [key]: value }));
    },
    flipVelocities: () => {
      flipSimulationVelocities();
      if (uiStateRef.current) {
        uiStateRef.current = { ...uiStateRef.current, timeReversed: simRef.current.timeReversed };
      }
    },
    setFieldMode: (mode) => {
      simRef.current.fieldMode = mode;
      syncUi((p) => ({ ...p, fieldMode: mode }));
    },
    setVectors: (val) => {
      simRef.current.showVectors = val;
      syncUi((p) => ({ ...p, showVectors: val }));
    },
    setLagrange: (val) => {
      simRef.current.showLagrange = val;
      syncUi((p) => ({ ...p, showLagrange: val }));
    },
    setMass: (idx, m) => {
      setMass(idx, m);
      if (uiStateRef.current) {
        const masses = [...uiStateRef.current.masses];
        masses[idx] = m;
        uiStateRef.current = { ...uiStateRef.current, masses, energyError: 0 };
      }
    },
    setAudio: (muted) => {
      if (audio.isMuted !== muted) toggleAudio();
      if (uiStateRef.current) {
        uiStateRef.current = { ...uiStateRef.current, audioMuted: audio.isMuted };
      }
    },
    setPanelOpen: (panel, visible) => {
      const key = panel === 'left' ? 'panelLeft' : 'panelRight';
      syncUi((p) => ({ ...p, [key]: Boolean(visible) }));
    },
    setAnalysisOpen: (open) => {
      syncUi((p) => ({ ...p, analysisOpen: Boolean(open) }));
    },
    setAnalysisTab: (tab) => {
      syncUi((p) => ({ ...p, analysisOpen: true, analysisTab: tab }));
    },
    setWorkspaceOpen: (open) => {
      syncUi((p) => ({ ...p, workspaceOpen: Boolean(open) }));
    },
    exportCSV: handleExportCSV,
    exportJSON: handleExportJSON,
    copyShareUrl: handleCopyShareUrl,
    restoreSimBackup: (backup) => {
      if (!backup?.sim) return;
      const restored = JSON.parse(JSON.stringify(backup.sim));
      simRef.current = restored;
      sysBRef.current = backup.sysB ? JSON.parse(JSON.stringify(backup.sysB)) : null;
      clearTrails();
      clearHistoryArrays();
      syncUi((p) => ({
        ...p,
        running: Boolean(restored.running),
        simTime: restored.simTime || 0,
        integrator: restored.integrator,
        speed: restored.speed,
        masses: [...restored.masses],
        presetKey: restored.presetKey,
        chaosOn: Boolean(restored.chaosOn),
        selected: restored.selected ?? 0,
      }));
    },
  };

  if (!agentAdapterRef.current) {
    agentAdapterRef.current = createAppAdapter({
      getSim: () => simRef.current,
      getUi: () => uiStateRef.current,
      getSysB: () => sysBRef.current,
      actionsRef: commandActionsRef,
      workspaceBridgeRef,
      onHighlight: (hl) => setHighlight(hl),
    });
  }

  useKeyboardShortcuts({
    enabled: entered,
    onTogglePlay: togglePlay,
    onReset: resetSim,
    onToggleTrails: () => toggleFlag('trailsOn'),
    onToggleVectors: () => toggleFlag('showVectors'),
    onToggleLagrange: () => toggleFlag('showLagrange'),
    onToggleAudio: toggleAudio,
    onCycleCamera: cycleCameraMode,
    onFocusSelected: () => {
      camStateRef.current.mode = 'body' + simRef.current.selected;
      setUi((p) => ({ ...p, camMode: 'body' + simRef.current.selected }));
    },
    onToggleAnalysis: () => setUi((p) => ({ ...p, analysisOpen: !p.analysisOpen })),
    onToggleHelp: () => setUi((p) => ({ ...p, helpOpen: !p.helpOpen })),
    onCloseModals: () =>
      setUi((p) => ({ ...p, analysisOpen: false, helpOpen: false, apiKeyModalOpen: false })),
  });

  if (ui.webglError) {
    return <WebglErrorModal />;
  }

  if (!entered) {
    return (
      <WelcomeScreen
        onEnter={() => {
          audio.init();
          audio.resume();
          setEntered(true);
        }}
      />
    );
  }

  return (
    <div
      ref={rootRef}
      className={`w-full h-[var(--app-height)] bg-[#02040a] relative overflow-hidden select-none font-mono ${ui.tvMode ? 'tv-mode' : ''}`}
    >
      {/* 3D WebGL Canvas */}
      <div ref={mountRef} className="absolute inset-0 touch-canvas cursor-grab active:cursor-grabbing" />

      {/* Atmospheric Vignette */}
      <div
        className="absolute inset-0 pointer-events-none z-[5]"
        style={{
          background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.6) 100%)',
        }}
      />

      {/* Dynamic 3D Projected Body Labels */}
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          ref={(el) => (labelRefs.current[i] = el)}
          className="absolute top-0 left-0 pointer-events-none text-[9px] tracking-widest px-1 py-0.5 -translate-x-1/2 -translate-y-[130%] hidden z-10 font-bold"
          style={{ color: BODY_HEX[i], textShadow: '0 0 8px rgba(0,0,0,0.95)' }}
        >
          {BODY_NAMES[i]}
        </div>
      ))}

      {/* Floating Cinematic Red Sci-Fi HUD Warning Cards */}
      <WarningNotificationManager warnings={warnings} onDismiss={handleDismissWarning} />

      {/* Top Status Bar */}
      <TopStatusBar
        simTime={ui.simTime}
        running={ui.running}
        fps={ui.fps}
        dt={ui.dt}
        integrator={ui.integrator}
        camMode={ui.camMode}
        demoMode={ui.demoMode}
        showLagrange={ui.showLagrange}
        audioMuted={ui.audioMuted}
        isFullscreen={ui.isFullscreen}
        chatOpen={chatOpen}
        workspaceOpen={ui.workspaceOpen}
        qualityTier={ui.qualityTier}
        effectiveQuality={ui.effectiveQuality}
        tvMode={ui.tvMode}
        onToggleDemoMode={ui.demoMode ? exitDemoMode : enableDemoMode}
        onToggleAudio={toggleAudio}
        onTakeScreenshot={handleTakeScreenshot}
        onToggleFullscreen={toggleFullscreen}
        onToggleHelp={() => setUi((p) => ({ ...p, helpOpen: !p.helpOpen }))}
        onToggleWorkspace={() => setUi((p) => ({ ...p, workspaceOpen: !p.workspaceOpen }))}
        onToggleChat={() => {
          setChatOpen((v) => {
            const next = !v;
            if (next && typeof window !== 'undefined' && window.innerWidth < 1024) {
              setUi((p) => ({ ...p, panelLeft: false, panelRight: false, analysisOpen: false }));
            }
            return next;
          });
        }}
        onOpenApiKeyModal={() => setUi((p) => ({ ...p, apiKeyModalOpen: true }))}
        onSetQualityTier={(tier) => {
          simRef.current.qualityTier = tier;
          setUi((p) => ({ ...p, qualityTier: tier }));
        }}
        onToggleTvMode={() => setUi((p) => ({ ...p, tvMode: !p.tvMode }))}
      />

      {/* Numerical Warning Alert */}
      {ui.warning && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 z-30 px-4 py-2 border border-amber-400/50 bg-amber-950/70 text-amber-300 text-xs tracking-wide shadow-[0_0_20px_rgba(245,158,11,0.2)]">
          ⚠ {ui.warning}
        </div>
      )}

      {/* Left Control Panel */}
      <LeftControlPanel
        open={ui.panelLeft}
        running={ui.running}
        speed={ui.speed}
        integrator={ui.integrator}
        G={simRef.current.G}
        adaptiveOn={ui.adaptiveOn}
        adaptiveMethod={ui.adaptiveMethod}
        workerOn={ui.workerOn}
        dtMin={ui.dtMin}
        dtMax={ui.dtMax}
        tolerance={ui.tolerance}
        camMode={ui.camMode}
        trailsOn={ui.trailsOn}
        showVectors={ui.showVectors}
        showCOM={ui.showCOM}
        showGrid={ui.showGrid}
        showAxes={ui.showAxes}
        showLabels={ui.showLabels}
        showSpacetime={ui.showSpacetime}
        showAtmosphere={ui.showAtmosphere}
        showLagrange={ui.showLagrange}
        audioMuted={ui.audioMuted}
        fieldMode={ui.fieldMode}
        presetKey={ui.presetKey}
        chaosOn={ui.chaosOn}
        epsilon={ui.epsilon}
        perturbTarget={ui.perturbTarget}
        perturbType={ui.perturbType}
        chaosInitialSep={ui.chaosInitialSep}
        chaosSep={ui.chaosSep}
        chaosMaxSep={ui.chaosMaxSep}
        chaosLyap={ui.chaosLyap}
        ftleTrailsOn={ui.ftleTrailsOn}
        timeReversed={ui.timeReversed}
        masses={ui.masses}
        onTogglePlay={togglePlay}
        onReset={resetSim}
        onStepOnce={stepOnce}
        onFlipVelocities={flipSimulationVelocities}
        onSetSpeed={setSpeed}
        onSetIntegrator={setIntegrator}
        onToggleAdaptive={() => toggleFlag('adaptiveOn')}
        onSetAdaptiveParam={setAdaptiveField}
        onSetCamMode={setCamMode}
        onResetCamera={resetCamera}
        onToggleVisualFlag={toggleFlag}
        onClearTrails={clearTrails}
        onToggleAudio={toggleAudio}
        onSetFieldMode={setFieldMode}
        onLoadPreset={loadPreset}
        onSetChaosParam={setChaosField}
        onEnableChaos={enableChaosLab}
        onDisableChaos={disableChaosLab}
        onSetMass={setMass}
        onClose={() => setUi((p) => ({ ...p, panelLeft: false }))}
      />

      {/* Right Telemetry Panel */}
      <RightTelemetryPanel
        open={ui.panelRight}
        energy={ui.energy}
        energyError={ui.energyError}
        momentumMag={ui.momentumMag}
        angMomentumMag={ui.angMomentumMag}
        minDist={ui.minDist}
        maxDist={ui.maxDist}
        com={ui.com}
        pairDist={ui.pairDist}
        selected={ui.selected}
        masses={ui.masses}
        bodyData={ui.bodyData}
        jacobi={ui.jacobi}
        editMode={ui.editMode}
        editVals={editVals}
        onSelectBody={(idx) => {
          simRef.current.selected = idx;
          setUi((p) => ({ ...p, selected: idx }));
        }}
        onSetEditMode={(mode) => setUi((p) => ({ ...p, editMode: mode }))}
        onEditValChange={(field, val) => setEditVals((p) => ({ ...p, [field]: val }))}
        onApplyEditVals={applyEditVals}
        onRevertEditVals={() => loadEditVals(ui.selected, ui.editMode)}
        onClose={() => setUi((p) => ({ ...p, panelRight: false }))}
      />

      {/* Panel Collapse / Expand Flaps (tablet/desktop only) */}
      <button
        onClick={() => setUi((p) => ({ ...p, panelLeft: !p.panelLeft }))}
        aria-label={ui.panelLeft ? 'Collapse control panel' : 'Expand control panel'}
        className="hidden md:block absolute top-1/2 left-0 z-30 -translate-y-1/2 bg-black/60 border border-white/10 text-slate-400 text-xs px-1 py-3.5 hover:text-cyan-300 hover:bg-black/80 transition-colors"
      >
        {ui.panelLeft ? '‹' : '›'}
      </button>

      <button
        onClick={() => setUi((p) => ({ ...p, panelRight: !p.panelRight }))}
        aria-label={ui.panelRight ? 'Collapse telemetry panel' : 'Expand telemetry panel'}
        className="hidden md:block absolute top-1/2 right-0 z-30 -translate-y-1/2 bg-black/60 border border-white/10 text-slate-400 text-xs px-1 py-3.5 hover:text-cyan-300 hover:bg-black/80 transition-colors"
      >
        {ui.panelRight ? '›' : '‹'}
      </button>

      {/* Analysis Drawer (Lazy-Loaded) */}
      <Suspense fallback={null}>
        <AnalysisDrawer
          open={ui.analysisOpen}
          tab={ui.analysisTab}
          onTab={(tab) => setUi((p) => ({ ...p, analysisTab: tab }))}
          history={historyRef.current}
          simState={simRef.current}
          onExportCSV={handleExportCSV}
          onExportJSON={handleExportJSON}
          onCopyShareUrl={handleCopyShareUrl}
          onImportJSON={handleImportJSON}
          onClose={() => setUi((p) => ({ ...p, analysisOpen: false }))}
        />
      </Suspense>

      {/* Bottom Playback Transport Bar */}
      <TransportBar
        running={ui.running}
        simTime={ui.simTime}
        simBacklog={ui.simBacklog || 0}
        speed={ui.speed}
        analysisOpen={ui.analysisOpen}
        panelLeft={ui.panelLeft}
        panelRight={ui.panelRight}
        onTogglePlay={togglePlay}
        onReset={resetSim}
        onStepOnce={stepOnce}
        onToggleLeft={() => {
          setChatOpen(false);
          setUi((p) => ({
            ...p,
            panelLeft: !p.panelLeft,
            panelRight: false,
            analysisOpen: false,
          }));
        }}
        onToggleRight={() => {
          setChatOpen(false);
          setUi((p) => ({
            ...p,
            panelRight: !p.panelRight,
            panelLeft: false,
            analysisOpen: false,
          }));
        }}
        onToggleAnalysis={() => {
          const isCompact = typeof window !== 'undefined' && window.innerWidth < 1024;
          if (isCompact) setChatOpen(false);
          setUi((p) => ({
            ...p,
            analysisOpen: !p.analysisOpen,
            ...(isCompact ? { panelLeft: false, panelRight: false } : {}),
          }));
        }}
      />

      {/* Optional Multi-Screen Scientific Workspace (Lazy-Loaded; default 3D screen preserved) */}
      {ui.workspaceOpen && (
        <Suspense fallback={null}>
          <WorkspaceShell
            open={ui.workspaceOpen}
            onClose={() => setUi((p) => ({ ...p, workspaceOpen: false }))}
            sim={simRef.current}
            ui={ui}
            history={historyRef.current}
            events={eventLog}
            onClearEvents={() => setEventLog([])}
            onTogglePlay={togglePlay}
            onReset={resetSim}
            onStepOnce={stepOnce}
            onLoadPreset={loadPreset}
            onSetIntegrator={setIntegrator}
            onSetSpeed={setSpeed}
            onToggleFlag={toggleFlag}
            onRegisterControl={(api) => {
              workspaceBridgeRef.current = api;
            }}
          />
        </Suspense>
      )}

      {/* Standalone Project JARVIS Voice Control (persistent sibling, independent of ChatPanel) */}
      <StandaloneJarvisDock adapter={agentAdapterRef.current} />

      {/* AI Physics Chat Panel (Lazy-Loaded) */}
      {chatOpen && (
        <Suspense fallback={null}>
          <ChatPanel
            assistant={assistant}
            onClose={() => {
              setChatOpen(false);
              assistant.stopNarrate();
            }}
            onOpenApiKeyModal={() => setUi((p) => ({ ...p, apiKeyModalOpen: true }))}
            simState={simRef.current}
            telemetry={ui}
          />
        </Suspense>
      )}

      {/* Non-intercepting Project JARVIS Highlight Overlay */}
      {highlight && (
        <HighlightOverlay highlight={highlight} onClear={() => setHighlight(null)} />
      )}

      {/* Keyboard Shortcuts Cheat Sheet Modal */}
      {ui.helpOpen && (
        <ShortcutsModal onClose={() => setUi((p) => ({ ...p, helpOpen: false }))} />
      )}

      {/* Groq API Key Configuration Modal */}
      <ApiKeyModal
        isOpen={ui.apiKeyModalOpen}
        onClose={() => setUi((p) => ({ ...p, apiKeyModalOpen: false }))}
        onKeySaved={(k) => assistant.updateSessionKey(k, { persist: false })}
        currentModel={assistant.model}
        onModelChange={assistant.setModel}
      />
    </div>
  );
}
