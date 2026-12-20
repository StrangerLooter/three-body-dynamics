/**
 * Fuse.js Fuzzy Command & Entity Matcher (Master Prompt XXV — Release A).
 * Builds a single-source-of-truth search index directly from entityResolver alias tables
 * and curated English/Hindi/Hinglish command descriptors — never maintains a duplicate
 * executable tool list. Fuse.js ONLY proposes candidates; toolRegistry + policyEngine
 * remain the sole authority for validating and executing mutations.
 */

import Fuse from 'fuse.js';
import {
  PRESET_ALIASES,
  INTEGRATOR_ALIASES,
  ANALYSIS_TAB_ALIASES,
  WORKSPACE_PANEL_ALIASES,
} from './entityResolver.js';

export const DEFAULT_MAX_FUZZY_SCORE = 0.34; // lower is better in Fuse.js (0 = exact)
export const AMBIGUITY_MARGIN = 0.08;

function buildCommandIndexRecords() {
  const records = [];

  for (const preset of PRESET_ALIASES) {
    records.push({
      id: `preset:${preset.id}`,
      kind: 'preset',
      tool: 'load_simulation_preset',
      args: { presetKey: preset.id },
      label: preset.label,
      phrases: preset.keys,
      risk: 'medium',
    });
  }

  for (const integ of INTEGRATOR_ALIASES) {
    records.push({
      id: `integrator:${integ.id}`,
      kind: 'integrator',
      tool: 'set_integrator',
      args: { integrator: integ.id },
      label: integ.label,
      phrases: integ.keys,
      risk: 'medium',
    });
  }

  for (const tab of ANALYSIS_TAB_ALIASES) {
    records.push({
      id: `analysis:${tab.id}`,
      kind: 'analysis_tab',
      tool: 'set_analysis_tab',
      args: { tab: tab.id },
      label: `Analysis: ${tab.id}`,
      phrases: tab.keys,
      risk: 'low',
    });
  }

  for (const panel of WORKSPACE_PANEL_ALIASES) {
    records.push({
      id: `workspace:${panel.id}`,
      kind: 'workspace_panel',
      tool: 'open_workspace_panel',
      args: { panelId: panel.id },
      label: `Workspace: ${panel.id}`,
      phrases: panel.keys,
      risk: 'low',
    });
  }

  return records;
}

const INDEX_RECORDS = Object.freeze(buildCommandIndexRecords());

const fuseInstance = new Fuse(INDEX_RECORDS, {
  keys: [
    { name: 'label', weight: 0.45 },
    { name: 'phrases', weight: 0.55 },
  ],
  includeScore: true,
  threshold: 0.42,
  ignoreLocation: true,
  minMatchCharLength: 3,
});

/**
 * Match a normalized query against curated aliases with strict confidence & ambiguity gating.
 * Returns one of:
 *   - { status: 'match', candidate, score, alternatives }
 *   - { status: 'ambiguous', candidates, score }
 *   - { status: 'none', score: 1 }
 */
export function matchFuzzyEntity(
  query,
  {
    kind = null,
    maxScore = DEFAULT_MAX_FUZZY_SCORE,
    ambiguityMargin = AMBIGUITY_MARGIN,
  } = {}
) {
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (!q || q.length < 3) {
    return { status: 'none', score: 1, candidates: [] };
  }

  const rawResults = fuseInstance.search(q);
  const filtered = kind ? rawResults.filter((r) => r.item.kind === kind) : rawResults;
  if (filtered.length === 0) {
    return { status: 'none', score: 1, candidates: [] };
  }

  const best = filtered[0];
  const bestScore = Number.isFinite(best.score) ? best.score : 1;
  if (bestScore > maxScore) {
    return { status: 'none', score: bestScore, candidates: [] };
  }

  const second = filtered[1];
  if (second && Number.isFinite(second.score) && second.score - bestScore < ambiguityMargin && second.score <= maxScore) {
    return {
      status: 'ambiguous',
      score: bestScore,
      candidates: filtered.slice(0, 3).map((r) => ({
        ...r.item,
        score: r.score,
      })),
    };
  }

  return {
    status: 'match',
    score: bestScore,
    candidate: best.item,
    alternatives: filtered.slice(1, 3).map((r) => ({ ...r.item, score: r.score })),
  };
}

export function getFuzzyIndexSize() {
  return INDEX_RECORDS.length;
}
