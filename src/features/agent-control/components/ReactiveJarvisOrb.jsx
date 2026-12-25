import React, { useEffect, useRef } from 'react';

/**
 * Clean-room reactive Canvas2D dotted-sphere orb for Project JARVIS.
 * Reacts smoothly to live RMS loudness and state without external dependencies
 * or heavy GPU shaders (safe on low-RAM laptops / integrated graphics).
 */

const SPHERE_POINTS = (() => {
  const count = 48;
  const pts = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    pts.push([Math.cos(theta) * r, y, Math.sin(theta) * r]);
  }
  return pts;
})();

const STATE_COLORS = Object.freeze({
  idle: { core: '#64748b', dot: 'rgba(148,163,184,', ring: 'rgba(100,116,139,0.28)' },
  connecting: { core: '#38bdf8', dot: 'rgba(56,189,248,', ring: 'rgba(56,189,248,0.45)' },
  listening: { core: '#22d3ee', dot: 'rgba(34,211,238,', ring: 'rgba(34,211,238,0.55)' },
  thinking: { core: '#a78bfa', dot: 'rgba(167,139,250,', ring: 'rgba(167,139,250,0.5)' },
  speaking: { core: '#34d399', dot: 'rgba(52,211,153,', ring: 'rgba(52,211,153,0.6)' },
  confirm: { core: '#fbbf24', dot: 'rgba(251,191,36,', ring: 'rgba(251,191,36,0.65)' },
  error: { core: '#f87171', dot: 'rgba(248,113,113,', ring: 'rgba(248,113,113,0.55)' },
});

export function ReactiveJarvisOrb({
  state = 'idle',
  getLevel = null,
  size = 24,
  className = '',
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef(state);
  const levelFnRef = useRef(getLevel);
  stateRef.current = state;
  levelFnRef.current = getLevel;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = null;
    let angle = 0;

    const draw = (ts) => {
      const t = ts * 0.001;
      const curState = stateRef.current || 'idle';
      const palette = STATE_COLORS[curState] || STATE_COLORS.idle;
      const rawLevel = levelFnRef.current ? Number(levelFnRef.current()) || 0 : 0;
      const level = Math.max(0, Math.min(1, rawLevel));

      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.34;
      const energy =
        curState === 'speaking'
          ? 0.25 + level * 0.75
          : curState === 'listening'
          ? 0.18 + level * 0.55
          : curState === 'thinking'
          ? 0.32
          : curState === 'connecting'
          ? 0.22
          : 0.06;

      if (!reducedMotion) {
        angle += curState === 'thinking' ? 0.055 : curState === 'speaking' ? 0.032 : 0.014;
      }

      // Outer scanning / pulse ring
      ctx.beginPath();
      ctx.arc(cx, cy, baseR + 2.2 + energy * 1.6, 0, Math.PI * 2);
      ctx.strokeStyle = palette.ring;
      ctx.lineWidth = curState === 'thinking' ? 1.4 : 1;
      if (curState === 'thinking' || curState === 'connecting') {
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -t * 14;
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Dotted rotating sphere
      const ca = Math.cos(angle);
      const sa = Math.sin(angle);
      for (let i = 0; i < SPHERE_POINTS.length; i++) {
        const [px, py, pz] = SPHERE_POINTS[i];
        const rx = px * ca + pz * sa;
        const rz = -px * sa + pz * ca;
        const ripple = reducedMotion ? 0 : Math.sin(py * 5 - t * 6) * energy * 0.22;
        const r = baseR * (1 + ripple);
        const sx = cx + rx * r;
        const sy = cy + py * r * 0.92;
        const depth = (rz + 1) * 0.5;
        const alpha = 0.2 + depth * 0.78;
        ctx.fillStyle = `${palette.dot}${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, 0.55 + depth * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Luminous core
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.8, size * (0.09 + energy * 0.07)), 0, Math.PI * 2);
      ctx.fillStyle = palette.core;
      ctx.fill();

      if (!reducedMotion && curState !== 'idle') {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw(performance.now());
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [state, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}
