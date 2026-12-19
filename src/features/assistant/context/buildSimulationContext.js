/**
 * Dedicated simulation context builder & conservative context-window budgeter.
 */

import {
  SOFTENING_SQ,
  computeEnergy,
  computeMomentum,
  computeAngularMomentum,
  computeCOM,
  computePairDistances,
  computeSeparation,
  vLen,
} from '../../../physics/index.js';

export function buildSimulationContext(sim, sysB = null, { detail = 'compact' } = {}) {
  if (!sim || !sim.state || !sim.state.pos) return { text: '', meta: null };

  const softSq = sim.softeningSq ?? SOFTENING_SQ;
  const energy = computeEnergy(sim.state, sim.masses, sim.G, softSq);
  const p = computeMomentum(sim.state, sim.masses);
  const L = computeAngularMomentum(sim.state, sim.masses);
  const com = computeCOM(sim.state, sim.masses);
  const dist = computePairDistances(sim.state);

  const bodies = [0, 1, 2].map((i) => {
    const pos = sim.state.pos[i] || [0, 0, 0];
    const vel = sim.state.vel[i] || [0, 0, 0];
    const speed = vLen(vel);
    const m = sim.masses[i];
    const label = sim.bodyLabels?.[i] || `B${i + 1}`;
    return `${label}(m=${m.toFixed(2)}): r=[${pos.map((v) => v.toFixed(2)).join(',')}], v=[${vel.map((v) => v.toFixed(2)).join(',')}], spd=${speed.toFixed(2)}`;
  });

  let drift = '0%';
  if (typeof sim.initialEnergy === 'number' && !Number.isNaN(sim.initialEnergy)) {
    const deltaE = energy.total - sim.initialEnergy;
    const absE0 = Math.abs(sim.initialEnergy) || 1e-6;
    drift = `${((Math.abs(deltaE) / absE0) * 100).toFixed(3)}%`;
  }

  let chaos = '';
  if (sim.chaosOn && sysB && sysB.state) {
    const sep = computeSeparation(sim.state, sysB.state);
    chaos = ` | ChaosSep=${sep.toExponential(2)}`;
  }

  const units = sim.units || 'Normalized (G = 1, dimensionless)';
  const frame = sim.frame || 'Barycentric';
  const stepping = sim.adaptiveOn ? `Adaptive RK4 (dtMin=${sim.dtMin}, tol=${sim.tolerance})` : `Fixed dt=${sim.dt.toExponential(1)}`;

  const lines = [
    `[LIVE TELEMETRY t=${sim.simTime.toFixed(2)}s, ${sim.presetKey}, ${(sim.integrator || 'rk4').toUpperCase()}, ${stepping}, ${sim.running ? 'RUNNING' : 'PAUSED'}]`,
    `Units=${units} | Frame=${frame} | G=${sim.G} | softeningSq(eps^2)=${softSq}`,
    `Energy: Total Energy=${energy.total.toFixed(4)} (KE=${energy.KE.toFixed(4)}, PE=${energy.PE.toFixed(4)}, drift=${drift}) | |P|=${vLen(p).toFixed(4)} | |L|=${vLen(L).toFixed(4)}`,
    `Pairwise Distances: d12=${dist.pairs.d01.toFixed(3)}, d13=${dist.pairs.d02.toFixed(3)}, d23=${dist.pairs.d12.toFixed(3)}${chaos}`,
  ];

  if (detail === 'detailed') {
    lines.push(`COM=[${com.map((v) => v.toFixed(3)).join(', ')}]`);
    lines.push(...bodies);
    if (sim.numericalWarning) lines.push(`Active Warning: ${sim.numericalWarning}`);
  } else {
    lines.push(bodies.join(' | '));
  }

  return {
    text: lines.join('\n'),
    meta: {
      simTime: sim.simTime,
      presetKey: sim.presetKey,
      integrator: sim.integrator,
      units,
    },
  };
}

/**
 * Conservative context-window budgeting:
 * Always preserves the newest user message and fits as many recent complete turns
 * as possible within `maxChars` (~4 chars/token conservative budget).
 */
function compactHistoricalContent(content) {
  return content.replace(/(?:^\|.*\|\r?\n){4,}/gm, '[historical table compacted]\n');
}

export function applyContextBudget(messages = [], { maxMessages = 16, maxChars = 14000 } = {}) {
  const filtered = messages.filter(
    (m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim().length > 0
  );
  const clean = filtered.map((m, idx) => ({
    role: m.role,
    content: (idx < filtered.length - 2 ? compactHistoricalContent(m.content) : m.content).slice(0, 8000),
  }));

  if (clean.length === 0) return [];

  const selected = [];
  let usedChars = 0;

  for (let i = clean.length - 1; i >= 0; i--) {
    const msg = clean[i];
    const isNewest = i === clean.length - 1;
    const len = msg.content.length;
    if (!isNewest && (selected.length >= maxMessages || usedChars + len > maxChars)) {
      break;
    }
    selected.unshift(msg);
    usedChars += len;
  }

  return selected;
}
