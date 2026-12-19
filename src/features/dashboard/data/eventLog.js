/**
 * Structured real simulation event log (no fabricated logs).
 */

export function createEventRecord({
  severity = 'info',
  source = 'system',
  code = 'EVENT',
  message = '',
  simulationTime = 0,
} = {}) {
  return {
    id: `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    simulationTime: Number.isFinite(simulationTime) ? simulationTime : 0,
    severity,
    source,
    code,
    message,
  };
}
