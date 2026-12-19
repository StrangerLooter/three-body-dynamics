import React, { useRef } from 'react';

export function WorkspaceWindow({
  win,
  isMobile,
  isFocused = false,
  onFocus,
  onMinimize,
  onToggleMaximize,
  onTogglePin,
  onClose,
  onMove,
  onResize,
  children,
}) {
  const dragRef = useRef(null);
  const resizeRef = useRef(null);

  if (!win || win.minimized) return null;

  const getViewport = () => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  const handleHeaderPointerDown = (e) => {
    if (isMobile || win.maximized || win.pinned) return;
    if (e.target.closest('button, input, select, a')) return;
    e.stopPropagation();
    onFocus?.(win.id);
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = win.position.x;
    const origY = win.position.y;
    dragRef.current = { startX, startY, origX, origY };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleHeaderPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    onMove?.(win.id, { x: dragRef.current.origX + dx, y: dragRef.current.origY + dy }, getViewport());
  };

  const handleHeaderPointerEnd = (e) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch (_e) { /* ignore */ }
  };

  const handleResizePointerDown = (e) => {
    if (isMobile || win.maximized) return;
    e.stopPropagation();
    onFocus?.(win.id);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: win.size.width,
      origH: win.size.height,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleResizePointerMove = (e) => {
    if (!resizeRef.current) return;
    const dx = e.clientX - resizeRef.current.startX;
    const dy = e.clientY - resizeRef.current.startY;
    onResize?.(win.id, { width: resizeRef.current.origW + dx, height: resizeRef.current.origH + dy }, getViewport());
  };

  const handleResizePointerEnd = (e) => {
    if (!resizeRef.current) return;
    resizeRef.current = null;
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch (_e) { /* ignore */ }
  };

  const desktopStyle = win.maximized
    ? { left: 12, top: 8, right: 12, bottom: 44, zIndex: win.zIndex + 20 }
    : {
        left: `${win.position.x}px`,
        top: `${win.position.y}px`,
        width: `${win.size.width}px`,
        height: `${win.size.height}px`,
        zIndex: win.zIndex,
      };

  return (
    <section
      aria-label={win.title}
      onPointerDown={() => onFocus?.(win.id)}
      style={isMobile ? undefined : desktopStyle}
      className={`${
        isMobile ? 'w-full min-h-[220px] relative' : 'absolute'
      } flex flex-col bg-[#060d1a]/95 backdrop-blur-md border transition-shadow rounded-sm overflow-hidden font-mono ${
        isFocused
          ? 'border-cyan-400/60 shadow-[0_14px_40px_rgba(0,0,0,0.9),0_0_18px_rgba(34,211,238,0.16)]'
          : 'border-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.75)]'
      }`}
    >
      {/* Draggable Title Bar (double-click to maximize/restore) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerEnd}
        onPointerCancel={handleHeaderPointerEnd}
        onLostPointerCapture={handleHeaderPointerEnd}
        onDoubleClick={() => { if (!isMobile) onToggleMaximize?.(win.id); }}
        className={`px-2.5 py-1.5 border-b border-white/10 flex items-center justify-between gap-2 select-none shrink-0 ${
          isFocused ? 'bg-[#0b182e]' : 'bg-[#08101f]'
        } ${!isMobile && !win.maximized && !win.pinned ? 'cursor-move touch-none' : ''}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${isFocused ? 'bg-cyan-400 shadow-[0_0_6px_#22d3ee]' : 'bg-slate-500'}`} />
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-100 uppercase truncate">
            {win.title}
          </h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {!isMobile && onTogglePin && (
            <button
              type="button"
              onClick={() => onTogglePin(win.id)}
              aria-label={win.pinned ? `Unlock ${win.title}` : `Lock position of ${win.title}`}
              aria-pressed={Boolean(win.pinned)}
              title={win.pinned ? 'Position locked (click to unlock)' : 'Lock window position'}
              className={`min-w-[24px] min-h-[24px] flex items-center justify-center border text-[10px] ${
                win.pinned ? 'border-amber-400/50 text-amber-300 bg-amber-400/10' : 'border-transparent text-slate-500 hover:text-slate-200'
              }`}
            >
              📌
            </button>
          )}
          <button
            type="button"
            onClick={() => onMinimize?.(win.id)}
            aria-label={`Minimize ${win.title}`}
            title="Minimize"
            className="min-w-[26px] min-h-[24px] flex items-center justify-center text-slate-400 hover:text-cyan-300 border border-transparent hover:border-white/15 text-xs"
          >
            _
          </button>
          {!isMobile && (
            <button
              type="button"
              onClick={() => onToggleMaximize?.(win.id)}
              aria-label={win.maximized ? `Restore ${win.title}` : `Maximize ${win.title}`}
              title={win.maximized ? 'Restore' : 'Maximize'}
              className="min-w-[26px] min-h-[24px] flex items-center justify-center text-slate-400 hover:text-cyan-300 border border-transparent hover:border-white/15 text-[11px]"
            >
              {win.maximized ? '❐' : '□'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onClose?.(win.id)}
            aria-label={`Close ${win.title}`}
            title={`Close ${win.title}`}
            className="min-w-[26px] min-h-[24px] flex items-center justify-center text-slate-400 hover:text-red-300 border border-transparent hover:border-red-400/30 text-xs"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Window Content */}
      <div className="flex-1 min-h-0 overflow-auto p-2.5 custom-scrollbar text-xs text-slate-200">
        {children}
      </div>

      {/* Corner Resize Handle (Desktop) */}
      {!isMobile && !win.maximized && (
        <div
          role="separator"
          aria-label={`Resize ${win.title}`}
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onLostPointerCapture={handleResizePointerEnd}
          className="absolute right-0 bottom-0 w-4 h-4 cursor-nwse-resize touch-none flex items-end justify-end p-0.5 text-[9px] text-cyan-400/60 hover:text-cyan-300"
        >
          ◢
        </div>
      )}
    </section>
  );
}
