# Quantum Research Lab Guide (Phase 5)

**Module:** `src/features/quantum-lab/`  
**Method Label:** `quantum-simulation` (strictly classical CPU statevector simulation)  
**Dependencies:** Zero external packages (`qiskit`, `pennylane`, `three`, and `katex` are **not** used)

> **Zero Quantum Advantage Statement**  
> Everything in `src/features/quantum-lab/` is an **exact classical statevector simulation** of 1–4 qubits ($2^1 = 2$ to $2^4 = 16$ complex amplitudes).  
> - **Quantum hardware executed?** **No** (`hardwareExecuted: false`).  
> - **Quantum advantage demonstrated?** **No** (`quantumAdvantageClaimed: false`).  
> - Classical exhaustive search over $2^n \le 16$ states is trivially faster and exact.

---

## 1. Terminology & Method Badges

To prevent scientific or marketing ambiguity, every output distinguishes:

| Label | Meaning | Used in this repo? |
|---|---|---|
| `reference-numerical` | Classical Newtonian ODE solver (`rk4`, `dopri45`, `verlet`, `yoshida4`) | Yes (authoritative physics) |
| `classical-exhaustive` | Direct brute-force evaluation of all $2^n$ discrete states | Yes (baseline in QAOA demo) |
| `quantum-simulation` | Exact linear-algebra simulation of a quantum circuit on classical CPU | Yes (`src/features/quantum-lab/`) |
| `quantum-inspired` | Classical heuristic inspired by quantum math without claiming quantum speedup | Terminology only |
| `quantum-hardware` | Execution on physical QPUs (with noise, decoherence, queue limits) | **Never** in this repo |

---

## 2. Exact Simulation Scope & Conventions

- **Qubit Cap:** `1 <= numQubits <= 4` (`MIN_QUBITS = 1`, `MAX_QUBITS = 4`).
- **Bit Ordering:** **Big-endian** textbook ket notation `|q0 q1 ... q_{n-1}>` (`q0` is the MSB).
- **Allowlisted Gates:** `H`, `X`, `Y`, `Z`, `RX(θ)`, `RY(θ)`, `RZ(θ)`, `CNOT(control, target)`.
- **Schema Validation:** Rejects non-integer qubit counts, out-of-range indices, `control === target`, non-finite angles, `> 256` gates, `> 100,000` shots, and prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
- **Unitarity & Norm Preservation:** Every circuit checks `|‖ψ‖ - 1| <= 1e-10` and reports `unitarityOk`, `norm`, and `normError`. `verifyGateUnitarity()` explicitly checks $U^\dagger U = I$.
- **Deterministic Sampling:** Shot sampling uses `createSeededRNG(seed)` from `src/physics/prng.js` so runs are 100% reproducible.

---

## 3. Circuit Visualizer Descriptor (`circuitVisualizer.js`)

`buildCircuitDescriptor(circuit)` produces:
- ASAP-scheduled layer `grid` (rows = qubits, columns = layers)
- Structured `gateTable` JSON array
- Compact `ascii` wire diagram for logs, tests, and documentation

Example 2-qubit Bell state `H(0) -> CNOT(0, 1)`:
```text
q0: ─H───●───
q1: ─────⊕───
```

---

## 4. Scoped Orbital QAOA-Inspired Demo (`orbitalQaoaDemo.js`)

- Evaluates a tiny **2- or 3-qubit** ($2^n \in \{4, 8\}$ states) discrete velocity-scale orbital-energy residual problem built directly using `computeEnergy()` from `src/physics/conservation.js`.
- Compiles the diagonal cost unitary $e^{-i \gamma C(x)}$ **exactly** into `{RZ, CNOT}` gates using the Walsh–Hadamard Pauli-$Z$ expansion — no black-box phase oracle shortcuts.
- Compares:
  1. `classical-exhaustive`: evaluates all $2^n$ states exactly.
  2. `quantum-simulation`: bounded deterministic grid search (`layers` 1–3, `maxIterations <= 64`) reporting `expectedCost`, `optimalStateProbability`, `bestSampledBitstring`, `optimalityGap`, and `unitarityOk`.

---

## 5. Limitations

1. **Toy Problem Scale:** 4–8 discrete states provide zero computational advantage over classical lookup.
2. **Noise-Free Idealized Model:** Does not simulate decoherence, gate errors, readout errors, or hardware qubit connectivity.
3. **No Continuous Gravitational Quantum Solver:** This module does **not** solve the continuous three-body ODE on a quantum computer.
4. **No Heavy SDKs:** Runs purely in browser/Node JavaScript without Qiskit, PennyLane, or cloud API tokens.

