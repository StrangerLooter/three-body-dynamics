/**
 * Progressive-Enhancement WebMCP Adapter (experimental browser API).
 * Only registers allowlisted read/control tools when explicitly enabled AND
 * navigator.modelContext.registerTool exists. Internal ToolRegistry remains authoritative.
 */

import { exportAsMcpToolList } from '../tools/toolRegistry.js';

export function isWebMcpSupported() {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.modelContext && typeof navigator.modelContext.registerTool === 'function')
  );
}

export function registerWebMcpTools(runtime, { enabled = false } = {}) {
  if (!enabled || !isWebMcpSupported() || !runtime) {
    return { registered: 0, supported: isWebMcpSupported(), reason: enabled ? 'WebMCP unsupported' : 'Disabled by default' };
  }

  let registered = 0;
  for (const toolDef of exportAsMcpToolList()) {
    try {
      navigator.modelContext.registerTool({
        name: toolDef.name,
        description: toolDef.description,
        inputSchema: toolDef.inputSchema,
        execute: async (args) => {
          const res = await runtime.executeDirectTool(toolDef.name, args || {}, { speak: false });
          return {
            content: [{ type: 'text', text: JSON.stringify(res) }],
          };
        },
      });
      registered++;
    } catch (_e) {
      /* skip tool if browser rejects experimental registration */
    }
  }

  return { registered, supported: true };
}
