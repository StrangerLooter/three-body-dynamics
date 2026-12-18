import React from 'react';

export function MiniInput({ value, onChange, width = 'w-16', label, className = '' }) {
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label || 'Numeric parameter'}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      className={`bg-black/60 border border-white/20 text-cyan-200 px-1.5 py-1 sm:py-0.5 text-[11px] sm:text-[10px] font-mono ${width} text-right focus:border-cyan-400 focus:bg-cyan-950/30 ${className}`}
    />
  );
}

export function RangeSlider({ value, min, max, step, onChange, label, className = '' }) {
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label || 'Range slider'}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className={`accent-cyan-400 cursor-pointer h-2 sm:h-1.5 bg-white/15 rounded-lg appearance-none ${className}`}
    />
  );
}
