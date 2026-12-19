/**
 * Exact Pure-JS Local Quantum Statevector Simulator (1–4 Qubits)
 *
 * Zero dependencies (zero `three`, `katex`, `qiskit`, `pennylane`).
 * Uses deterministic seeded sampling via `createSeededRNG` from `src/physics/prng.js`.
 *
 * Scientific honesty:
 * - ALWAYS tags every result with `methodLabel: 'quantum-simulation'`.
 * - NEVER claims `'quantum-hardware'` execution or quantum advantage.
 * - Strictly capped to 1–4 qubits (statevector size 2..16).
 *
 * Bit ordering convention: big-endian `|q0 q1 ... q_{n-1}>`
 *   qubit 0 is the most significant bit (MSB), qubit `n-1` is the LSB.
 */

import { createSeededRNG } from '../../physics/prng.js';

export const QUANTUM_SCHEMA_VERSION = '1.0.0';
export const QUANTUM_METHOD_LABEL = 'quantum-simulation';
export const BIT_ORDERING = 'big-endian (|q0 q1 ... q_{n-1}>)';
export const MIN_QUBITS = 1;
export const MAX_QUBITS = 4;
export const MAX_GATES = 256;
export const MAX_SHOTS = 100000;
export const UNITARITY_TOL = 1e-10;

export const SUPPORTED_GATES = Object.freeze(['H', 'X', 'Y', 'Z', 'RX', 'RY', 'RZ', 'CNOT']);
export const ROTATION_GATES = Object.freeze(['RX', 'RY', 'RZ']);

export const QUANTUM_CAVEAT =
  'Exact classical statevector simulation of 1–4 qubits on CPU (methodLabel: quantum-simulation). ' +
  'No quantum hardware is used and ZERO quantum advantage is claimed; strictly for educational and small-scale research prototyping.';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const INV_SQRT2 = 1 / Math.sqrt(2);

function checkForbiddenKeys(value, seen = new Set()) {
  if (value === null || typeof value !== 'object') return null;
  if (seen.has(value)) return 'circular reference';
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = checkForbiddenKeys(item, seen);
      if (hit) return hit;
    }
    seen.delete(value);
    return null;
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) return `forbidden key "${key}"`;
    const hit = checkForbiddenKeys(value[key], seen);
    if (hit) return hit;
  }
  seen.delete(value);
  return null;
}

/**
 * Strictly validate a circuit definition against the 1–4 qubit allowlist schema.
 */
export function validateCircuitSchema(circuit) {
  const errors = [];
  const forbidden = checkForbiddenKeys(circuit);
  if (forbidden) {
    return { ok: false, errors: [`Security violation: ${forbidden}`] };
  }
  if (!circuit || typeof circuit !== 'object' || Array.isArray(circuit)) {
    return { ok: false, errors: ['circuit must be a plain object'] };
  }
  const { numQubits, gates } = circuit;
  if (!Number.isInteger(numQubits) || numQubits < MIN_QUBITS || numQubits > MAX_QUBITS) {
    errors.push(`numQubits must be an integer in [${MIN_QUBITS}, ${MAX_QUBITS}]`);
  }
  if (!Array.isArray(gates)) {
    errors.push('gates must be an array');
    return { ok: false, errors };
  }
  if (gates.length > MAX_GATES) {
    errors.push(`gate count ${gates.length} exceeds limit ${MAX_GATES}`);
  }
  const validN = Number.isInteger(numQubits) && numQubits >= MIN_QUBITS && numQubits <= MAX_QUBITS;

  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const p = `gates[${i}]`;
    if (!g || typeof g !== 'object' || Array.isArray(g)) {
      errors.push(`${p}: must be an object`);
      continue;
    }
    if (!SUPPORTED_GATES.includes(g.gate)) {
      errors.push(`${p}.gate: "${String(g.gate)}" not in [${SUPPORTED_GATES.join(', ')}]`);
      continue;
    }
    if (!Number.isInteger(g.target) || (validN && (g.target < 0 || g.target >= numQubits))) {
      errors.push(`${p}.target: must be an integer in [0, ${validN ? numQubits - 1 : MAX_QUBITS - 1}]`);
    }
    if (g.gate === 'CNOT') {
      if (!Number.isInteger(g.control) || (validN && (g.control < 0 || g.control >= numQubits))) {
        errors.push(`${p}.control: must be an integer in [0, ${validN ? numQubits - 1 : MAX_QUBITS - 1}]`);
      } else if (g.control === g.target) {
        errors.push(`${p}: CNOT control and target must be distinct qubits`);
      }
    }
    if (ROTATION_GATES.includes(g.gate)) {
      if (typeof g.angle !== 'number' || !Number.isFinite(g.angle)) {
        errors.push(`${p}.angle: ${g.gate} requires a finite real angle in radians`);
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Return the exact 2x2 unitary matrix `[[a, b], [c, d]]` for any supported single-qubit gate.
 */
export function getSingleQubitMatrix(gateName, angle = 0) {
  switch (gateName) {
    case 'H':
      return [
        [{ re: INV_SQRT2, im: 0 }, { re: INV_SQRT2, im: 0 }],
        [{ re: INV_SQRT2, im: 0 }, { re: -INV_SQRT2, im: 0 }],
      ];
    case 'X':
      return [
        [{ re: 0, im: 0 }, { re: 1, im: 0 }],
        [{ re: 1, im: 0 }, { re: 0, im: 0 }],
      ];
    case 'Y':
      return [
        [{ re: 0, im: 0 }, { re: 0, im: -1 }],
        [{ re: 0, im: 1 }, { re: 0, im: 0 }],
      ];
    case 'Z':
      return [
        [{ re: 1, im: 0 }, { re: 0, im: 0 }],
        [{ re: 0, im: 0 }, { re: -1, im: 0 }],
      ];
    case 'RX': {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [{ re: c, im: 0 }, { re: 0, im: -s }],
        [{ re: 0, im: -s }, { re: c, im: 0 }],
      ];
    }
    case 'RY': {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [{ re: c, im: 0 }, { re: -s, im: 0 }],
        [{ re: s, im: 0 }, { re: c, im: 0 }],
      ];
    }
    case 'RZ': {
      const c = Math.cos(angle / 2);
      const s = Math.sin(angle / 2);
      return [
        [{ re: c, im: -s }, { re: 0, im: 0 }],
        [{ re: 0, im: 0 }, { re: c, im: s }],
      ];
    }
    default:
      throw new Error(`Unsupported single-qubit gate: ${String(gateName)}`);
  }
}

/**
 * Numerically verify U† U = I for any single-qubit gate or CNOT.
 */
export function verifyGateUnitarity(gateName, angle = 0, tol = UNITARITY_TOL) {
  if (gateName === 'CNOT') {
    // Exercise actual applyCNOT implementation on all 4 computational basis states
    // for both (control=0, target=1) and (control=1, target=0) and verify U† U = I_4.
    let maxDev = 0;
    for (const [ctrl, tgt] of [[0, 1], [1, 0]]) {
      const colsRe = [];
      const colsIm = [];
      for (let basis = 0; basis < 4; basis++) {
        const re = new Float64Array(4);
        const im = new Float64Array(4);
        re[basis] = 1;
        applyCNOT(re, im, 2, ctrl, tgt);
        colsRe.push(re);
        colsIm.push(im);
      }
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          let sumRe = 0;
          let sumIm = 0;
          for (let k = 0; k < 4; k++) {
            const ar = colsRe[r][k];
            const ai = -colsIm[r][k];
            const br = colsRe[c][k];
            const bi = colsIm[c][k];
            sumRe += ar * br - ai * bi;
            sumIm += ar * bi + ai * br;
          }
          const targetRe = r === c ? 1 : 0;
          const dev = Math.hypot(sumRe - targetRe, sumIm);
          if (dev > maxDev) maxDev = dev;
        }
      }
    }
    return { gate: 'CNOT', ok: maxDev <= tol, maxDeviation: maxDev };
  }
  if (ROTATION_GATES.includes(gateName) && !Number.isFinite(angle)) {
    return { gate: gateName, ok: false, maxDeviation: Infinity };
  }
  const U = getSingleQubitMatrix(gateName, angle);
  let maxDev = 0;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 2; c++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let k = 0; k < 2; k++) {
        // conj(U[k][r]) * U[k][c]
        const ar = U[k][r].re;
        const ai = -U[k][r].im;
        const br = U[k][c].re;
        const bi = U[k][c].im;
        sumRe += ar * br - ai * bi;
        sumIm += ar * bi + ai * br;
      }
      const targetRe = r === c ? 1 : 0;
      const dev = Math.hypot(sumRe - targetRe, sumIm);
      if (dev > maxDev) maxDev = dev;
    }
  }
  return { gate: gateName, ok: maxDev <= tol, maxDeviation: maxDev };
}

function applySingleQubitGate(re, im, numQubits, target, matrix) {
  const dim = 1 << numQubits;
  const bit = 1 << (numQubits - 1 - target);
  const m00r = matrix[0][0].re, m00i = matrix[0][0].im;
  const m01r = matrix[0][1].re, m01i = matrix[0][1].im;
  const m10r = matrix[1][0].re, m10i = matrix[1][0].im;
  const m11r = matrix[1][1].re, m11i = matrix[1][1].im;

  for (let i = 0; i < dim; i++) {
    if ((i & bit) !== 0) continue;
    const j = i | bit;
    const a0r = re[i], a0i = im[i];
    const a1r = re[j], a1i = im[j];

    re[i] = (m00r * a0r - m00i * a0i) + (m01r * a1r - m01i * a1i);
    im[i] = (m00r * a0i + m00i * a0r) + (m01r * a1i + m01i * a1r);
    re[j] = (m10r * a0r - m10i * a0i) + (m11r * a1r - m11i * a1i);
    im[j] = (m10r * a0i + m10i * a0r) + (m11r * a1i + m11i * a1r);
  }
}

function applyCNOT(re, im, numQubits, control, target) {
  const dim = 1 << numQubits;
  const ctrlBit = 1 << (numQubits - 1 - control);
  const tgtBit = 1 << (numQubits - 1 - target);

  for (let i = 0; i < dim; i++) {
    if ((i & ctrlBit) === 0) continue;
    if ((i & tgtBit) !== 0) continue;
    const j = i | tgtBit;
    const tr = re[i], ti = im[i];
    re[i] = re[j];
    im[i] = im[j];
    re[j] = tr;
    im[j] = ti;
  }
}

export function computeStateNorm(re, im) {
  let sumSq = 0;
  for (let i = 0; i < re.length; i++) {
    sumSq += re[i] * re[i] + im[i] * im[i];
  }
  return Math.sqrt(sumSq);
}

export function formatBasisLabel(index, numQubits) {
  return index.toString(2).padStart(numQubits, '0');
}

function sampleProbabilities(probabilities, basisLabels, shots, seed) {
  const counts = {};
  if (shots <= 0) return counts;
  const rng = createSeededRNG(seed);
  const cdf = new Float64Array(probabilities.length);
  let acc = 0;
  for (let i = 0; i < probabilities.length; i++) {
    acc += probabilities[i];
    cdf[i] = acc;
  }
  const totalProb = acc > 0 ? acc : 1;

  for (let s = 0; s < shots; s++) {
    const r = rng() * totalProb;
    let idx = probabilities.length - 1;
    for (let i = 0; i < cdf.length; i++) {
      if (r <= cdf[i]) {
        idx = i;
        break;
      }
    }
    const label = basisLabels[idx];
    counts[label] = (counts[label] || 0) + 1;
  }
  return counts;
}

function computeCircuitDepth(numQubits, gates) {
  const qubitLayer = new Array(numQubits).fill(0);
  let depth = 0;
  for (const g of gates) {
    if (g.gate === 'CNOT') {
      const lo = Math.min(g.control, g.target);
      const hi = Math.max(g.control, g.target);
      let maxL = 0;
      for (let q = lo; q <= hi; q++) {
        if (qubitLayer[q] > maxL) maxL = qubitLayer[q];
      }
      const next = maxL + 1;
      for (let q = lo; q <= hi; q++) qubitLayer[q] = next;
      if (next > depth) depth = next;
    } else {
      const next = qubitLayer[g.target] + 1;
      qubitLayer[g.target] = next;
      if (next > depth) depth = next;
    }
  }
  return depth;
}

/**
 * Simulate a validated 1–4 qubit quantum circuit starting from `|0...0>`.
 */
export function simulateCircuit(circuit, { shots = 1024, seed = 1337 } = {}) {
  const check = validateCircuitSchema(circuit);
  if (!check.ok) {
    throw new Error(`Invalid quantum circuit: ${check.errors.join('; ')}`);
  }
  if (!Number.isInteger(shots) || shots < 0 || shots > MAX_SHOTS) {
    throw new Error(`shots must be an integer in [0, ${MAX_SHOTS}]`);
  }
  if (!Number.isInteger(seed)) {
    throw new Error('seed must be an integer');
  }

  const { numQubits, gates } = circuit;
  const dim = 1 << numQubits;
  const re = new Float64Array(dim);
  const im = new Float64Array(dim);
  re[0] = 1.0;

  for (const g of gates) {
    if (g.gate === 'CNOT') {
      applyCNOT(re, im, numQubits, g.control, g.target);
    } else {
      const mat = getSingleQubitMatrix(g.gate, g.angle ?? 0);
      applySingleQubitGate(re, im, numQubits, g.target, mat);
    }
  }

  const norm = computeStateNorm(re, im);
  const normError = Math.abs(norm - 1);
  const unitarityOk = Number.isFinite(norm) && normError <= UNITARITY_TOL;

  const basisLabels = new Array(dim);
  const amplitudes = new Array(dim);
  const probabilities = new Array(dim);
  for (let i = 0; i < dim; i++) {
    basisLabels[i] = formatBasisLabel(i, numQubits);
    amplitudes[i] = { re: re[i], im: im[i] };
    probabilities[i] = re[i] * re[i] + im[i] * im[i];
  }

  const counts = sampleProbabilities(probabilities, basisLabels, shots, seed);

  return {
    schemaVersion: QUANTUM_SCHEMA_VERSION,
    methodLabel: QUANTUM_METHOD_LABEL,
    hardwareExecuted: false,
    quantumAdvantageClaimed: false,
    caveat: QUANTUM_CAVEAT,
    bitOrdering: BIT_ORDERING,
    numQubits,
    dim,
    gateCount: gates.length,
    circuitDepth: computeCircuitDepth(numQubits, gates),
    basisLabels,
    amplitudes,
    probabilities,
    norm,
    normError,
    unitarityOk,
    shots,
    seed,
    counts,
  };
}

/**
 * Convenience helper for the standard 2-qubit Bell state `(|00> + |11>) / sqrt(2)`.
 */
export function createBellStateCircuit() {
  return {
    name: 'bell-phi-plus',
    numQubits: 2,
    gates: [
      { gate: 'H', target: 0 },
      { gate: 'CNOT', control: 0, target: 1 },
    ],
  };
}

