# Validation Protocol

Run all automated suites and the production build before merging:

```bash
npm test
npm run build
```

## Suites Executed by `npm test`
1. `scripts/test-physics-integrity.js`: Vector math, potential-gradient finite difference, Newton's 3rd law, momentum/angular momentum conservation, RK4/Euler convergence rates, Verlet reversibility, Figure-8 planarity/recurrence, adaptive step-doubling validation, exact-overlap `PhysicsSingularityError`, CR3BP solver metadata, and dimensionless 6N chaos scaling.
2. `scripts/test-independent-benchmarks.js`: Two-body circular & eccentric Kepler analytical references (Newton-Raphson on $M = E - e\sin E$), Verlet 2nd-order convergence, long-duration Verlet vs RK4 energy behavior, Figure-8 timestep refinement, and translation/rotation/Galilean-boost/permutation invariance.
3. `scripts/test-simulation-clock.js`: Exact simulation-time accounting, substep-budget backlog preservation/draining, pause/resume, adaptive failure backlog preservation, separate pos/vel tolerances, terminal partial steps, and twin step synchronization.
4. `scripts/test-ai-service.js`: `<think>` tag stripping, system prompts, telemetry snapshot formatting, NLP simulation commands, and truthful BYOK status.
5. `scripts/test-export-service.js`: Empty history export, CSV alignment, non-finite handling, versioned experiment JSON round-trip (`schemaVersion: 1.0.0`), and legacy history-only compatibility.
