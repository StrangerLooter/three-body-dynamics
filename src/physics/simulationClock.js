import { SOFTENING_SQ } from './vectorMath.js';
import { minPairDistance } from './conservation.js';
import { integrateStep, stepDoubling, computeNextAdaptiveDt } from './integrators.js';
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
      // Note: primary reference trajectory controls adaptive acceptance; chaos twin receives identical accepted steps.
      const { result, err } = stepDoubling(sim.state, sim.masses, sim.G, hAttempt, {
        softeningSq: softSq,
        atolPosition: sim.atolPosition ?? sim.tolerance,
        atolVelocity: sim.atolVelocity ?? sim.tolerance,
        rtol: sim.tolerance,
      });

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

      sim.state = result;
      sim.simTime += hAttempt;
      remaining -= hAttempt;
      if (!isTerminalPartial && (hAttempt >= sim.dt - 1e-12 || err < 0.5)) {
        sim.dt = computeNextAdaptiveDt(hAttempt, err, sim.dtMin, sim.dtMax);
      }

      if (sim.chaosOn && sysB) {
        sysB.state = integrateStep(sysB.state, sim.masses, sim.G, hAttempt, 'rk4', softSq);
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
      }
    }

    for (let i = 0; i < sim.state.vel.length; i++) {
      const spd = vLen(sim.state.vel[i]);
      if (spd > maxSubstepSpeed) maxSubstepSpeed = spd;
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
