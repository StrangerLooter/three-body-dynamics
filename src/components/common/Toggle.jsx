import React from 'react';
import { Row } from './Layout.jsx';

export function ToggleRow({ label, value, onChange, className = '' }) {
  return (
    <Row label={label} className={className}>
      <button
        onClick={onChange}
        type="button"
        role="switch"
        aria-checked={!!value}
        aria-label={label}
        className={`px-2.5 py-1 sm:py-0.5 border text-[10px] font-mono tracking-wider transition-colors select-none ${
          value
            ? 'border-cyan-400/70 text-cyan-200 bg-cyan-400/15 font-semibold'
            : 'border-white/20 text-slate-400 hover:text-slate-200'
        }`}
      >
        {value ? 'ON' : 'OFF'}
      </button>
    </Row>
  );
}
