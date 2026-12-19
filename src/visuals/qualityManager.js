/**
 * Device-aware adaptive quality manager with hysteresis and cooldowns.
 * Never alters physics state, integrators, units, or numerical tolerances.
 */

export const QUALITY_TIERS = {
  low: {
    key: 'low',
    dprCap: 1.0,
    starRatio: 0.35,
    spaceGridQuality: 'low',
    trailStride: 2,
  },
  balanced: {
    key: 'balanced',
    dprCap: 1.5,
    starRatio: 0.7,
    spaceGridQuality: 'medium',
    trailStride: 1,
  },
  high: {
    key: 'high',
    dprCap: 2.0,
    starRatio: 1.0,
    spaceGridQuality: 'high',
    trailStride: 1,
  },
};

const TIER_ORDER = ['low', 'balanced', 'high'];

/**
 * Select a conservative initial quality tier from hardware hints & viewport size.
 */
export function detectInitialQuality({
  width = typeof window !== 'undefined' ? window.innerWidth : 1280,
  deviceMemory = typeof navigator !== 'undefined' ? navigator.deviceMemory : undefined,
  hardwareConcurrency = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined,
  reducedMotion = typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false,
} = {}) {
  if (reducedMotion) return 'low';
  if (typeof deviceMemory === 'number' && deviceMemory <= 2) return 'low';
  if (typeof hardwareConcurrency === 'number' && hardwareConcurrency <= 2) return 'low';
  if (width < 768) return 'balanced';
  if (typeof deviceMemory === 'number' && deviceMemory >= 8 && width >= 1280) return 'high';
  return 'balanced';
}

/**
 * Adaptive quality controller with rolling frame-time window and hysteresis.
 */
export class QualityManager {
  constructor({ mode = 'auto', initialTier = detectInitialQuality(), onTierChange = null } = {}) {
    this.mode = mode === 'auto' || QUALITY_TIERS[mode] ? mode : 'auto';
    this.activeTier = this.mode === 'auto' ? (QUALITY_TIERS[initialTier] ? initialTier : 'balanced') : this.mode;
    this.onTierChange = onTierChange;
    this.samples = [];
    this.maxSamples = 30;
    this.slowAccumMs = 0;
    this.fastAccumMs = 0;
    this.cooldownMs = 0;
  }

  getConfig() {
    return QUALITY_TIERS[this.activeTier] || QUALITY_TIERS.balanced;
  }

  setMode(nextMode) {
    if (nextMode !== 'auto' && !QUALITY_TIERS[nextMode]) return;
    this.mode = nextMode;
    this.samples.length = 0;
    this.slowAccumMs = 0;
    this.fastAccumMs = 0;
    this.cooldownMs = 0;

    const target = nextMode === 'auto' ? detectInitialQuality() : nextMode;
    if (target !== this.activeTier) {
      this.activeTier = target;
      this.onTierChange?.(this.activeTier, this.getConfig());
    }
  }

  /**
   * Record one rendered frame delta (ms). Only adapts when mode === 'auto'.
   */
  recordFrame(frameMs) {
    if (this.mode !== 'auto' || !Number.isFinite(frameMs) || frameMs <= 0) return;

    this.samples.push(frameMs);
    if (this.samples.length > this.maxSamples) this.samples.shift();

    if (this.cooldownMs > 0) {
      this.cooldownMs = Math.max(0, this.cooldownMs - frameMs);
      return;
    }

    if (this.samples.length < 15) return;
    const avgMs = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    const idx = TIER_ORDER.indexOf(this.activeTier);

    // Step down after sustained frame times > 36 ms (~28 FPS) for >= 2.5 s
    if (avgMs > 36 && idx > 0) {
      this.slowAccumMs += frameMs;
      this.fastAccumMs = 0;
      if (this.slowAccumMs >= 2500) {
        this.activeTier = TIER_ORDER[idx - 1];
        this.slowAccumMs = 0;
        this.cooldownMs = 5000;
        this.samples.length = 0;
        this.onTierChange?.(this.activeTier, this.getConfig());
      }
    } else if (avgMs < 18 && idx < TIER_ORDER.length - 1) {
      // Step up only after sustained smooth performance (< 18 ms) for >= 6 s
      this.fastAccumMs += frameMs;
      this.slowAccumMs = 0;
      if (this.fastAccumMs >= 6000) {
        this.activeTier = TIER_ORDER[idx + 1];
        this.fastAccumMs = 0;
        this.cooldownMs = 5000;
        this.samples.length = 0;
        this.onTierChange?.(this.activeTier, this.getConfig());
      }
    } else {
      this.slowAccumMs = 0;
      this.fastAccumMs = 0;
    }
  }
}
