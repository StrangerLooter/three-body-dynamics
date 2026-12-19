/**
 * Safe Undo/Redo stack for reversible agent mutations.
 * Verifies post-action state before undoing so unrelated manual edits are never clobbered.
 */

export function createUndoManager({ maxEntries = 30 } = {}) {
  const undoStack = [];
  const redoStack = [];

  function push(entry) {
    if (!entry || typeof entry.undo !== 'function') return;
    undoStack.push({
      id: entry.id || `undo_${Date.now()}_${undoStack.length}`,
      taskId: entry.taskId || null,
      tool: entry.tool,
      description: entry.description || entry.tool,
      timestamp: Date.now(),
      postRevision: entry.postRevision ?? null,
      expectedPostValue: entry.expectedPostValue,
      expectedPreValue: entry.expectedPreValue,
      readCurrent: typeof entry.readCurrent === 'function' ? entry.readCurrent : null,
      undo: entry.undo,
      redo: typeof entry.redo === 'function' ? entry.redo : null,
    });
    if (undoStack.length > maxEntries) undoStack.shift();
    redoStack.length = 0;
  }

  function valuesMatch(a, b) {
    if (a === b) return true;
    if (typeof a === 'number' && typeof b === 'number') {
      return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
    }
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch (_e) {
      return false;
    }
  }

  async function undoLast(count = 1, { adapter = null, force = false } = {}) {
    const requested = Math.max(1, Math.min(10, Math.floor(Number(count) || 1)));
    const undone = [];
    const skipped = [];

    for (let i = 0; i < requested; i++) {
      const entry = undoStack[undoStack.length - 1];
      if (!entry) break;

      if (!force && entry.readCurrent && entry.expectedPostValue !== undefined) {
        const current = entry.readCurrent(adapter);
        if (!valuesMatch(current, entry.expectedPostValue)) {
          skipped.push({
            tool: entry.tool,
            reason: `State changed manually since "${entry.description}" was executed; skipped to avoid overwriting your edit.`,
          });
          break;
        }
      }

      undoStack.pop();
      try {
        const preValue = entry.readCurrent ? entry.readCurrent(adapter) : undefined;
        await entry.undo(adapter);
        if (entry.redo) {
          const undoneValue = entry.readCurrent ? entry.readCurrent(adapter) : undefined;
          redoStack.push({
            ...entry,
            expectedPreValue: undoneValue !== undefined ? undoneValue : entry.expectedPreValue,
            _priorPostValue: preValue,
          });
        }
        undone.push({ tool: entry.tool, description: entry.description });
      } catch (err) {
        skipped.push({ tool: entry.tool, reason: err?.message || 'Undo failed.' });
        break;
      }
    }

    return {
      ok: undone.length > 0 && skipped.length === 0,
      undone,
      skipped,
      remainingUndo: undoStack.length,
    };
  }

  async function redoLast({ adapter = null, force = false } = {}) {
    const entry = redoStack[redoStack.length - 1];
    if (!entry || !entry.redo) {
      return { ok: false, reason: 'Nothing available to redo.' };
    }
    if (!force && entry.readCurrent && entry.expectedPreValue !== undefined) {
      const current = entry.readCurrent(adapter);
      if (!valuesMatch(current, entry.expectedPreValue)) {
        return {
          ok: false,
          reason: `State changed manually since "${entry.description}" was undone; skipped redo to avoid overwriting your edit.`,
        };
      }
    }
    redoStack.pop();
    await entry.redo(adapter);
    undoStack.push(entry);
    return { ok: true, tool: entry.tool, description: entry.description };
  }

  function peek() {
    return undoStack.length > 0 ? { ...undoStack[undoStack.length - 1] } : null;
  }

  function list() {
    return undoStack.map((e) => ({
      id: e.id,
      taskId: e.taskId,
      tool: e.tool,
      description: e.description,
      timestamp: e.timestamp,
    }));
  }

  function clear() {
    undoStack.length = 0;
    redoStack.length = 0;
  }

  return {
    push,
    undoLast,
    redoLast,
    peek,
    list,
    clear,
    get size() {
      return undoStack.length;
    },
  };
}
