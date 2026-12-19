import { advanceSimulationFrame } from '../physics/simulationClock.js';
import { detectPoincareCrossing } from '../physics/poincare.js';

let workerSim = null;
let workerSysB = null;
let currentEpoch = 0;

self.onmessage = (e) => {
  const { type, payload } = e.data || {};
  if (type === 'init' || type === 'setState') {
    currentEpoch = payload.epoch ?? currentEpoch + 1;
    workerSim = payload.sim;
    workerSysB = payload.sysB || null;
    self.postMessage({ type: 'ready', epoch: currentEpoch });
  } else if (type === 'step') {
    if (!workerSim || (payload.epoch != null && payload.epoch !== currentEpoch)) return;
    if (payload.overrides) {
      Object.assign(workerSim, payload.overrides);
    }
    let prevSubState = workerSim.state;
    const crossings = [];
    const res = advanceSimulationFrame(workerSim, {
      frameDt: payload.frameDt,
      sysB: workerSysB,
      onSubstep: () => {
        if (payload.poincareBodyIndex != null) {
          const hit = detectPoincareCrossing(prevSubState, workerSim.state, payload.poincareBodyIndex, workerSim.dt);
          if (hit) crossings.push(hit);
        }
        prevSubState = workerSim.state;
      },
    });
    self.postMessage({
      type: 'stepResult',
      epoch: currentEpoch,
      sim: workerSim,
      sysB: workerSysB,
      res,
      crossings,
    });
  }
};
