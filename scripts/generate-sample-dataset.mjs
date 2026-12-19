/**
 * Reproducible Sample Scientific Dataset Generator CLI
 *
 * Usage:
 *   node scripts/generate-sample-dataset.mjs
 *   node scripts/generate-sample-dataset.mjs --out-dir docs/datasets
 *   node scripts/generate-sample-dataset.mjs --check
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  generateDataset,
  validateDatasetJSON,
  assertNoSplitLeakage,
  SOFTENING_CONVENTION,
} from '../src/features/experiments/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {
    outDir: path.join(ROOT, 'docs', 'datasets'),
    check: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out-dir' && argv[i + 1]) {
      args.outDir = path.resolve(argv[i + 1]);
      i++;
    } else if (argv[i] === '--check') {
      args.check = true;
    }
  }
  return args;
}

export const SAMPLE_DATASET_ID = 'tbd-sample-reference-v1';
export const SAMPLE_CREATED_AT = '2026-12-19T00:00:00.000Z';

export const SAMPLE_SPECS = [
  {
    id: 'figureEight_yoshida4_s101',
    presetKey: 'figureEight',
    stepPolicy: 'fixed_unscaled',
    integrator: 'yoshida4',
    softeningSq: 0,
    dt: 0.01,
    duration: 2.0,
    sampleEvery: 0.1,
    seed: 101,
    splitGroup: { familyId: 'fam_fig8', regimeId: 'periodic_choreography', seed: 101 },
  },
  {
    id: 'figureEight_dopri45_s101',
    presetKey: 'figureEight',
    stepPolicy: 'adaptive_dopri45',
    integrator: 'dopri45',
    softeningSq: 0,
    dt: 0.02,
    duration: 2.0,
    sampleEvery: 0.1,
    rtol: 1e-8,
    atolPosition: 1e-8,
    atolVelocity: 1e-8,
    seed: 101,
    splitGroup: { familyId: 'fam_fig8', regimeId: 'periodic_choreography', seed: 101 },
  },
  {
    id: 'lagrangeTriangle_yoshida4_s202',
    presetKey: 'lagrangeTriangle',
    stepPolicy: 'fixed_unscaled',
    integrator: 'yoshida4',
    softeningSq: 0,
    dt: 0.01,
    duration: 2.0,
    sampleEvery: 0.1,
    seed: 202,
    splitGroup: { familyId: 'fam_lagrange', regimeId: 'central_configuration', seed: 202 },
  },
  {
    id: 'hierarchical_dopri45_s303',
    presetKey: 'hierarchical',
    stepPolicy: 'adaptive_dopri45',
    integrator: 'dopri45',
    softeningSq: 1e-4,
    dt: 0.01,
    duration: 1.5,
    sampleEvery: 0.1,
    rtol: 1e-7,
    atolPosition: 1e-7,
    atolVelocity: 1e-7,
    seed: 303,
    splitGroup: { familyId: 'fam_hierarchical', regimeId: 'hierarchical_triple', seed: 303 },
  },
  {
    id: 'restricted_rk4sd_s404',
    presetKey: 'restricted',
    stepPolicy: 'adaptive_rk4_sd',
    integrator: 'stepDoubling',
    softeningSq: 1e-4,
    dt: 0.01,
    duration: 1.5,
    sampleEvery: 0.1,
    rtol: 1e-6,
    atolPosition: 1e-6,
    atolVelocity: 1e-6,
    seed: 404,
    splitGroup: { familyId: 'fam_cr3bp', regimeId: 'cr3bp', seed: 404 },
  },
  {
    id: 'sunEarthJupiter_yoshida4_s505',
    presetKey: 'sunEarthJupiter',
    stepPolicy: 'fixed_unscaled',
    integrator: 'yoshida4',
    softeningSq: 0,
    dt: 0.005,
    duration: 0.5,
    sampleEvery: 0.05,
    seed: 505,
    splitGroup: { familyId: 'fam_kej', regimeId: 'astronomical_subset', seed: 505 },
  },
  {
    id: 'chaos_dopri45_s909',
    presetKey: 'chaos',
    stepPolicy: 'adaptive_dopri45',
    integrator: 'dopri45',
    softeningSq: 1e-4,
    dt: 0.01,
    duration: 1.5,
    sampleEvery: 0.1,
    rtol: 1e-7,
    atolPosition: 1e-7,
    atolVelocity: 1e-7,
    seed: 909,
    splitGroup: { familyId: 'fam_chaos_ood', regimeId: 'chaotic_scattering', seed: 909 },
  },
  {
    id: 'singularity_demo_s999',
    presetKey: 'custom',
    unitKey: 'normalized',
    masses: [1, 1, 1],
    G: 1,
    softeningSq: 0,
    initialState: {
      pos: [[0, 0, 0], [0, 0, 0], [1, 0, 0]],
      vel: [[0, 0, 0], [0, 0, 0], [0, 0, 0]],
    },
    stepPolicy: 'fixed_unscaled',
    integrator: 'yoshida4',
    dt: 0.01,
    duration: 0.5,
    sampleEvery: 0.1,
    seed: 999,
    splitGroup: { familyId: 'fam_singularity_ood', regimeId: 'singular_failure', seed: 999 },
    provenance: {
      source: 'Synthetic unsoftened overlap fixture (tests honest failure labeling)',
      modelScope: 'Unsoftened Newtonian point-mass gravity (softeningSq = 0)',
      verificationStatus: 'failure-fixture',
    },
  },
];

export const SAMPLE_SPLIT_OPTIONS = {
  splitStrategy: 'grouped',
  groupBy: ['familyId', 'regimeId', 'seed'],
  groupKeyMode: 'disjoint',
  ratios: { train: 0.6, val: 0.2, test: 0.2 },
  splitSeed: 2026,
  oodRegimes: ['chaotic_scattering', 'singular_failure'],
};

function buildDatasetCard(dataset, datasetFilename, manifestFilename, byteLength) {
  const m = dataset.manifest;
  const rows = dataset.trajectories.map((t) => {
    const eErr = t.driftSummary.sampleCount > 0
      ? t.driftSummary.maxAbsRelEnergyError.toExponential(2)
      : 'n/a';
    const lErr = t.driftSummary.sampleCount > 0
      ? t.driftSummary.maxAngularMomentumDrift.toExponential(2)
      : 'n/a';
    return `| \`${t.id}\` | \`${t.split}\` | \`${t.config.stepPolicy}\` | \`${t.config.integrator}\` | \`${t.config.softeningSq}\` | \`${t.config.unitKey}\` | ${t.samples.length} | \`${t.terminationReason}\` | ${eErr} | ${lErr} |`;
  });

  return `# Dataset Card — \`${m.datasetId}\`

**Status:** Small reproducible fixture (Phase 1 demonstration & regression test artifact)  
**Schema Version:** \`${m.schemaVersion}\`  
**Generator Version:** \`${m.generatorVersion}\`  
**Method Label:** \`${m.methodLabel}\` (authoritative classical numerical integration via \`src/physics/*\`)  
**Softening Convention:** \`${SOFTENING_CONVENTION}\` (\`softeningSq\` = $\\varepsilon^2$, \`softeningLength\` = $\\varepsilon$)  
**SHA-256 Checksum:** \`${m.checksum}\`  
**Dataset File:** \`${datasetFilename}\` (${byteLength.toLocaleString('en-US')} bytes UTF-8)  
**Manifest File:** \`${manifestFilename}\`

## 1. Purpose & Non-Claims
This fixture validates the Phase 1 experiment schema, deterministic generator, SHA-256 integrity checks, leak-free grouped splitting, and honest failure-trajectory labeling (\`singularity_demo_s999\`).

- **Intended use:** Schema/validator testing, cross-runtime reproducibility checks (Node 24 / Web Worker / Python), and tiny smoke tests.
- **Not intended for:** Training research-grade neural networks (8 trajectories / ${m.totalSamples} samples is far too small for statistical generalization).
- **No claims:** Does not establish ML accuracy, chaotic long-horizon predictability, or quantum advantage.

## 2. Contents & Splits
- **Trajectories:** ${m.trajectoryCount}
- **Total Samples:** ${m.totalSamples}
- **Split Strategy:** \`grouped\` (\`disjoint\` union-find on \`familyId\`, \`regimeId\`, \`seed\`, \`splitSeed = ${m.splitMetadata.splitSeed}\`)
- **Split Counts:** train=${m.splitMetadata.counts.train}, val=${m.splitMetadata.counts.val}, test=${m.splitMetadata.counts.test}, ood=${m.splitMetadata.counts.ood}
- **OOD Regimes Held Out:** ${m.splitMetadata.oodRegimes.map((r) => `\`${r}\``).join(', ')}
- **Termination Counts:** ${Object.entries(m.terminationCounts).map(([k, v]) => `\`${k}\`=${v}`).join(', ')}

| Trajectory ID | Split | Step Policy | Integrator | softeningSq ($\\varepsilon^2$) | Units | Samples | Termination | Max Rel $|\\Delta E|$ | Max $|\\Delta L|$ |
|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## 3. Known Limitations
- \`hierarchical\` and \`chaos\` presets are illustrative normalized benchmarks (\`verificationStatus: illustrative-only\`).
- \`sunEarthJupiter\` uses circular coplanar AU/yr Keplerian assumptions (\`G = 4*pi^2\`).
- \`singularity_demo_s999\` intentionally places two bodies at \`[0, 0, 0]\` with \`softeningSq = 0\` to verify \`terminationReason: 'singularity'\` handling; downstream ML loaders must filter by \`terminationReason === 'completed'\` unless training failure detectors.
- Softened runs (\`softeningSq = 1e-4\`) follow Plummer potential dynamics, not singular Newtonian $1/r$ dynamics.

## 4. Reproduction Command
\`\`\`bash
node scripts/generate-sample-dataset.mjs --out-dir docs/datasets
node scripts/generate-sample-dataset.mjs --check
\`\`\`
`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const dataset = await generateDataset({
    datasetId: SAMPLE_DATASET_ID,
    description: 'Small reproducible Phase 1 reference dataset fixture covering fixed_unscaled, adaptive_dopri45, adaptive_rk4_sd, astronomical units, OOD chaos, and labeled singularity failure.',
    specs: SAMPLE_SPECS,
    splitOptions: SAMPLE_SPLIT_OPTIONS,
    createdAt: SAMPLE_CREATED_AT,
  });

  const datasetJson = JSON.stringify(dataset, null, 2) + '\n';
  const validation = await validateDatasetJSON(datasetJson, {
    verifyChecksum: true,
    checkSplitLeakage: true,
    splitMode: 'disjoint',
    splitFields: ['familyId', 'regimeId', 'seed'],
    allowUnassignedSplits: false,
  });
  if (!validation.ok) {
    console.error('Generated sample dataset failed validation:\n' + validation.errors.join('\n'));
    process.exit(1);
  }
  assertNoSplitLeakage(dataset.trajectories, {
    fields: ['familyId', 'regimeId', 'seed'],
    mode: 'disjoint',
  });

  const datasetFilename = 'sample-three-body-v1.json';
  const manifestFilename = 'sample-three-body-v1.manifest.json';
  const cardFilename = 'SAMPLE_DATASET_CARD.md';

  const manifestOnly = {
    ...dataset.manifest,
    datasetFile: datasetFilename,
    datasetBytesUtf8: Buffer.byteLength(datasetJson, 'utf8'),
    trajectories: dataset.trajectories.map((t) => ({
      id: t.id,
      split: t.split,
      splitGroup: t.splitGroup,
      presetKey: t.config.presetKey,
      unitKey: t.config.unitKey,
      stepPolicy: t.config.stepPolicy,
      integrator: t.config.integrator,
      softeningConvention: t.config.softeningConvention,
      softeningSq: t.config.softeningSq,
      softeningLength: t.config.softeningLength,
      sampleCount: t.samples.length,
      terminationReason: t.terminationReason,
      maxAbsRelEnergyError: t.driftSummary.maxAbsRelEnergyError,
      maxAngularMomentumDrift: t.driftSummary.maxAngularMomentumDrift,
      verificationStatus: t.provenance.verificationStatus,
    })),
  };
  const manifestJson = JSON.stringify(manifestOnly, null, 2) + '\n';
  const cardMd = buildDatasetCard(
    dataset,
    datasetFilename,
    manifestFilename,
    manifestOnly.datasetBytesUtf8
  );

  const datasetPath = path.join(args.outDir, datasetFilename);
  const manifestPath = path.join(args.outDir, manifestFilename);
  const cardPath = path.join(args.outDir, cardFilename);

  if (args.check) {
    const existingDataset = fs.readFileSync(datasetPath, 'utf8');
    const existingManifest = fs.readFileSync(manifestPath, 'utf8');
    if (existingDataset !== datasetJson || existingManifest !== manifestJson) {
      console.error('ERROR: Existing sample dataset fixture differs from regenerated output.');
      process.exit(1);
    }
    console.log(`✅ Deterministic fixture check passed (${dataset.manifest.checksum})`);
    return;
  }

  fs.mkdirSync(args.outDir, { recursive: true });
  fs.writeFileSync(datasetPath, datasetJson, 'utf8');
  fs.writeFileSync(manifestPath, manifestJson, 'utf8');
  fs.writeFileSync(cardPath, cardMd, 'utf8');

  console.log(`Generated ${datasetFilename} (${manifestOnly.datasetBytesUtf8} bytes UTF-8)`);
  console.log(`Generated ${manifestFilename}`);
  console.log(`Generated ${cardFilename}`);
  console.log(`Trajectories: ${dataset.manifest.trajectoryCount} | Samples: ${dataset.manifest.totalSamples}`);
  console.log(`SHA-256: ${dataset.manifest.checksum}`);
  console.log(`Splits: ${JSON.stringify(dataset.manifest.splitMetadata.counts)}`);
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isCli) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
