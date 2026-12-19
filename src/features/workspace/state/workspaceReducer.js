/**
 * Pure Workspace Window Manager reducer + versioned layout persistence.
 * Stores layout & window presentation only — never simulation physics state.
 */

import { PANEL_CATALOG, WORKSPACE_PRESETS } from '../config/panelRegistry.js';

export const WORKSPACE_STORAGE_KEY = 'three_body_workspace_layout_v1';
export const WORKSPACE_SCHEMA_VERSION = 1;

export function clampWindowBounds(win, viewport = { width: 1280, height: 720 }) {
  const minW = win.constraints?.minWidth || 280;
  const minH = win.constraints?.minHeight || 180;
  const maxW = Math.max(minW, viewport.width - 16);
  const maxH = Math.max(minH, viewport.height - 120);

  const width = Math.max(minW, Math.min(maxW, win.size?.width || minW));
  const height = Math.max(minH, Math.min(maxH, win.size?.height || minH));
  const maxX = Math.max(8, viewport.width - Math.min(width, 160));
  const maxY = Math.max(8, viewport.height - 150);

  const x = Math.max(8, Math.min(maxX, win.position?.x ?? 20));
  const y = Math.max(8, Math.min(maxY, win.position?.y ?? 20));

  return {
    ...win,
    position: { x, y },
    size: { width, height },
  };
}

export function createWindowFromType(type, overrides = {}, zIndex = 10) {
  const def = PANEL_CATALOG[type];
  if (!def) return null;
  return {
    id: overrides.id || type,
    type: def.type,
    title: def.title,
    minimized: Boolean(overrides.minimized),
    maximized: Boolean(overrides.maximized),
    zIndex,
    position: overrides.position ? { ...overrides.position } : { x: 24, y: 20 },
    size: overrides.size ? { ...overrides.size } : { ...def.defaultSize },
    constraints: { ...def.minSize },
  };
}

export function buildPresetState(presetKey = 'missionOverview') {
  const preset = WORKSPACE_PRESETS[presetKey] || WORKSPACE_PRESETS.missionOverview;
  let z = 10;
  const windows = preset.windows
    .map((w) => createWindowFromType(w.type, w, ++z))
    .filter(Boolean);
  return {
    schemaVersion: WORKSPACE_SCHEMA_VERSION,
    activeScreen: 'grid',
    presetKey: preset.key,
    nextZ: z + 1,
    windows,
  };
}

export function workspaceReducer(state, action) {
  switch (action.type) {
    case 'SET_SCREEN':
      return { ...state, activeScreen: action.screen || 'grid' };

    case 'OPEN_PANEL': {
      const existing = state.windows.find((w) => w.type === action.panelType);
      const nextZ = state.nextZ + 1;
      if (existing) {
        return {
          ...state,
          nextZ,
          windows: state.windows.map((w) =>
            w.id === existing.id ? { ...w, minimized: false, zIndex: nextZ } : w
          ),
        };
      }
      const offset = (state.windows.length % 5) * 28;
      const win = createWindowFromType(
        action.panelType,
        { position: { x: 32 + offset, y: 24 + offset } },
        nextZ
      );
      if (!win) return state;
      return {
        ...state,
        nextZ,
        windows: [...state.windows, win],
      };
    }

    case 'CLOSE_WINDOW':
      return {
        ...state,
        windows: state.windows.filter((w) => w.id !== action.id),
      };

    case 'MINIMIZE_WINDOW':
      return {
        ...state,
        windows: state.windows.map((w) =>
          w.id === action.id ? { ...w, minimized: true, maximized: false } : w
        ),
      };

    case 'RESTORE_WINDOW': {
      const nextZ = state.nextZ + 1;
      return {
        ...state,
        nextZ,
        windows: state.windows.map((w) =>
          w.id === action.id ? { ...w, minimized: false, zIndex: nextZ } : w
        ),
      };
    }

    case 'TOGGLE_MAXIMIZE_WINDOW': {
      const nextZ = state.nextZ + 1;
      return {
        ...state,
        nextZ,
        windows: state.windows.map((w) =>
          w.id === action.id ? { ...w, maximized: !w.maximized, minimized: false, zIndex: nextZ } : w
        ),
      };
    }

    case 'FOCUS_WINDOW': {
      const nextZ = state.nextZ + 1;
      return {
        ...state,
        nextZ,
        windows: state.windows.map((w) => (w.id === action.id ? { ...w, zIndex: nextZ } : w)),
      };
    }

    case 'MOVE_WINDOW':
      return {
        ...state,
        windows: state.windows.map((w) =>
          w.id === action.id
            ? clampWindowBounds({ ...w, position: action.position }, action.viewport)
            : w
        ),
      };

    case 'RESIZE_WINDOW':
      return {
        ...state,
        windows: state.windows.map((w) =>
          w.id === action.id
            ? clampWindowBounds({ ...w, size: action.size }, action.viewport)
            : w
        ),
      };

    case 'TOGGLE_PIN_WINDOW':
      return {
        ...state,
        windows: state.windows.map((w) => (w.id === action.id ? { ...w, pinned: !w.pinned } : w)),
      };

    case 'TILE_WINDOWS': {
      const vp = action.viewport || { width: 1280, height: 720 };
      const openWins = state.windows.filter((w) => !w.minimized);
      if (openWins.length === 0) return state;
      const cols = Math.ceil(Math.sqrt(openWins.length));
      const rows = Math.ceil(openWins.length / cols);
      const usableW = Math.max(320, vp.width - 24);
      const usableH = Math.max(240, vp.height - 170);
      const cellW = Math.floor((usableW - (cols - 1) * 12) / cols);
      const cellH = Math.floor((usableH - (rows - 1) * 12) / rows);
      let idx = 0;
      return {
        ...state,
        windows: state.windows.map((w) => {
          if (w.minimized) return w;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          idx++;
          return clampWindowBounds(
            {
              ...w,
              maximized: false,
              position: { x: 12 + col * (cellW + 12), y: 12 + row * (cellH + 12) },
              size: { width: cellW, height: cellH },
            },
            vp
          );
        }),
      };
    }

    case 'CASCADE_WINDOWS': {
      const vp = action.viewport || { width: 1280, height: 720 };
      let idx = 0;
      return {
        ...state,
        windows: state.windows.map((w) => {
          if (w.minimized) return w;
          const step = (idx % 6) * 32;
          idx++;
          return clampWindowBounds(
            {
              ...w,
              maximized: false,
              position: { x: 24 + step, y: 16 + step },
            },
            vp
          );
        }),
      };
    }

    case 'APPLY_PRESET':
      return buildPresetState(action.presetKey);

    case 'RESET_LAYOUT':
      return buildPresetState('missionOverview');

    default:
      return state;
  }
}

export function validateAndMigrateLayout(raw, viewport) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.windows)) {
      return buildPresetState('missionOverview');
    }
    const seenIds = new Set();
    let maxZ = 10;
    const validWindows = [];
    for (const item of parsed.windows) {
      if (!item || typeof item !== 'object' || !PANEL_CATALOG[item.type]) continue;
      const win = createWindowFromType(item.type, item, Number(item.zIndex) || ++maxZ);
      if (!win || seenIds.has(win.id)) continue;
      seenIds.add(win.id);
      maxZ = Math.max(maxZ, win.zIndex);
      validWindows.push(viewport ? clampWindowBounds(win, viewport) : win);
    }
    if (validWindows.length === 0) return buildPresetState('missionOverview');
    return {
      schemaVersion: WORKSPACE_SCHEMA_VERSION,
      activeScreen: parsed.activeScreen || 'grid',
      presetKey: WORKSPACE_PRESETS[parsed.presetKey] ? parsed.presetKey : 'missionOverview',
      nextZ: maxZ + 1,
      windows: validWindows,
    };
  } catch (_err) {
    return buildPresetState('missionOverview');
  }
}

export function loadWorkspaceLayout(viewport) {
  try {
    if (typeof window === 'undefined') return buildPresetState('missionOverview');
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return buildPresetState('missionOverview');
    return validateAndMigrateLayout(raw, viewport);
  } catch (_err) {
    return buildPresetState('missionOverview');
  }
}

export function saveWorkspaceLayout(state) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
  } catch (_err) { /* ignore quota/privacy errors */ }
}
