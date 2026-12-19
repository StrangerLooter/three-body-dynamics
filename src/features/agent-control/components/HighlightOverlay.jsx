import React, { useEffect, useState } from 'react';

/**
 * Non-intercepting visual highlight overlay for guided agent annotations.
 * Targets [data-agent-id="..."] elements without blocking mouse/keyboard input.
 */
export function HighlightOverlay({ highlight, onClear }) {
  const [rect, setRect] = useState(null);

  useEffect(() => {
    if (!highlight?.agentId) {
      setRect(null);
      return;
    }

    const measure = () => {
      const esc = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(highlight.agentId)
        : highlight.agentId.replace(/["\\]/g, '');
      const el = document.querySelector(`[data-agent-id="${esc}"]`);
      if (!el) {
        setRect(null);
        return;
      }
      if (el.closest('[aria-hidden="true"]')) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (
        r.width === 0 ||
        r.height === 0 ||
        r.right <= 4 ||
        r.left >= window.innerWidth - 4 ||
        r.bottom <= 4 ||
        r.top >= window.innerHeight - 4
      ) {
        setRect(null);
        return;
      }
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };

    measure();
    const timer = setTimeout(() => onClear?.(), 4500);
    window.addEventListener('resize', measure);
    const onKey = (e) => {
      if (e.key === 'Escape') onClear?.();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measure);
      window.removeEventListener('keydown', onKey);
    };
  }, [highlight, onClear]);

  if (!highlight || !rect) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[60]"
    >
      <div
        className="fixed rounded border-2 border-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.55)] transition-all duration-200 motion-reduce:transition-none"
        style={{
          top: Math.max(2, rect.top - 4),
          left: Math.max(2, rect.left - 4),
          width: rect.width + 8,
          height: rect.height + 8,
        }}
      >
        <div className="absolute -top-6 left-0 px-2 py-0.5 bg-[#061224] border border-cyan-300/80 text-cyan-200 text-[10px] font-mono tracking-wider whitespace-nowrap rounded shadow-lg">
          ◎ {highlight.label || highlight.agentId}
        </div>
      </div>
    </div>
  );
}
