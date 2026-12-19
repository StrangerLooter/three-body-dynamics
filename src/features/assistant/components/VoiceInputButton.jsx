import React from 'react';

export function VoiceInputButton({ isListening, isSupported, onToggle, onCancel }) {
  if (!isSupported) {
    return (
      <button
        type="button"
        disabled
        title="Voice typing is not supported in this browser. Continue typing manually."
        aria-label="Voice typing unavailable"
        className="px-2.5 py-2 rounded-md border border-[#2C2C38] bg-[#14141A] text-[#666674] text-xs cursor-not-allowed shrink-0"
      >
        🎤
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1 shrink-0">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={isListening}
        aria-label={isListening ? 'Stop voice typing' : 'Start voice typing'}
        title={
          isListening
            ? 'Stop listening and insert transcript (browser-native fallback may use cloud)'
            : 'Start voice typing (browser-native fallback may use cloud)'
        }
        className={`px-2.5 py-2 rounded-md border text-xs transition-colors shrink-0 ${
          isListening
            ? 'border-red-400/70 bg-red-500/20 text-red-200 animate-pulse'
            : 'border-[#2C2C38] bg-[#17171E] text-slate-300 hover:border-[#C7A46A]/60 hover:text-white'
        }`}
      >
        {isListening ? '⏹' : '🎤'}
      </button>
      {isListening && (
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel voice typing"
          title="Cancel voice typing"
          className="px-2 py-2 rounded-md border border-white/15 bg-[#17171E] text-[10px] text-slate-300 hover:text-white shrink-0"
        >
          ✕
        </button>
      )}
    </div>
  );
}
