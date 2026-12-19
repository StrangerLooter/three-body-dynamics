import { SOFTENING_SQ } from './vectorMath.js';
import { minPairDistance } from './conservation.js';
import { integrateStep, stepDoubling, stepDOPRI45, computeNextAdaptiveDt } from './integrators.js';
import { renormalizeTwinState } from './chaos.js';
import { vLen } from './vectorMath.js';

export const MAX_WALL_FRAME_DT = 0.05; // Deliberate wall-clock frame cap (prevents huge bursts after stalls)
export const DEFAULT_MAX_SUBSTEPS = 400; // Per-frame computation cap; unprocessed backlog is preserved

/**
 * Advance simulation state by up to `frameDt * sim.speed` simulated time,
 * preserving any unprocessed simulation-time backlog in `sim.simAccum`
 * when `maxSubsteps` is reached (never silently discarding physical time).
 */
export function advanceSimulationFrame(
  sim,
  {
    frameDt,
    sysB = null,
    maxSubsteps = DEFAULT_MAX_SUBSTEPS,
    onSubstep = null,
    collisionRadius = null,
    escapeRadius = null,
    onCollisionEvent = null,
    onEscapeEvent = null,
  } = {}
) {
  if (!sim || !sim.running) {
    return { substeps: 0, maxSubstepSpeed: 0, adaptiveFailure: false, backlog: sim?.simAccum || 0 };
  }

  const clampedWallDt = Math.max(0, Math.min(frameDt, MAX_WALL_FRAME_DT));
  const softSq = sim.softeningSq ?? SOFTENING_SQ;

  // Add requested simulated time to backlog without clamping/discarding
  sim.simAccum = (sim.simAccum || 0) + clampedWallDt * sim.speed;
  let remaining = sim.simAccum;
  let substeps = 0;
  let maxSubstepSpeed = 0;
  let adaptiveFailure = false;
  let singularityError = null;

  try {
    while (remaining > 1e-12 && substeps < maxSubsteps) {
    substeps++;

    if (sim.adaptiveOn) {
      const hAttempt = Math.min(sim.dt, remaining);
      const isTerminalPartial = remaining < sim.dtMin - 1e-12;
      const tolOpts = {
        softeningSq: softSq,
        atolPosition: sim.atolPosition ?? sim.tolerance,
        atolVelocity: sim.atolVelocity ?? sim.tolerance,
        rtol: sim.tolerance,
      };
      const adaptiveFn = sim.adaptiveMethod === 'dopri45' ? stepDOPRI45 : stepDoubling;
      const primaryStep = adaptiveFn(sim.state, sim.masses, sim.G, hAttempt, tolOpts);
      const twinStep =
        sim.chaosOn && sysB
          ? adaptiveFn(sysB.state, sim.masses, sim.G, hAttempt, tolOpts)
          : null;
      const err = twinStep ? Math.max(primaryStep.err, twinStep.err) : primaryStep.err;

      if (!Number.isFinite(err) || err > 1.0) {
        if (!isTerminalPartial && hAttempt > sim.dtMin + 1e-12) {
          sim.dt = Math.max(sim.dtMin, computeNextAdaptiveDt(hAttempt, err, sim.dtMin, sim.dtMax));
          sim.adaptiveRejections = (sim.adaptiveRejections || 0) + 1;
          continue;
        } else {
          // Preserve pending time in sim.simAccum on adaptive failure; do not mutate state/time
          sim.running = false;
          sim.numericalWarning = isTerminalPartial
            ? 'ADAPTIVE TERMINAL STEP EXCEEDED TOLERANCE — paused.'
            : 'ADAPTIVE TOLERANCE NOT MET AT DT_MIN — paused.';
          adaptiveFailure = true;
          break;
        }
      }

      sim.state = primaryStep.result;
      sim.simTime += hAttempt;
      remaining -= hAttempt;
      if (!isTerminalPartial && (hAttempt >= sim.dt - 1e-12 || err < 0.5)) {
        sim.dt = computeNextAdaptiveDt(hAttempt, err, sim.dtMin, sim.dtMax);
      }

      if (sim.chaosOn && sysB && twinStep) {
        sysB.state = twinStep.result;
        sim.chaosRenormAccum = (sim.chaosRenormAccum || 0) + hAttempt;
        const renormInterval = sim.chaosRenormInterval || 0.25;
        if (sim.chaosRenormAccum >= renormInterval) {
          const renorm = renormalizeTwinState(sim.state, sysB.state, sim.epsilon || 1e-6, { LStar: 1, TStar: 1 });
          sysB.state = renorm.stateB;
          sim.chaosLogAccum = (sim.chaosLogAccum || 0) + renorm.logFactor;
          sim.chaosRenormCount = (sim.chaosRenormCount || 0) + 1;
          sim.chaosRenormAccum = 0;
        }
      }
    } else {
      const minD = minPairDistance(sim.state);
      const closeFactor = minD < 0.08 ? Math.max(0.05, minD / 0.08) : 1;
      const h = Math.min(sim.dt * closeFactor, remaining);
      sim.state = integrateStep(sim.state, sim.masses, sim.G, h, sim.integrator, softSq);
      sim.simTime += h;
      remaining -= h;

      if (sim.chaosOn && sysB) {
        sysB.state = integrateStep(sysB.state, sim.masses, sim.G, h, sim.integrator, softSq);
        sim.chaosRenormAccum = (sim.chaosRenormAccum || 0) + h;
        const renormInterval = sim.chaosRenormInterval || 0.25;
        if (sim.chaosRenormAccum >= renormInterval) {
          const renorm = renormalizeTwinState(sim.state, sysB.state, sim.epsilon || 1e-6, { LStar: 1, TStar: 1 });
          sysB.state = renorm.stateB;
          sim.chaosLogAccum = (sim.chaosLogAccum || 0) + renorm.logFactor;
          sim.chaosRenormCount = (sim.chaosRenormCount || 0) + 1;
          sim.chaosRenormAccum = 0;
        }
      }
    }

    for (let i = 0; i < sim.state.vel.length; i++) {
      const p = sim.state.pos[i];
      const v = sim.state.vel[i];
      if (!p.every(Number.isFinite) || !v.every(Number.isFinite)) {
        sim.running = false;
        sim.numericalWarning = `NON-FINITE STATE DETECTED on Body ${i + 1} at t=${sim.simTime.toFixed(3)} — paused.`;
        adaptiveFailure = true;
        break;
      }
      const spd = vLen(v);
      if (spd > maxSubstepSpeed) maxSubstepSpeed = spd;
      if (escapeRadius != null && vLen(p) > escapeRadius) {
        onEscapeEvent?.(i, sim.simTime);
      }
    }

    if (adaptiveFailure) break;

    if (collisionRadius != null && sim.state.pos.length >= 2) {
      for (let i = 0; i < sim.state.pos.length; i++) {
        for (let j = i + 1; j < sim.state.pos.length; j++) {
          const pi = sim.state.pos[i];
          const pj = sim.state.pos[j];
          const dx = pj[0] - pi[0];
          const dy = pj[1] - pi[1];
          const dz = pj[2] - pi[2];
          if (Math.sqrt(dx * dx + dy * dy + dz * dz) < collisionRadius) {
            onCollisionEvent?.([i, j], sim.simTime);
          }
        }
      }
    }

    onSubstep?.();
    }
  } catch (err) {
    if (err?.code === 'PHYSICS_SINGULARITY') {
      sim.running = false;
      sim.numericalWarning = err.message;
      singularityError = err;
      adaptiveFailure = true;
    } else {
      throw err;
    }
  }

  // Preserve exact unprocessed remainder in simAccum (no silent clamping/discarding)
  sim.simAccum = Math.max(0, remaining);
  sim.stepBudgetWarning =
    substeps >= maxSubsteps && sim.simAccum > 1e-9
      ? `STEP BUDGET REACHED (${maxSubsteps}/frame) — ${sim.simAccum.toFixed(3)}s backlog queued.`
      : null;

  return {
    substeps,
    maxSubstepSpeed,
    adaptiveFailure,
    singularityError,
    backlog: sim.simAccum,
  };
}
