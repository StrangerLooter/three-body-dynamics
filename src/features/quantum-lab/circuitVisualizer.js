/**
 * Small Quantum Circuit Visualizer Descriptor Generator
 *
 * Generates structured layer grids, gate tables, and compact ASCII diagrams
 * for validated 1–4 qubit circuits without any UI framework or heavy dependencies.
 */

import {
  BIT_ORDERING,
  QUANTUM_CAVEAT,
  QUANTUM_METHOD_LABEL,
  QUANTUM_SCHEMA_VERSION,
  validateCircuitSchema,
} from './statevectorSimulator.js';

function formatGateLabel(g) {
  if (g.gate === 'RX' || g.gate === 'RY' || g.gate === 'RZ') {
    return `${g.gate}(${Number(g.angle).toFixed(2)})`;
  }
  return g.gate;
}

/**
 * Build a visualization-ready layer grid, gate table JSON, and ASCII wire diagram.
 */
export function buildCircuitDescriptor(circuit) {
  const check = validateCircuitSchema(circuit);
  if (!check.ok) {
    throw new Error(`Invalid quantum circuit: ${check.errors.join('; ')}`);
  }

  const { numQubits, gates } = circuit;
  const nextFreeLayer = new Array(numQubits).fill(0);
  const placements = [];
  let depth = 0;

  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    if (g.gate === 'CNOT') {
      const lo = Math.min(g.control, g.target);
      const hi = Math.max(g.control, g.target);
      let col = 0;
      for (let q = lo; q <= hi; q++) {
        if (nextFreeLayer[q] > col) col = nextFreeLayer[q];
      }
      for (let q = lo; q <= hi; q++) nextFreeLayer[q] = col + 1;
      if (col + 1 > depth) depth = col + 1;
      placements.push({ index: i, layer: col, ...g, label: 'CNOT' });
    } else {
      const col = nextFreeLayer[g.target];
      nextFreeLayer[g.target] = col + 1;
      if (col + 1 > depth) depth = col + 1;
      placements.push({ index: i, layer: col, ...g, label: formatGateLabel(g) });
    }
  }

  // Layer grid: rows = qubits [0..n-1], cols = layers [0..depth-1]
  const grid = Array.from({ length: numQubits }, () =>
    Array.from({ length: depth }, () => ({ type: 'wire', label: '—' }))
  );

  for (const p of placements) {
    if (p.gate === 'CNOT') {
      const lo = Math.min(p.control, p.target);
      const hi = Math.max(p.control, p.target);
      for (let q = lo; q <= hi; q++) {
        if (q === p.control) {
          grid[q][p.layer] = { type: 'control', label: '●', gateIndex: p.index, target: p.target };
        } else if (q === p.target) {
          grid[q][p.layer] = { type: 'target', label: '⊕', gateIndex: p.index, control: p.control };
        } else {
          grid[q][p.layer] = { type: 'connector', label: '│', gateIndex: p.index };
        }
      }
    } else {
      grid[p.target][p.layer] = {
        type: 'gate',
        label: p.label,
        gate: p.gate,
        angle: p.angle ?? null,
        gateIndex: p.index,
      };
    }
  }

  const gateTable = placements.map((p) => ({
    index: p.index,
    layer: p.layer,
    gate: p.gate,
    qubits: p.gate === 'CNOT' ? [p.control, p.target] : [p.target],
    control: p.gate === 'CNOT' ? p.control : null,
    target: p.target,
    angle: p.angle ?? null,
    label: p.label,
  }));

  const colWidths = Array.from({ length: depth }, (_, col) => {
    let w = 3;
    for (let q = 0; q < numQubits; q++) {
      const cell = grid[q][col];
      if (cell.type !== 'wire' && cell.label.length > w) w = cell.label.length;
    }
    return w;
  });

  const asciiLines = [];
  for (let q = 0; q < numQubits; q++) {
    const cells = grid[q].map((cell, col) => {
      const w = colWidths[col];
      const s = cell.type === 'wire' ? '─'.repeat(w) : cell.label;
      return s.padEnd(w, '─');
    });
    asciiLines.push(depth > 0 ? `q${q}: ─${cells.join('─')}─` : `q${q}: ──`);
  }

  return {
    schemaVersion: QUANTUM_SCHEMA_VERSION,
    methodLabel: QUANTUM_METHOD_LABEL,
    hardwareExecuted: false,
    quantumAdvantageClaimed: false,
    caveat: QUANTUM_CAVEAT,
    bitOrdering: BIT_ORDERING,
    name: circuit.name || 'unnamed-circuit',
    numQubits,
    gateCount: gates.length,
    depth,
    grid,
    gateTable,
    ascii: asciiLines.join('\n'),
  };
}

