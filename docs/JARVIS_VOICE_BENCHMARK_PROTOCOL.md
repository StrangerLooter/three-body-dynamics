# Project JARVIS Voice Benchmark Protocol

**Status:** Active protocol (Master Prompt XIX)  
**Scope:** Deterministic in-app command evaluation without claiming parity with external systems.

## 1. Command Categories Tested
- Simple playback & controls: `"Pause."`, `"Resume."`, `"Set speed to half."`, `"Switch to Yoshida fourth order."`, `"Load Figure Eight."`
- Read-only queries: `"What is the current energy error?"`
- Compound plans: `"Load Figure Eight, switch to Yoshida, open energy and phase-space panels, then run."`
- Corrections & safety: `"Actually, use RK4 instead."`, `"Stop."`, `"Undo that."`, high-risk reset confirmation gating.
- Adversarial / edge cases: ambiguous preset names, out-of-range inputs, stale callbacks after `stop()`, duplicate submissions.

## 2. Recorded Metrics
- Fast-path dispatch latency (`p50`, `p90`, `p95` via `runtime.getStatus().latencyStats`)
- Tool verification pass rate
- Unsafe mutation rate (target: `0`)
- Post-stop stale callback rejection (target: `100%`)
- Bundle size of lazy `ChatPanel-*.js` and entry `index-*.js`
