/**
 * Deterministic natural-language command parser & tool permission policy.
 * Distinguishes read-only, low-impact reversible, and high-impact mutations.
 */

export const TOOL_ALLOWLIST = [
  'get_simulation_snapshot',
  'get_selected_body_data',
  'list_available_presets',
  'get_integrator_information',
  'play_simulation',
  'pause_simulation',
  'step_simulation',
  'set_simulation_speed',
  'set_integrator',
  'toggle_trails',
  'set_camera_mode',
  'load_simulation_preset',
  'reset_simulation',
  'set_body_mass',
];

export const HIGH_IMPACT_TOOLS = new Set([
  'load_simulation_preset',
  'reset_simulation',
  'set_body_mass',
]);

export function classifyToolRisk(toolName) {
  if (!TOOL_ALLOWLIST.includes(toolName)) return 'disallowed';
  if (toolName.startsWith('get_') || toolName.startsWith('list_')) return 'read_only';
  if (HIGH_IMPACT_TOOLS.has(toolName)) return 'high_impact';
  return 'low_impact';
}

export function validateToolProposal(proposal) {
  if (!proposal || typeof proposal !== 'object') return { valid: false, reason: 'Invalid proposal object.' };
  const { name, arguments: args } = proposal;
  const risk = classifyToolRisk(name);
  if (risk === 'disallowed') return { valid: false, reason: `Tool "${name}" is not allowlisted.` };
  if (args != null && typeof args !== 'object') return { valid: false, reason: 'Tool arguments must be an object.' };
  return { valid: true, risk, name, arguments: args || {} };
}

export function parseNaturalLanguageCommand(query, actions = {}) {
  if (!query || typeof query !== 'string') return null;
  const q = query.trim();
  const lower = q.toLowerCase();

  // Do not treat questions as simulation commands
  if (
    lower.endsWith('?') ||
    /^(what|why|how|when|where|which|who|explain|tell me|describe|derive|can you|could you|is |are |does )\b/.test(lower)
  ) {
    return null;
  }

  // Pause
  if (
    lower === 'pause' ||
    lower === 'stop' ||
    lower === 'pause simulation' ||
    lower === 'freeze' ||
    lower === 'halt'
  ) {
    if (actions.pause) {
      actions.pause();
      return '⏸ **Action Executed**: Simulation paused.';
    }
  }

  // Play / Resume
  if (
    lower === 'run' ||
    lower === 'play' ||
    lower === 'start' ||
    lower === 'resume' ||
    lower === 'go' ||
    lower === 'run simulation' ||
    lower === 'start simulation' ||
    lower === 'resume simulation'
  ) {
    if (actions.play) {
      actions.play();
      return '▶ **Action Executed**: Simulation running.';
    }
  }

  // Reset
  if (lower === 'reset' || lower === 'restart' || lower === 'reset simulation' || lower === 'reset to initial') {
    if (actions.reset) {
      actions.reset();
      return '⟲ **Action Executed**: Simulation reset to initial conditions.';
    }
  }

  // Step forward
  if (lower === 'step' || lower === 'step forward' || lower === 'single step' || lower === 'next step') {
    if (actions.step) {
      actions.step();
      return '⏭ **Action Executed**: Stepped simulation forward by 1 frame.';
    }
  }

  // Speed adjustments
  const speedMatch = lower.match(/^(?:set\s+)?speed(?:\s+to)?\s+(\d+(?:\.\d+)?)x?$/);
  if (speedMatch) {
    const val = parseFloat(speedMatch[1]);
    if (val >= 0.05 && val <= 100) {
      if (actions.setSpeed) {
        actions.setSpeed(val);
        return `⏩ **Action Executed**: Simulation speed set to **${val}×**.`;
      }
    } else {
      return `⚠ Invalid speed **${val}×**. Allowed range is \`0.1×\` to \`100×\`.`;
    }
  }

  // Load presets
  const isPresetCommand =
    lower.startsWith('load ') ||
    lower.startsWith('set ') ||
    lower.startsWith('switch to ') ||
    lower.startsWith('use ') ||
    lower.startsWith('run ') ||
    lower.includes('preset') ||
    lower.includes('configuration') ||
    ['figure 8', 'figure-8', 'figure8', 'triangle', 'lagrange', 'solar system', 'hierarchical', 'chaos', 'restricted', 'sun earth jupiter'].some((k) => lower === k);

  if (isPresetCommand) {
    const shouldRun = lower.includes('and run') || lower.includes('and start') || lower.startsWith('run ');
    const presetAliases = [
      { keys: ['figure-8', 'figure 8', 'figure8', 'figure eight'], id: 'figureEight', label: 'Figure-8 Periodic Orbit' },
      { keys: ['triangle', 'equilateral', 'lagrange'], id: 'lagrangeTriangle', label: 'Lagrange Equilateral Triangle' },
      { keys: ['sun earth jupiter', 'sun-earth-jupiter', 'real units', 'au/yr'], id: 'sunEarthJupiter', label: 'Sun–Earth–Jupiter (AU / Msun / yr)' },
      { keys: ['jpl', 'j2000', 'horizons'], id: 'solarSystemJPL', label: 'Solar System (JPL J2000.0)' },
      { keys: ['solar', 'sun'], id: 'solarSystem', label: 'Solar System Analogue' },
      { keys: ['hierarchical', 'triple'], id: 'hierarchical', label: 'Hierarchical Triple' },
      { keys: ['chaos', 'equal-mass', 'equal mass'], id: 'chaos', label: 'Equal-Mass Chaos' },
      { keys: ['restricted', 'cr3bp'], id: 'restricted', label: 'Restricted Three-Body (CR3BP)' },
    ];
    for (const p of presetAliases) {
      if (p.keys.some((k) => lower.includes(k))) {
        if (actions.loadPreset) {
          actions.loadPreset(p.id);
          if (shouldRun && actions.play) {
            actions.play();
            return `🌌 **Action Executed**: Loaded **${p.label}** and started the simulation.`;
          }
          return `🌌 **Action Executed**: Loaded **${p.label}**.`;
        }
      }
    }
  }

  // Integrator switching
  if (
    lower.includes('integrator') ||
    lower.startsWith('switch to') ||
    lower.startsWith('use ') ||
    lower.startsWith('set integrator') ||
    ['rk4', 'verlet', 'yoshida4', 'yoshida', 'euler'].includes(lower)
  ) {
    if (lower.includes('yoshida')) {
      if (actions.setIntegrator) {
        actions.setIntegrator('yoshida4');
        return '⚙ **Action Executed**: Integrator changed to Yoshida 4th-Order (Symplectic $O(dt^4)$).';
      }
    } else if (lower.includes('verlet')) {
      if (actions.setIntegrator) {
        actions.setIntegrator('verlet');
        return '⚙ **Action Executed**: Integrator changed to Velocity Verlet (Symplectic $O(dt^2)$).';
      }
    } else if (lower.includes('euler')) {
      if (actions.setIntegrator) {
        actions.setIntegrator('euler');
        return '⚙ **Action Executed**: Integrator changed to Euler (First Order $O(dt)$).';
      }
    } else if (lower.includes('rk4') || lower.includes('runge')) {
      if (actions.setIntegrator) {
        actions.setIntegrator('rk4');
        return '⚙ **Action Executed**: Integrator changed to Runge-Kutta 4th Order ($O(dt^4)$).';
      }
    }
  }

  // Trails toggle
  if (lower.match(/\btrails?\s+(?:on|enable|show|activate)\b/i) || lower === 'enable trails') {
    if (actions.setTrails) {
      actions.setTrails(true);
      return '✨ **Action Executed**: Trajectory trails enabled.';
    }
  }
  if (lower.match(/\btrails?\s+(?:off|disable|hide)\b/i) || lower === 'disable trails') {
    if (actions.setTrails) {
      actions.setTrails(false);
      return '✨ **Action Executed**: Trajectory trails hidden.';
    }
  }

  // Chaos Lab toggle
  if (lower.match(/\bchaos(?:\s+lab)?\s+(?:on|enable|start|activate)\b/i) || lower === 'enable chaos') {
    if (actions.enableChaos) {
      actions.enableChaos();
      return '🦋 **Action Executed**: Chaos Lab twin-system divergence initialized.';
    }
  }
  if (lower.match(/\bchaos(?:\s+lab)?\s+(?:off|disable|stop)\b/i) || lower === 'disable chaos') {
    if (actions.disableChaos) {
      actions.disableChaos();
      return '🦋 **Action Executed**: Chaos Lab disabled.';
    }
  }

  // Vectors & Lagrange toggles
  if (lower.match(/\bvectors?\s+(?:on|enable|show)\b/i)) {
    if (actions.setVectors) {
      actions.setVectors(true);
      return '↗ **Action Executed**: Velocity/acceleration vectors enabled.';
    }
  }
  if (lower.match(/\bvectors?\s+(?:off|disable|hide)\b/i)) {
    if (actions.setVectors) {
      actions.setVectors(false);
      return '↗ **Action Executed**: Vectors hidden.';
    }
  }
  if (lower.match(/\blagrange\s+(?:on|enable|show)\b/i)) {
    if (actions.setLagrange) {
      actions.setLagrange(true);
      return '✦ **Action Executed**: Lagrange points ($L_1\\text{–}L_5$) enabled.';
    }
  }
  if (lower.match(/\blagrange\s+(?:off|disable|hide)\b/i)) {
    if (actions.setLagrange) {
      actions.setLagrange(false);
      return '✦ **Action Executed**: Lagrange points hidden.';
    }
  }

  // Mass modification
  const massMatch = lower.match(/(?:set\s+)?mass\s+(?:of\s+)?(?:body\s*)?([123])\s+(?:to|=)\s+(\d+(?:\.\d+)?)/i);
  if (massMatch) {
    const idx = parseInt(massMatch[1], 10) - 1;
    const val = parseFloat(massMatch[2]);
    if (val >= 0.001 && val <= 100) {
      if (actions.setMass) {
        actions.setMass(idx, val);
        return `⚖ **Action Executed**: Body ${idx + 1} mass updated to **${val}**.`;
      }
    } else {
      return `⚠ Mass out of bounds (${val}). Supported range is \`0.001\` to \`100.0\`.`;
    }
  }

  // Audio toggle
  if (lower.includes('mute audio') || lower === 'mute') {
    if (actions.setAudio) {
      actions.setAudio(true);
      return '🔇 **Action Executed**: Gravitational sonification muted.';
    }
  }
  if (lower.includes('unmute audio') || lower === 'unmute') {
    if (actions.setAudio) {
      actions.setAudio(false);
      return '🔊 **Action Executed**: Gravitational sonification unmuted.';
    }
  }

  // Explicit command prefixes that didn't match anything valid
  if (lower.startsWith('set ') || lower.startsWith('switch to ') || lower.startsWith('load ')) {
    return (
      `⚠ **Unrecognized or ambiguous command**: \`${q}\`\n\n` +
      `Supported commands include:\n` +
      `• Playback: \`play\`, \`pause\`, \`reset\`, \`step\`, \`speed 2\`\n` +
      `• Presets: \`load figure-8\`, \`load triangle\`, \`load solar system\`, \`load sun earth jupiter\`\n` +
      `• Integrator: \`integrator rk4\`, \`integrator verlet\`, \`integrator yoshida4\`, \`integrator euler\`\n` +
      `• Toggles: \`trails on\`, \`chaos lab on\`, \`vectors on\`, \`lagrange on\`, \`mute\`\n` +
      `• Masses: \`set mass of body 1 to 2.5\``
    );
  }

  return null;
}
