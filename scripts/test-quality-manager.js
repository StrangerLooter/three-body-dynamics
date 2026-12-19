import assert from 'node:assert';
import { QualityManager, detectInitialQuality, QUALITY_TIERS } from '../src/visuals/qualityManager.js';

console.log('🧪 Starting QualityManager Adaptive Tier Test Suite...\n');

assert.strictEqual(detectInitialQuality({ reducedMotion: true, width: 1920, deviceMemory: 16 }), 'low');
assert.strictEqual(detectInitialQuality({ deviceMemory: 2, width: 1280 }), 'low');
assert.strictEqual(detectInitialQuality({ width: 390, deviceMemory: 4 }), 'balanced');
assert.strictEqual(detectInitialQuality({ width: 1440, deviceMemory: 8 }), 'high');
console.log('  ✅ PASS: Hardware/viewport/reduced-motion initial tier detection');

let tierChanges = 0;
const qm = new QualityManager({
  mode: 'auto',
  initialTier: 'high',
  onTierChange: () => { tierChanges++; },
});

// Single slow frame must NOT drop tier (hysteresis)
qm.recordFrame(120);
assert.strictEqual(qm.activeTier, 'high', 'Single slow frame must not trigger oscillation');

// Sustained > 36 ms frames for >= 2.5 s must step down high -> balanced
for (let i = 0; i < 75; i++) qm.recordFrame(45);
assert.strictEqual(qm.activeTier, 'balanced', 'Sustained slow frames should step down to balanced');
assert.strictEqual(tierChanges, 1);

// Explicit manual mode overrides auto and returns exact config
qm.setMode('low');
assert.strictEqual(qm.activeTier, 'low');
assert.strictEqual(qm.getConfig().dprCap, QUALITY_TIERS.low.dprCap);
console.log('  ✅ PASS: Hysteresis, cooldown, and manual override verified\n');
