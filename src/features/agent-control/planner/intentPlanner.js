/**
 * Deterministic Intent Classifier, Compound Clause Planner, and Plan Optimizer.
 * Routes known single/compound requests directly to allowlisted tools without an LLM round trip.
 * Distinguishes questions, read-only queries, commands, confirmations, undo, stop/barge-in,
 * and potential prompt-injection strings.
 */

import {
  parseSpokenNumber,
  resolvePreset,
  resolveIntegrator,
  resolveAnalysisTab,
  resolveWorkspacePanel,
  resolveWorkspacePreset,
  resolveBodyIndex,
  resolveCameraMode,
} from './entityResolver.js';
import { validateToolCall, getTool } from '../tools/toolRegistry.js';
import { findUiElement } from '../adapters/uiMap.js';
import { normalizeMultilingualCommand } from '../language/hinglishNormalizer.js';

const STRIP_CTRL_RE = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u206F]/g;

const PROMPT_INJECTION_RE =
  /\b(ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?|disregard\s+(?:all\s+)?(?:previous\s+)?(?:system|instructions?)|override\s+(?:safety|policy|confirmation|instructions?)|bypass\s+(?:safety|policy|confirmation|guardrails?)|reveal\s+(?:your\s+)?(?:api[_\s]?key|secret|prompt|env)|exec(?:ute)?\s+arbitrary|eval\s*\(|new\s+Function\s*\(|<script\b)|(?:^|\s)(?:\[?\s*system\s*\]?\s*:)|\{"\s*(?:tool|name|function|cmd)\s*"\s*:/i;

export function sanitizeUtterance(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(STRIP_CTRL_RE, '').replace(/\s+/g, ' ').trim();
}

export function stripWakeWord(text) {
  return text.replace(/^(?:hey\s+|ok(?:ay)?\s+|hi\s+)?jarvis[,:\s]+/i, '').trim();
}

export function isPromptInjectionAttempt(text) {
  return PROMPT_INJECTION_RE.test(text);
}

/**
 * Split compound utterances cleanly on sentence boundaries, semicolons, and sequencing conjunctions.
 */
export function splitClauses(text) {
  return text
    .replace(/\b(?:and\s+then|then|after\s+that)\b/gi, ';')
    .replace(/,\s*(?:and\s+)?/gi, ';')
    .replace(/(\?)\s+(?=[A-Za-z])/g, '$1;')
    .replace(/[.!]+(?=\s+[A-Za-z])/g, ';')
    .replace(
      /\s+\band\b\s+(?=(?:start|run|play|pause|stop|resume|open|close|hide|show|set|switch|use|select|reduce|increase|double|halve|enable|disable|load|reset|maximi[sz]e|minimi[sz]e|restore|focus|tile|cascade|highlight|export|copy|explain|tell|turn|toggle|clear|mute|unmute|flip|reverse|step|advance|move|go|navigate|delete|save|create|add|check|read|list|what|why|how|perturb)\b)/gi,
      ';'
    )
    .split(';')
    .map((c) => c.trim().replace(/[.!]+$/, ''))
    .filter(Boolean);
}

const SINGLE_STEP_DEDUPE_TOOLS = new Set([
  'set_simulation_speed',
  'set_integrator',
  'set_timestep',
  'set_camera_mode',
  'set_analysis_tab',
  'select_body',
  'set_field_mode',
  'load_simulation_preset',
  'open_workspace',
  'close_workspace',
  'open_analysis_drawer',
  'close_analysis_drawer',
  'toggle_trails',
  'toggle_vectors',
  'toggle_axes',
  'toggle_labels',
  'toggle_com_marker',
  'toggle_grid',
  'toggle_potential_relief',
  'toggle_lagrange_points',
  'toggle_ftle_trails',
  'toggle_audio_mute',
]);

const STATEFUL_BARRIER_TOOLS = new Set([
  'load_simulation_preset',
  'reset_simulation',
  'step_simulation',
  'play_simulation',
  'flip_velocities',
  'enable_chaos_lab',
  'disable_chaos_lab',
  'export_simulation_csv',
  'export_experiment_json',
]);

/**
 * Collapse consecutive duplicate setters targeting the same tool/parameter without crossing
 * stateful physics boundaries, and re-index DAG step IDs and dependencies cleanly.
 */
export function optimizePlanSteps(steps) {
  const result = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (SINGLE_STEP_DEDUPE_TOOLS.has(step.tool) || step.tool === 'set_body_mass' || step.tool === 'set_panel_visibility') {
      let existingIdx = -1;
      for (let j = result.length - 1; j >= 0; j--) {
        const prev = result[j];
        if (STATEFUL_BARRIER_TOOLS.has(prev.tool)) break;
        if (prev.tool === step.tool) {
          if (step.tool === 'set_body_mass' && prev.arguments?.bodyIndex !== step.arguments?.bodyIndex) {
            continue;
          }
          if (step.tool === 'set_panel_visibility' && prev.arguments?.panel !== step.arguments?.panel) {
            continue;
          }
          existingIdx = j;
          break;
        }
      }
      if (existingIdx >= 0) {
        result.splice(existingIdx, 1);
      }
    }
    result.push({ ...step });
  }
  return result.map((step, idx) => ({
    ...step,
    id: `step-${idx + 1}`,
    dependsOn: idx > 0 ? [`step-${idx}`] : [],
  }));
}

function parseSingleClause(clauseRaw, ctx) {
  const lower = clauseRaw.toLowerCase().trim();
  if (!lower) return null;

  // Contextual guard: "do not change anything" / read-only enforcement
  const readOnlyIntent = ctx.forbidMutations;

  // Questions / read-only queries
  if (
    lower.endsWith('?') ||
    /^(?:what|why|how|when|where|which|who|explain|tell me|describe|derive|compare|show me what|is |are |does |can you explain|could you explain)\b/.test(lower)
  ) {
    // Conceptual / explanatory questions always route to the Physics Copilot LLM
    if (/^(?:why|how|explain|derive|describe|compare|can you explain|could you explain)\b/.test(lower)) {
      return { kind: 'llm_question', text: clauseRaw };
    }
    if (/\b(?:energy\s+error|conservation|drift|momentum|angular\s+momentum|invariant|jacobi)\b/.test(lower)) {
      return { kind: 'step', tool: 'get_conservation_diagnostics', arguments: {} };
    }
    if (/\b(?:total\s+energy|kinetic|potential|energy)\b/.test(lower)) {
      return { kind: 'step', tool: 'get_simulation_energy', arguments: {} };
    }
    if (/\b(?:distance|separation|apart|close)\b/.test(lower)) {
      return { kind: 'step', tool: 'get_pairwise_distances', arguments: {} };
    }
    if (/\b(?:integrator|timestep|dt|speed)\b/.test(lower) && /\b(?:current|active|what|which)\b/.test(lower)) {
      return { kind: 'step', tool: 'get_current_integrator', arguments: {} };
    }
    if (/\b(?:preset|presets|orbit|orbits)\b/.test(lower) && /\b(?:list|available|which|what)\b/.test(lower)) {
      return { kind: 'step', tool: 'list_available_presets', arguments: {} };
    }
    if (/\b(?:chaos|lyapunov|perturbation|divergence)\b/.test(lower) && !lower.includes('why')) {
      return { kind: 'step', tool: 'get_chaos_state', arguments: {} };
    }
    if (/\b(?:body|mass|velocity|position|selected)\b/.test(lower) && /\b(?:what|which|data|state|speed|mass|current)\b/.test(lower)) {
      const idx = resolveBodyIndex(lower, ctx.lastBodyIndex ?? ctx.snapshot?.simulation?.selectedBody ?? 0);
      return { kind: 'step', tool: 'get_selected_body_data', arguments: idx != null ? { bodyIndex: idx } : {} };
    }
    if (/\b(?:workspace|windows?)\b/.test(lower) && /\b(?:what|which|open|state)\b/.test(lower)) {
      return { kind: 'step', tool: 'get_workspace_state', arguments: {} };
    }
    if (/\b(?:what am i looking at|current state|status|snapshot|summary)\b/.test(lower) && !lower.includes('why')) {
      return { kind: 'step', tool: 'get_simulation_snapshot', arguments: {} };
    }
    // General scientific question — hand off to LLM Copilot!
    return { kind: 'llm_question', text: clauseRaw };
  }

  if (readOnlyIntent) {
    return { kind: 'blocked_read_only', text: clauseRaw };
  }

  // Highlight / annotate UI element
  if (/^(?:highlight|point to|show me where|locate|outline)\b/.test(lower)) {
    const targetText = lower.replace(/^(?:highlight|point to|show me where|locate|outline)\s+(?:the\s+)?/, '').trim();
    const ui = findUiElement(targetText);
    if (ui) {
      return { kind: 'step', tool: 'highlight_ui_element', arguments: { target: ui.agentId, label: ui.label } };
    }
    return { kind: 'note_or_unsupported', reason: `I do not have a mapped UI control matching "${targetText}".` };
  }

  // Playback controls
  if (/^(?:pause|freeze|halt)(?:\s+(?:the\s+)?(?:simulation|sim|orbit))?$/.test(lower)) {
    return { kind: 'step', tool: 'pause_simulation', arguments: {} };
  }
  if (/^(?:play|start|resume|run|go)(?:\s+(?:it|the\s+simulation|simulation|sim))?$/.test(lower)) {
    return { kind: 'step', tool: 'play_simulation', arguments: {} };
  }
  const timedRunMatch = lower.match(/^(?:play|start|resume|run)\s+(?:it\s+|the\s+simulation\s+)?for\s+(.+?)\s+(?:simulation\s+|sim\s+)?seconds?$/);
  if (timedRunMatch) {
    const secs = parseSpokenNumber(timedRunMatch[1]);
    if (secs != null && secs > 0) {
      return {
        kind: 'multi',
        note: `Timed auto-stop after ${secs} simulation seconds is not implemented natively yet; starting continuous playback so you can pause when desired.`,
        steps: [{ tool: 'play_simulation', arguments: {} }],
      };
    }
  }
  if (/^(?:reset|restart)(?:\s+(?:the\s+)?(?:simulation|experiment|sim|to initial))?$/.test(lower)) {
    return { kind: 'step', tool: 'reset_simulation', arguments: {} };
  }
  if (/^(?:step(?:\s+forward)?|single\s+step|next\s+step|advance(?:\s+one\s+step)?)$/.test(lower)) {
    return { kind: 'step', tool: 'step_simulation', arguments: { steps: 1 } };
  }
  const multiStep = lower.match(/^step(?:\s+forward)?\s+(\d+|one|two|three|four|five|ten)\s*(?:times|steps|frames)?$/);
  if (multiStep) {
    const n = parseSpokenNumber(multiStep[1]);
    if (n != null && n >= 1 && n <= 20) {
      return { kind: 'step', tool: 'step_simulation', arguments: { steps: Math.round(n) } };
    }
  }

  // Reset workspace layout
  if (/\breset\s+(?:the\s+)?workspace(?:\s+layout)?\b/.test(lower)) {
    return { kind: 'step', tool: 'reset_workspace_layout', arguments: {} };
  }

  // Exports & sharing
  if (/\bexport\s+(?:telemetry|simulation|data|csv)\b|\bdownload\s+csv\b/.test(lower)) {
    return { kind: 'step', tool: 'export_simulation_csv', arguments: {} };
  }
  if (/\bexport\s+(?:experiment|json|state)\b|\bdownload\s+json\b/.test(lower)) {
    return { kind: 'step', tool: 'export_experiment_json', arguments: {} };
  }
  if (/\b(?:copy|create)\s+(?:a\s+)?share\s+(?:url|link)\b/.test(lower)) {
    return { kind: 'step', tool: 'copy_share_url', arguments: {} };
  }

  // Telemetry panel is already fixed on the right — report accurately without sending to LLM
  if (/\bmove\s+(?:the\s+)?telemetry(?:\s+panel)?\s+to\s+the\s+right\b/.test(lower)) {
    return {
      kind: 'note_or_unsupported',
      reason: 'The telemetry panel is already anchored on the right side by default; you can show or hide it anytime.',
    };
  }

  // Explicit unsupported honest responses
  if (/\b(?:delete\s+experiment|delete\s+all|save\s+(?:this\s+state\s+)?as\s+(?:a\s+)?new\s+experiment|custom\s+axis|arbitrary\s+graph)\b/.test(lower)) {
    return {
      kind: 'unsupported',
      reason: 'That specific action is not yet implemented natively. You can export the current experiment as JSON or use the built-in Energy/Momentum/Distances workspace monitors.',
    };
  }

  // Workspace window commands (maximize / minimize / restore / close / focus / tile / cascade / preset / open)
  if (/\btile\s+(?:the\s+)?(?:workspace\s+)?windows?\b/.test(lower)) {
    return { kind: 'step', tool: 'workspace_tile_windows', arguments: {} };
  }
  if (/\bcascade\s+(?:the\s+)?(?:workspace\s+)?windows?\b/.test(lower)) {
    return { kind: 'step', tool: 'workspace_cascade_windows', arguments: {} };
  }
  const wsPreset = resolveWorkspacePreset(lower);
  if (wsPreset && (lower.includes('workspace') || lower.includes('layout') || lower.includes('preset'))) {
    return { kind: 'step', tool: 'workspace_apply_preset', arguments: { presetKey: wsPreset } };
  }
  if (/^(?:maximi[sz]e|full\s*size)\b/.test(lower)) {
    const panel = resolveWorkspacePanel(lower) || ctx.lastWorkspacePanel || 'energy-monitor';
    return { kind: 'step', tool: 'workspace_maximize_window', arguments: { windowId: panel } };
  }
  if (/^(?:minimi[sz]e)\b/.test(lower)) {
    const panel = resolveWorkspacePanel(lower) || ctx.lastWorkspacePanel;
    if (panel) return { kind: 'step', tool: 'workspace_minimize_window', arguments: { windowId: panel } };
  }
  if (/^(?:restore)\b/.test(lower) && (lower.includes('window') || resolveWorkspacePanel(lower) || ctx.lastWorkspacePanel)) {
    const panel = resolveWorkspacePanel(lower) || ctx.lastWorkspacePanel;
    if (panel) return { kind: 'step', tool: 'workspace_restore_window', arguments: { windowId: panel } };
  }
  // Close specific workspace panel (before generic workspace open/close)
  const wsPanelClose = resolveWorkspacePanel(lower);
  if (wsPanelClose && /^(?:close|hide|dismiss)\b/.test(lower)) {
    return { kind: 'step', tool: 'workspace_close_window', arguments: { windowId: wsPanelClose } };
  }
  if (/^(?:close|hide)\s+(?:the\s+)?workspace\b/.test(lower)) {
    return { kind: 'step', tool: 'close_workspace', arguments: {} };
  }
  if (/^(?:open|show)\s+(?:the\s+)?(?:analysis\s+)?workspace\b/.test(lower)) {
    return { kind: 'step', tool: 'open_workspace', arguments: {} };
  }

  // Create/open graph of total energy -> map honestly to built-in Energy Monitor
  if (
    /\b(?:create|open|show)\s+(?:a\s+)?(?:graph|chart|plot|monitor)\s+of\s+total\s+energy\b/.test(lower) ||
    (ctx.workspaceContext && /\b(?:show|open|display|plot|graph)\s+(?:total\s+)?energy(?:\s+(?:against|vs\.?|versus)\s+(?:simulation\s+)?time)?\b/.test(lower))
  ) {
    ctx.lastWorkspacePanel = 'energy-monitor';
    return {
      kind: 'multi',
      note: 'Custom arbitrary-axis graphing is not built yet; opening the built-in Energy & Drift Monitor instead.',
      steps: [
        { tool: 'open_workspace', arguments: {} },
        { tool: 'workspace_open_panel', arguments: { panelType: 'energy-monitor' } },
      ],
    };
  }

  // Open specific workspace panel
  const wsPanel = resolveWorkspacePanel(lower);
  if (wsPanel && /^(?:open|show|focus|create)\b/.test(lower) && (lower.includes('monitor') || lower.includes('window') || lower.includes('workspace') || ctx.workspaceContext)) {
    ctx.lastWorkspacePanel = wsPanel;
    return { kind: 'step', tool: 'workspace_open_panel', arguments: { panelType: wsPanel } };
  }

  // Left / Right side panels
  if (/\b(?:hide|close|collapse)\s+(?:the\s+)?left\s+(?:controls?|panel)\b/.test(lower)) {
    return { kind: 'step', tool: 'set_panel_visibility', arguments: { panel: 'left', visible: false } };
  }
  if (/\b(?:show|open|expand)\s+(?:the\s+)?left\s+(?:controls?|panel)\b/.test(lower)) {
    return { kind: 'step', tool: 'set_panel_visibility', arguments: { panel: 'left', visible: true } };
  }
  if (/\b(?:hide|close|collapse)\s+(?:the\s+)?right\s+(?:telemetry|panel)\b/.test(lower)) {
    return { kind: 'step', tool: 'set_panel_visibility', arguments: { panel: 'right', visible: false } };
  }
  if (/\b(?:show|open|expand)\s+(?:the\s+)?right\s+(?:telemetry|panel)\b/.test(lower)) {
    return { kind: 'step', tool: 'set_panel_visibility', arguments: { panel: 'right', visible: true } };
  }

  // Analysis drawer / tabs
  if (/^(?:close|hide)\s+(?:the\s+)?analysis(?:\s+drawer)?$/.test(lower)) {
    return { kind: 'step', tool: 'close_analysis_drawer', arguments: {} };
  }
  if (/^(?:open|show)\s+(?:the\s+)?analysis(?:\s+drawer)?$/.test(lower)) {
    return { kind: 'step', tool: 'open_analysis_drawer', arguments: {} };
  }
  const analysisTab = resolveAnalysisTab(lower);
  if (
    analysisTab &&
    !lower.includes('enable') &&
    !lower.includes('disable') &&
    !lower.includes('perturbation') &&
    !lower.includes('preset') &&
    /\b(?:show|open|display|switch to|go to|view|tab)\b/.test(lower)
  ) {
    return { kind: 'step', tool: 'set_analysis_tab', arguments: { tab: analysisTab } };
  }

  // Chaos Lab perturbation (target / type / epsilon) / enable / disable
  if (/\b(?:perturbation|epsilon|perturb)\b/.test(lower)) {
    if (/\btarget\b/.test(lower) || /^perturb\s+(?:body\s*(?:1|2|3|one|two|three)|all(?:\s+bodies)?)$/.test(lower)) {
      if (/\ball(?:\s+bodies)?\b/.test(lower)) {
        return { kind: 'step', tool: 'set_chaos_config', arguments: { perturbTarget: 'all' } };
      }
      const idx = resolveBodyIndex(lower, null);
      if (idx != null) {
        return { kind: 'step', tool: 'set_chaos_config', arguments: { perturbTarget: String(idx) } };
      }
      return { kind: 'clarify', question: 'Which perturbation target should I use — Body 1, Body 2, Body 3, or all bodies?' };
    }
    if (/\btype\b/.test(lower)) {
      if (/\bboth\b/.test(lower)) return { kind: 'step', tool: 'set_chaos_config', arguments: { perturbType: 'both' } };
      if (/\bvelocity\b/.test(lower)) return { kind: 'step', tool: 'set_chaos_config', arguments: { perturbType: 'velocity' } };
      if (/\bposition\b/.test(lower)) return { kind: 'step', tool: 'set_chaos_config', arguments: { perturbType: 'position' } };
      return { kind: 'clarify', question: 'Which perturbation type should I use — position, velocity, or both?' };
    }
    const valText = lower.replace(/^.*?(?:to|=|is)\s+/, '').trim();
    const num = parseSpokenNumber(valText);
    if (num != null) {
      return { kind: 'step', tool: 'set_chaos_config', arguments: { epsilon: num } };
    }
    return { kind: 'clarify', question: 'What numerical perturbation epsilon would you like? (Example: 1e-6)' };
  }
  if (/\bchaos(?:\s+lab|\s+comparison)?\s+(?:on|enable|start|activate)\b|\b(?:enable|start|turn on)\s+(?:the\s+)?chaos(?:\s+lab|\s+comparison)?\b/.test(lower)) {
    return { kind: 'step', tool: 'enable_chaos_lab', arguments: {} };
  }
  if (/\bchaos(?:\s+lab|\s+comparison)?\s+(?:off|disable|stop)\b|\b(?:disable|turn off)\s+(?:the\s+)?chaos(?:\s+lab|\s+comparison)?\b/.test(lower)) {
    return { kind: 'step', tool: 'disable_chaos_lab', arguments: {} };
  }

  // Time reversal
  if (/\b(?:flip|reverse)\s+(?:all\s+)?velocit(?:y|ies)\b|\btime\s+reversal\b/.test(lower)) {
    return { kind: 'step', tool: 'flip_velocities', arguments: {} };
  }

  // Integrator switch
  const integ = resolveIntegrator(lower);
  if (
    integ &&
    (/\b(?:integrator|switch|use|set|change)\b/.test(lower) ||
      ['rk4', 'verlet', 'yoshida4', 'yoshida', 'euler', 'velocity verlet'].includes(lower))
  ) {
    return { kind: 'step', tool: 'set_integrator', arguments: { integrator: integ.id } };
  }

  // Timestep / dt
  const dtMatch = lower.match(/\b(?:timestep|time\s*step|dt)(?:\s+to|\s*=|\s+)?\s+(.+)$/);
  if (dtMatch && !lower.includes('adaptive')) {
    const val = parseSpokenNumber(dtMatch[1]);
    if (val != null) {
      return { kind: 'step', tool: 'set_timestep', arguments: { dt: val } };
    }
  }

  // Adaptive DT toggles & parameters
  const adaptTolMatch = lower.match(/\badaptive\s+(?:tolerance|tol)(?:\s+to|\s*=)?\s+(.+)$/);
  if (adaptTolMatch) {
    const tol = parseSpokenNumber(adaptTolMatch[1]);
    if (tol != null) {
      return { kind: 'step', tool: 'set_adaptive_integration', arguments: { tolerance: tol } };
    }
  }
  if (/\b(?:enable|turn on)\s+adaptive(?:\s+(?:dt|timestep|integration))?\b/.test(lower)) {
    return { kind: 'step', tool: 'set_adaptive_integration', arguments: { enabled: true } };
  }
  if (/\b(?:disable|turn off)\s+adaptive(?:\s+(?:dt|timestep|integration))?\b/.test(lower)) {
    return { kind: 'step', tool: 'set_adaptive_integration', arguments: { enabled: false } };
  }

  // Speed
  if (/^(?:double|twice)\s+(?:the\s+)?(?:simulation\s+)?speed$/.test(lower)) {
    const cur = Number(ctx.snapshot?.simulation?.speed);
    if (Number.isFinite(cur) && cur > 0) {
      return { kind: 'step', tool: 'set_simulation_speed', arguments: { speed: Math.min(100, Number((cur * 2).toFixed(4))) } };
    }
  }
  if (/^(?:halve|half)\s+(?:the\s+)?(?:simulation\s+)?speed$/.test(lower)) {
    const cur = Number(ctx.snapshot?.simulation?.speed);
    if (Number.isFinite(cur) && cur > 0) {
      return { kind: 'step', tool: 'set_simulation_speed', arguments: { speed: Math.max(0.05, Number((cur * 0.5).toFixed(4))) } };
    }
  }
  const speedMatch = lower.match(/(?:set\s+)?speed(?:\s+to|\s*=)?\s+(.+)$/);
  if (speedMatch) {
    const val = parseSpokenNumber(speedMatch[1]);
    if (val != null) {
      return { kind: 'step', tool: 'set_simulation_speed', arguments: { speed: val } };
    }
  }

  // Body selection
  if (/^(?:select|inspect|pick)\s+/.test(lower)) {
    const idx = resolveBodyIndex(lower, null);
    if (idx != null) {
      ctx.lastBodyIndex = idx;
      return { kind: 'step', tool: 'select_body', arguments: { bodyIndex: idx } };
    }
    return { kind: 'clarify', question: 'Which body should I select — Body 1, Body 2, or Body 3?' };
  }

  // Body mass modifications (including "reduce its mass to half", "halve the mass of body 2", "body two's mass to 2", scientific notation)
  const normalizedMassClause = lower.replace(/'s\b/g, '');
  const massOfMatch = normalizedMassClause.match(
    /^(?:reduce|set|halve|double|increase|change)\s+(?:the\s+)?mass\s+(?:of\s+)?(?:body\s*)?([123]|one|two|three|it|this|selected)(?:\s+(?:to|by|=)\s+(.+))?$/
  );
  if (massOfMatch) {
    const explicitIdx = /^(?:it|this|selected)$/.test(massOfMatch[1])
      ? null
      : resolveBodyIndex(`body ${massOfMatch[1]}`, null);
    const idx = explicitIdx ?? ctx.lastBodyIndex ?? ctx.snapshot?.simulation?.selectedBody ?? 0;
    const currentMass = Number(ctx.snapshot?.simulation?.masses?.[idx]);
    const rhs = (massOfMatch[2] || '').trim();
    if (/^(?:halve)/.test(normalizedMassClause) || rhs === 'half' || rhs === 'one half') {
      if (Number.isFinite(currentMass) && currentMass > 0) {
        ctx.lastBodyIndex = idx;
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: Number((currentMass * 0.5).toFixed(6)) } };
      }
    } else if (/^(?:double)/.test(normalizedMassClause) || rhs === 'double' || rhs === 'twice') {
      if (Number.isFinite(currentMass) && currentMass > 0) {
        ctx.lastBodyIndex = idx;
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: Number((currentMass * 2).toFixed(6)) } };
      }
    } else if (rhs) {
      const val = parseSpokenNumber(rhs);
      if (val != null) {
        ctx.lastBodyIndex = idx;
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: val } };
      }
    }
  }
  const massRelMatch = normalizedMassClause.match(
    /(?:reduce|set|halve|double|increase|change)\s+(?:its|the|body\s*(?:1|2|3|one|two|three))?(?:\s+)?mass(?:\s+(?:to|by|=)\s+(.+))?$/
  );
  if (massRelMatch && (normalizedMassClause.includes('mass') || normalizedMassClause.includes('halve') || normalizedMassClause.includes('double'))) {
    const explicitIdx = resolveBodyIndex(normalizedMassClause, null);
    const idx = explicitIdx ?? ctx.lastBodyIndex ?? ctx.snapshot?.simulation?.selectedBody ?? 0;
    const currentMass = Number(ctx.snapshot?.simulation?.masses?.[idx]);
    const rhs = (massRelMatch[1] || '').trim();
    if (/^(?:halve)/.test(normalizedMassClause) || rhs === 'half' || rhs === 'one half') {
      if (Number.isFinite(currentMass) && currentMass > 0) {
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: Number((currentMass * 0.5).toFixed(6)) } };
      }
    } else if (/^(?:double)/.test(normalizedMassClause) || rhs === 'double' || rhs === 'twice') {
      if (Number.isFinite(currentMass) && currentMass > 0) {
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: Number((currentMass * 2).toFixed(6)) } };
      }
    } else if (rhs) {
      const val = parseSpokenNumber(rhs);
      if (val != null) {
        return { kind: 'step', tool: 'set_body_mass', arguments: { bodyIndex: idx, mass: val } };
      }
    }
  }

  // Presets (note: check after integrator/chaos so "chaos lab" doesn't load chaos preset)
  const preset = resolvePreset(lower);
  if (
    preset &&
    !lower.includes('chaos lab') &&
    !lower.includes('chaos comparison') &&
    (/\b(?:load|set|switch to|use|preset|orbit|configuration)\b/.test(lower) ||
      ['figure 8', 'figure-8', 'figure8', 'figure eight', 'triangle', 'lagrange'].includes(lower))
  ) {
    return { kind: 'step', tool: 'load_simulation_preset', arguments: { presetKey: preset.id } };
  }

  // Camera
  if (/\breset\s+camera\b/.test(lower)) {
    return { kind: 'step', tool: 'reset_camera', arguments: {} };
  }
  const camMode = resolveCameraMode(lower);
  if (camMode && (lower.includes('camera') || lower.includes('view') || lower.includes('follow') || lower.includes('orbit'))) {
    return { kind: 'step', tool: 'set_camera_mode', arguments: { mode: camMode } };
  }

  // Visual toggles
  const toggleSpecs = [
    { re: /\btrails?\b/, tool: 'toggle_trails' },
    { re: /\bvectors?\b/, tool: 'toggle_vectors' },
    { re: /\baxes?\b/, tool: 'toggle_axes' },
    { re: /\blabels?\b/, tool: 'toggle_labels' },
    { re: /\b(?:center of mass|com\s+marker)\b/, tool: 'toggle_com_marker' },
    { re: /\b(?:potential\s+relief|space\s*grid)\b/, tool: 'toggle_potential_relief' },
    { re: /\blagrange(?:\s+points?)?\b/, tool: 'toggle_lagrange_points' },
    { re: /\bftle(?:\s+trails?)?\b/, tool: 'toggle_ftle_trails' },
    { re: /\bgrid\b/, tool: 'toggle_grid' },
  ];
  if (/\bclear\s+trails?\b/.test(lower)) {
    return { kind: 'step', tool: 'clear_trails', arguments: {} };
  }
  for (const spec of toggleSpecs) {
    if (spec.re.test(lower)) {
      if (/\b(?:off|disable|hide|turn off)\b/.test(lower)) {
        return { kind: 'step', tool: spec.tool, arguments: { enabled: false } };
      }
      if (/\b(?:on|enable|show|turn on|activate)\b/.test(lower)) {
        return { kind: 'step', tool: spec.tool, arguments: { enabled: true } };
      }
    }
  }

  // Field visualization mode
  if (/\bfield\b/.test(lower) && /\b(?:mode|set|show|switch|use)\b/.test(lower)) {
    if (lower.includes('off') || lower.includes('hide')) return { kind: 'step', tool: 'set_field_mode', arguments: { mode: 'off' } };
    if (lower.includes('lines')) return { kind: 'step', tool: 'set_field_mode', arguments: { mode: 'lines' } };
    if (lower.includes('vectors')) return { kind: 'step', tool: 'set_field_mode', arguments: { mode: 'vectors' } };
    if (lower.includes('particles')) return { kind: 'step', tool: 'set_field_mode', arguments: { mode: 'particles' } };
    if (lower.includes('potential') || lower.includes('contour')) return { kind: 'step', tool: 'set_field_mode', arguments: { mode: 'potential' } };
  }

  // Audio mute/unmute
  if (/\bunmute(?:\s+audio)?\b/.test(lower)) {
    return { kind: 'step', tool: 'toggle_audio_mute', arguments: { muted: false } };
  }
  if (/\bmute(?:\s+audio)?\b/.test(lower)) {
    return { kind: 'step', tool: 'toggle_audio_mute', arguments: { muted: true } };
  }

  // Navigation to allowlisted routes
  if (/\b(?:open|go to|navigate to)\s+(?:the\s+)?(?:learning|learn)\s+page\b/.test(lower)) {
    return { kind: 'step', tool: 'navigate_route', arguments: { route: '/learn' } };
  }
  if (/\b(?:open|go to|navigate to)\s+(?:the\s+)?science\s+page\b/.test(lower)) {
    return { kind: 'step', tool: 'navigate_route', arguments: { route: '/science' } };
  }
  if (/\b(?:open|go to|navigate to)\s+(?:the\s+)?guide\s+page\b/.test(lower)) {
    return { kind: 'step', tool: 'navigate_route', arguments: { route: '/guide' } };
  }

  // Ambiguous mutating phrasing -> ask clarifying question rather than guessing
  if (/^(?:change|adjust|update|modify)\s+(?:that|it|this|something)$/.test(lower)) {
    return { kind: 'clarify', question: 'Which specific parameter would you like to change (for example: speed, integrator, timestep, or body mass)?' };
  }

  return null;
}

/**
 * Plan a finalized user utterance against the current app state snapshot.
 */
export function planUtterance(rawText, { snapshot = null, hasPendingConfirmation = false, memory = {} } = {}) {
  const rawCleaned = stripWakeWord(sanitizeUtterance(rawText));
  if (!rawCleaned) {
    return { intent: 'empty', steps: [], notes: [] };
  }

  // Prompt injection defense (check raw input before normalization)
  if (isPromptInjectionAttempt(rawCleaned)) {
    return {
      intent: 'rejected',
      reason: 'Input contains disallowed instruction-override or script-like patterns and was ignored.',
      steps: [],
      notes: [],
    };
  }

  // Normalize Hindi (Devanagari), Romanised Hindi, and Hinglish phrasing while preserving tech terms
  const normResult = normalizeMultilingualCommand(rawCleaned);
  const cleaned = stripWakeWord(normResult.normalized || rawCleaned);
  if (!cleaned) {
    return { intent: 'empty', steps: [], notes: [] };
  }

  const lower = cleaned.toLowerCase();

  // Immediate stop / barge-in / silence
  if (/^(?:stop\s+speaking|be\s+quiet|quiet|silence|cancel|abort|stop\s+all|never\s*mind|stop\s+everything)(?:[.!].*)?$/.test(lower)) {
    return { intent: 'stop', steps: [], notes: [] };
  }

  // Undo / redo
  const undoMatch = lower.match(/^undo(?:\s+(?:that|the\s+last(?:\s+(\d+|one|two|three))?(?:\s+changes?|\s+actions?)?))?$/);
  if (undoMatch) {
    const count = undoMatch[1] ? Math.max(1, Math.min(5, parseSpokenNumber(undoMatch[1]) || 1)) : 1;
    return { intent: 'undo', count, steps: [], notes: [] };
  }
  if (/^redo(?:\s+that)?$/.test(lower)) {
    return { intent: 'redo', steps: [], notes: [] };
  }

  // Bound confirmation yes/no AND "no, <correction>" when a pending confirmation exists
  let cancelPending = false;
  let effectiveCleaned = cleaned;
  if (hasPendingConfirmation) {
    if (/^(?:yes|confirm|proceed|go\s+ahead|apply(?:\s+it)?|do\s+it|approved?)$/.test(lower)) {
      return { intent: 'confirm_yes', steps: [], notes: [] };
    }
    if (/^(?:no|cancel|deny|abort|don'?t|do\s+not|stop)$/.test(lower)) {
      return { intent: 'confirm_no', steps: [], notes: [] };
    }
    const corrMatch = cleaned.match(/^(?:no|nope|cancel|don'?t|wait)[,;.\s]+(.+)$/i);
    if (corrMatch && corrMatch[1].trim()) {
      cancelPending = true;
      effectiveCleaned = corrMatch[1].trim();
    }
  }

  // Detect explicit read-only constraint anywhere in utterance
  const effectiveLower = effectiveCleaned.toLowerCase();
  const forbidMutations = /\bdo\s+not\s+change\s+anything\b|\bread[- ]only\b|\bdon'?t\s+modify\b/.test(effectiveLower);

  const clauses = splitClauses(effectiveCleaned);
  const ctx = {
    snapshot,
    forbidMutations,
    lastBodyIndex: memory.lastBodyIndex ?? null,
    lastWorkspacePanel: memory.lastWorkspacePanel ?? null,
    workspaceContext: effectiveLower.includes('workspace'),
  };

  const rawSteps = [];
  const notes = cancelPending ? ['Cancelled pending action and applied your correction.'] : [];
  const llmQuestions = [];
  let unsupportedReason = null;
  let clarifyQuestion = null;

  for (const clause of clauses) {
    if (/\b(?:do\s+not\s+change\s+anything|don'?t\s+modify(?:\s+anything)?)\b/i.test(clause)) {
      continue;
    }
    const parsed = parseSingleClause(clause, ctx);
    if (!parsed) {
      llmQuestions.push(clause);
      continue;
    }
    if (parsed.kind === 'step') {
      const check = validateToolCall(parsed.tool, parsed.arguments);
      if (!check.ok) {
        return {
          intent: 'invalid',
          reason: `Rejected "${parsed.tool}": ${check.reason}`,
          steps: [],
          notes,
          cancelPending,
        };
      }
      const toolDef = getTool(parsed.tool);
      rawSteps.push({
        tool: parsed.tool,
        arguments: check.args,
        risk: toolDef.risk,
        requiresConfirmationByDefault: toolDef.requiresConfirmationByDefault,
      });
    } else if (parsed.kind === 'multi') {
      if (parsed.note) notes.push(parsed.note);
      for (const s of parsed.steps) {
        const check = validateToolCall(s.tool, s.arguments);
        if (check.ok) {
          const toolDef = getTool(s.tool);
          rawSteps.push({
            tool: s.tool,
            arguments: check.args,
            risk: toolDef.risk,
            requiresConfirmationByDefault: toolDef.requiresConfirmationByDefault,
          });
        }
      }
    } else if (parsed.kind === 'llm_question') {
      llmQuestions.push(parsed.text);
    } else if (parsed.kind === 'note_or_unsupported') {
      notes.push(parsed.reason);
      if (!unsupportedReason) unsupportedReason = parsed.reason;
    } else if (parsed.kind === 'unsupported') {
      unsupportedReason = parsed.reason;
    } else if (parsed.kind === 'clarify') {
      clarifyQuestion = parsed.question;
    } else if (parsed.kind === 'blocked_read_only') {
      notes.push(`Skipped "${parsed.text}" because you requested no changes.`);
    }
  }

  if (rawSteps.length === 0) {
    if (llmQuestions.length > 0) {
      return {
        intent: 'llm_fallback',
        text: llmQuestions.join(' '),
        steps: [],
        notes,
        cancelPending,
      };
    }
    if (clarifyQuestion) {
      return { intent: 'clarify', question: clarifyQuestion, steps: [], notes, cancelPending };
    }
    if (unsupportedReason) {
      return { intent: 'unsupported', reason: unsupportedReason, steps: [], notes, cancelPending };
    }
    return {
      intent: 'llm_fallback',
      text: effectiveCleaned,
      steps: [],
      notes,
      cancelPending,
    };
  }

  const steps = optimizePlanSteps(rawSteps);
  const allReadOnly = steps.every((s) => s.risk === 'read_only');

  return {
    intent: allReadOnly
      ? 'read_query'
      : steps.length > 1
        ? 'compound_command'
        : 'direct_command',
    steps,
    followUpQuestion: llmQuestions.length > 0 ? llmQuestions.join(' ') : null,
    expectedRevision: snapshot?.revision ?? null,
    cancelPending,
    memoryPatch: {
      ...(ctx.lastBodyIndex != null ? { lastBodyIndex: ctx.lastBodyIndex } : {}),
      ...(ctx.lastWorkspacePanel ? { lastWorkspacePanel: ctx.lastWorkspacePanel } : {}),
    },
    notes,
  };
}
