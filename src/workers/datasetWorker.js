/**
 * Dedicated ES Web Worker for Reproducible Dataset Generation.
 * Keeps batch trajectory integration off the Three.js render thread.
 *
 * Inbound messages:
 * - `{ type: 'generate', jobId, payload }` -> generates dataset or single trajectory
 * - `{ type: 'cancel', jobId }` -> aborts an active job via AbortController
 * - `{ type: 'dispose' }` -> aborts all active jobs and clears references
 *
 * Outbound messages:
 * - `{ type: 'progress', jobId, progress }`
 * - `{ type: 'result', jobId, mode, data }`
 * - `{ type: 'cancelled', jobId, mode, data }`
 * - `{ type: 'error', jobId, error }`
 */

import { generateDataset, generateTrajectory } from '../features/experiments/services/datasetGenerator.js';

const activeJobs = new Map();

function abortAll() {
  for (const controller of activeJobs.values()) {
    controller.abort();
  }
  activeJobs.clear();
}

self.onmessage = async (event) => {
  const { type, jobId, payload } = event.data || {};

  if (type === 'cancel') {
    const controller = activeJobs.get(jobId);
    if (controller) {
      controller.abort();
      activeJobs.delete(jobId);
    }
    return;
  }

  if (type === 'dispose') {
    abortAll();
    return;
  }

  if (type !== 'generate') {
    self.postMessage({
      type: 'error',
      jobId: jobId ?? null,
      error: `Unsupported datasetWorker message type: "${String(type)}"`,
    });
    return;
  }

  const effectiveJobId = jobId ?? `job_${Date.now()}`;
  if (activeJobs.has(effectiveJobId)) {
    activeJobs.get(effectiveJobId).abort();
  }
  const controller = new AbortController();
  activeJobs.set(effectiveJobId, controller);

  try {
    const mode = payload?.mode === 'trajectory' ? 'trajectory' : 'dataset';
    const onProgress = (progress) => {
      if (controller.signal.aborted) return;
      self.postMessage({ type: 'progress', jobId: effectiveJobId, progress });
    };

    if (mode === 'trajectory') {
      const trajectory = generateTrajectory(payload?.spec || {}, {
        signal: controller.signal,
        onProgress,
      });
      const wasCancelled =
        controller.signal.aborted || trajectory.terminationReason === 'cancelled';
      self.postMessage({
        type: wasCancelled ? 'cancelled' : 'result',
        jobId: effectiveJobId,
        mode,
        data: trajectory,
      });
    } else {
      const dataset = await generateDataset({
        ...(payload?.options || {}),
        signal: controller.signal,
        onProgress,
      });
      const wasCancelled = controller.signal.aborted || dataset.manifest.cancelled;
      self.postMessage({
        type: wasCancelled ? 'cancelled' : 'result',
        jobId: effectiveJobId,
        mode,
        data: dataset,
      });
    }
  } catch (err) {
    self.postMessage({
      type: 'error',
      jobId: effectiveJobId,
      error: err?.message || 'Dataset generation failed',
    });
  } finally {
    if (activeJobs.get(effectiveJobId) === controller) {
      activeJobs.delete(effectiveJobId);
    }
  }
};
