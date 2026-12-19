/**
 * Read-only dashboard data selector layer.
 * Reads live simulation state and history without mutating physics or duplicating truth.
 */

export function selectDashboardSnapshot({ sim, ui, history }) {
  const H = history || {};
  return {
    status: {
      running: Boolean(ui?.running),
      simTime: Number.isFinite(ui?.simTime) ? ui.simTime : 0,
      simBacklog: Number.isFinite(ui?.simBacklog) ? ui.simBacklog : 0,
      presetKey: ui?.presetKey || sim?.presetKey || 'custom',
      units: sim?.units || 'Normalized (G = 1)',
      frame: sim?.frame || 'Barycentric',
      integrator: ui?.integrator || sim?.integrator || 'rk4',
      adaptiveOn: Boolean(ui?.adaptiveOn),
      adaptiveMethod: ui?.adaptiveMethod || sim?.adaptiveMethod || 'dopri45',
      workerOn: Boolean(ui?.workerOn),
      dt: Number.isFinite(ui?.dt) ? ui.dt : sim?.dt || 0,
      fps: ui?.fps || 0,
      warning: ui?.warning || null,
    },
    telemetry: {
      energy: ui?.energy || { KE: 0, PE: 0, total: 0 },
      energyError: Number.isFinite(ui?.energyError) ? ui.energyError : 0,
      momentumMag: Number.isFinite(ui?.momentumMag) ? ui.momentumMag : 0,
      angMomentumMag: Number.isFinite(ui?.angMomentumMag) ? ui.angMomentumMag : 0,
      minDist: Number.isFinite(ui?.minDist) ? ui.minDist : 0,
      maxDist: Number.isFinite(ui?.maxDist) ? ui.maxDist : 0,
      pairDist: ui?.pairDist || { d01: 0, d02: 0, d12: 0 },
      com: ui?.com || [0, 0, 0],
      jacobi: ui?.jacobi || null,
      masses: ui?.masses || sim?.masses || [1, 1, 1],
      selected: ui?.selected ?? 0,
      bodyData: ui?.bodyData || null,
      chaosOn: Boolean(ui?.chaosOn),
      chaosSep: ui?.chaosSep ?? 0,
      chaosLyap: ui?.chaosLyap ?? 0,
    },
    history: {
      t: H.t || [],
      KE: H.KE || [],
      PE: H.PE || [],
      Etot: H.Etot || [],
      err: H.err || [],
      momMag: H.momMag || [],
      angMag: H.angMag || [],
      d01: H.d01 || [],
      d02: H.d02 || [],
      d12: H.d12 || [],
      chaosT: H.chaosT || [],
      sep: H.sep || [],
      poincareX: H.poincareX || [],
      poincareVx: H.poincareVx || [],
    },
  };
}
