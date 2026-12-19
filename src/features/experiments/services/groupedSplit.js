/**
 * Leak-Free Grouped Dataset Splitting
 *
 * Assigns train / val / test / ood splits strictly by scientific group identity
 * (`familyId`, `regimeId`, `seed`) rather than random sample-level splits.
 * Explicitly rejects random sample-level split requests to prevent chaotic data leakage.
 */

import { ALLOWED_SPLITS } from '../schemas/experimentSchema.js';

export const DEFAULT_SPLIT_FIELDS = Object.freeze(['familyId', 'regimeId', 'seed']);
export const DEFAULT_SPLIT_RATIOS = Object.freeze({
  train: 0.7,
  val: 0.15,
  test: 0.15,
});

function fnv1a32(str, seed = 2166136261) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Union-Find structure for transitive disjoint grouping across multiple metadata fields.
 */
class UnionFind {
  constructor(n) {
    this.parent = Array.from({ length: n }, (_, i) => i);
    this.rank = new Array(n).fill(0);
  }
  find(x) {
    while (this.parent[x] !== x) {
      this.parent[x] = this.parent[this.parent[x]];
      x = this.parent[x];
    }
    return x;
  }
  union(a, b) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    if (this.rank[ra] < this.rank[rb]) {
      this.parent[ra] = rb;
    } else if (this.rank[ra] > this.rank[rb]) {
      this.parent[rb] = ra;
    } else {
      this.parent[rb] = ra;
      this.rank[ra]++;
    }
  }
}

function getGroupValue(record, field) {
  const sg = record?.splitGroup;
  if (!sg || typeof sg !== 'object') return undefined;
  return sg[field];
}

function buildCompositeGroupKey(record, fields) {
  return JSON.stringify(
    fields.map((f) => [f, String(getGroupValue(record, f))])
  );
}

/**
 * Assign deterministic, leak-free splits to trajectory records.
 *
 * Options:
 * - `splitStrategy`: must be `'grouped'` (throws if `'random'` or anything else)
 * - `groupBy`: array of fields in `splitGroup` (default `['familyId', 'regimeId', 'seed']`)
 * - `groupKeyMode`:
 *     - `'disjoint'` (default): transitive union-find so NO shared value of ANY field
 *       in `groupBy` ever crosses splits.
 *     - `'composite'`: groups records with identical full `(field1, field2, ...)` tuple.
 * - `ratios`: `{ train, val, test }` summing to 1 (non-negative)
 * - `splitSeed`: integer seed for deterministic group ordering
 * - `oodRegimes`: array of `regimeId` values held out strictly as `'ood'`
 * - `oodFamilies`: array of `familyId` values held out strictly as `'ood'`
 * - `oodSeeds`: array of `seed` values held out strictly as `'ood'`
 */
export function assignGroupedSplits(
  records,
  {
    splitStrategy = 'grouped',
    groupBy = DEFAULT_SPLIT_FIELDS,
    groupKeyMode = 'disjoint',
    ratios = DEFAULT_SPLIT_RATIOS,
    splitSeed = 2026,
    oodRegimes = [],
    oodFamilies = [],
    oodSeeds = [],
  } = {}
) {
  if (splitStrategy !== 'grouped') {
    throw new Error(
      `Unsupported splitStrategy "${splitStrategy}". Random sample-level splits are disallowed; use "grouped".`
    );
  }
  if (!Array.isArray(records)) {
    throw new Error('assignGroupedSplits expects an array of trajectory records');
  }
  if (!Array.isArray(groupBy) || groupBy.length === 0) {
    throw new Error('groupBy must be a non-empty array of splitGroup field names');
  }
  if (groupKeyMode !== 'disjoint' && groupKeyMode !== 'composite') {
    throw new Error(`Invalid groupKeyMode "${groupKeyMode}". Use "disjoint" or "composite".`);
  }

  const rTrain = ratios.train ?? 0.7;
  const rVal = ratios.val ?? 0.15;
  const rTest = ratios.test ?? 0.15;
  if (
    !Number.isFinite(rTrain) || !Number.isFinite(rVal) || !Number.isFinite(rTest) ||
    rTrain < 0 || rVal < 0 || rTest < 0 ||
    Math.abs((rTrain + rVal + rTest) - 1.0) > 1e-6
  ) {
    throw new Error(`Invalid split ratios: train=${rTrain}, val=${rVal}, test=${rTest} (must be >= 0 and sum to 1)`);
  }

  const oodRegimeSet = new Set(oodRegimes);
  const oodFamilySet = new Set(oodFamilies);
  const oodSeedSet = new Set(oodSeeds);

  // Build group clusters
  const n = records.length;
  for (let i = 0; i < n; i++) {
    if (!records[i]?.splitGroup) {
      throw new Error(`Record index ${i} (${records[i]?.id ?? 'unknown'}) is missing splitGroup metadata`);
    }
    for (const f of groupBy) {
      if (getGroupValue(records[i], f) === undefined || getGroupValue(records[i], f) === null) {
        throw new Error(`Record index ${i} (${records[i]?.id ?? 'unknown'}) is missing splitGroup.${f}`);
      }
    }
  }

  const groupMembers = new Map(); // clusterKey -> number[]
  if (groupKeyMode === 'disjoint') {
    const uf = new UnionFind(n);
    const seenFieldVal = new Map();
    for (let i = 0; i < n; i++) {
      for (const f of groupBy) {
        const token = JSON.stringify([f, String(getGroupValue(records[i], f))]);
        if (seenFieldVal.has(token)) {
          uf.union(i, seenFieldVal.get(token));
        } else {
          seenFieldVal.set(token, i);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const root = uf.find(i);
      const key = `cluster_${root}`;
      if (!groupMembers.has(key)) groupMembers.set(key, []);
      groupMembers.get(key).push(i);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const key = buildCompositeGroupKey(records[i], groupBy);
      if (!groupMembers.has(key)) groupMembers.set(key, []);
      groupMembers.get(key).push(i);
    }
  }

  // Separate OOD clusters from in-distribution clusters
  const oodClusters = [];
  const idClusters = [];
  for (const [key, indices] of groupMembers.entries()) {
    const isOod = indices.some((i) => {
      const sg = records[i].splitGroup;
      return (
        oodRegimeSet.has(sg.regimeId) ||
        oodFamilySet.has(sg.familyId) ||
        oodSeedSet.has(sg.seed)
      );
    });
    if (isOod) {
      oodClusters.push({ key, indices });
    } else {
      // Deterministic sort key from cluster's canonical member composite keys
      const memberSignature = indices
        .map((i) => buildCompositeGroupKey(records[i], groupBy))
        .sort()
        .join(';;');
      const rank = fnv1a32(`${splitSeed}::${memberSignature}`);
      idClusters.push({ key, indices, rank, memberSignature });
    }
  }

  idClusters.sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.memberSignature.localeCompare(b.memberSignature)));

  // Allocate integer group counts matching target ratios as closely as possible
  const numId = idClusters.length;
  let nVal = Math.round(numId * rVal);
  let nTest = Math.round(numId * rTest);
  if (rVal > 0 && nVal === 0 && numId >= 3) nVal = 1;
  if (rTest > 0 && nTest === 0 && numId >= 2) nTest = 1;
  while (nVal + nTest > numId && (nVal > 0 || nTest > 0)) {
    if (nVal >= nTest && nVal > 0) nVal--;
    else if (nTest > 0) nTest--;
  }
  const nTrain = numId - nVal - nTest;

  const assignments = new Array(n).fill('unassigned');
  for (const c of oodClusters) {
    for (const i of c.indices) assignments[i] = 'ood';
  }
  for (let idx = 0; idx < numId; idx++) {
    let split = 'train';
    if (idx >= nTrain && idx < nTrain + nVal) split = 'val';
    else if (idx >= nTrain + nVal) split = 'test';
    for (const i of idClusters[idx].indices) assignments[i] = split;
  }

  const counts = { train: 0, val: 0, test: 0, ood: 0, unassigned: 0 };
  const updated = records.map((rec, i) => {
    const split = assignments[i];
    counts[split] = (counts[split] || 0) + 1;
    return { ...rec, split };
  });

  const metadata = {
    splitStrategy: 'grouped',
    groupBy: [...groupBy],
    groupKeyMode,
    ratios: { train: rTrain, val: rVal, test: rTest },
    splitSeed,
    oodRegimes: [...oodRegimes],
    oodFamilies: [...oodFamilies],
    oodSeeds: [...oodSeeds],
    clusterCount: groupMembers.size,
    oodClusterCount: oodClusters.length,
    counts,
  };

  return { trajectories: updated, splitMetadata: metadata };
}

/**
 * Audit a set of trajectory records for split leakage across specified `splitGroup` fields.
 * In `'disjoint'` mode, checks every field independently across splits.
 * In `'composite'` mode, checks the combined tuple across splits.
 */
export function validateGroupedSplit(
  records,
  {
    fields = DEFAULT_SPLIT_FIELDS,
    mode = 'disjoint',
    allowUnassigned = false,
  } = {}
) {
  const errors = [];
  const leaks = [];
  const counts = { train: 0, val: 0, test: 0, ood: 0, unassigned: 0 };

  if (!Array.isArray(records)) {
    return { ok: false, errors: ['Records must be an array'], leaks, counts };
  }

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const split = rec?.split ?? 'unassigned';
    if (!ALLOWED_SPLITS.includes(split)) {
      errors.push(`Trajectory[${i}] (${rec?.id ?? 'unknown'}): invalid split "${split}"`);
      continue;
    }
    if (split === 'unassigned' && !allowUnassigned) {
      errors.push(`Trajectory[${i}] (${rec?.id ?? 'unknown'}): unassigned split`);
    }
    counts[split] = (counts[split] || 0) + 1;
  }

  const assigned = records.filter((r) => ALLOWED_SPLITS.includes(r?.split) && r.split !== 'unassigned');

  if (mode === 'disjoint') {
    for (const field of fields) {
      const valueToSplits = new Map();
      for (const rec of assigned) {
        const val = getGroupValue(rec, field);
        if (val === undefined || val === null) {
          errors.push(`Trajectory (${rec?.id ?? 'unknown'}): missing splitGroup.${field}`);
          continue;
        }
        const key = String(val);
        if (!valueToSplits.has(key)) valueToSplits.set(key, new Map());
        const splitMap = valueToSplits.get(key);
        if (!splitMap.has(rec.split)) splitMap.set(rec.split, []);
        splitMap.get(rec.split).push(rec.id ?? 'unknown');
      }
      for (const [valKey, splitMap] of valueToSplits.entries()) {
        if (splitMap.size > 1) {
          const splits = Array.from(splitMap.keys()).sort();
          const ids = Array.from(splitMap.values()).flat();
          leaks.push({ field, value: valKey, splits, trajectoryIds: ids });
          errors.push(
            `Split leakage detected on splitGroup.${field}="${valKey}" across splits [${splits.join(', ')}]`
          );
        }
      }
    }
  } else {
    const tupleToSplits = new Map();
    for (const rec of assigned) {
      const key = buildCompositeGroupKey(rec, fields);
      if (!tupleToSplits.has(key)) tupleToSplits.set(key, new Map());
      const splitMap = tupleToSplits.get(key);
      if (!splitMap.has(rec.split)) splitMap.set(rec.split, []);
      splitMap.get(rec.split).push(rec.id ?? 'unknown');
    }
    for (const [tupleKey, splitMap] of tupleToSplits.entries()) {
      if (splitMap.size > 1) {
        const splits = Array.from(splitMap.keys()).sort();
        const ids = Array.from(splitMap.values()).flat();
        leaks.push({ field: fields.join('+'), value: tupleKey, splits, trajectoryIds: ids });
        errors.push(
          `Split leakage detected on composite group "${tupleKey}" across splits [${splits.join(', ')}]`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    leaks,
    counts,
    mode,
    fields: [...fields],
  };
}

/**
 * Throws an Error if any grouped split leakage is detected.
 */
export function assertNoSplitLeakage(records, options = {}) {
  const result = validateGroupedSplit(records, options);
  if (!result.ok) {
    throw new Error(`Grouped split validation failed:\n- ${result.errors.join('\n- ')}`);
  }
  return result;
}
