import React, { useState, useEffect } from 'react';
import {
  getStoredApiKey,
  saveStoredApiKey,
  hasLegacyStoredApiKey,
  clearLegacyStoredApiKey,
  AVAILABLE_MODELS,
  DEFAULT_MODEL_ID,
} from '../../services/aiService.js';

export function ApiKeyModal({ isOpen, onClose, onKeySaved, currentModel = DEFAULT_MODEL_ID, onModelChange }) {
  const [keyInput, setKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [selectedModel, setSelectedModel] = useState(currentModel);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [legacyPresent, setLegacyPresent] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setKeyInput(getStoredApiKey());
      setSelectedModel(currentModel || DEFAULT_MODEL_ID);
      setSavedSuccess(false);
      setLegacyPresent(hasLegacyStoredApiKey());
    }
  }, [isOpen, currentModel]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = () => {
    saveStoredApiKey(keyInput, { persist: false });
    onKeySaved?.(keyInput);
    if (onModelChange && selectedModel) {
      onModelChange(selectedModel);
    }
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 500);
  };

  const handleClearLegacy = () => {
    clearLegacyStoredApiKey();
    setLegacyPresent(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0B0C]/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 select-none font-mono"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Physics Copilot Configuration"
    >
      <div
        className="bg-[#121214] border border-[#29292D] rounded-sm p-4 sm:p-6 max-w-md w-full max-h-[92vh] overflow-y-auto custom-scrollbar shadow-[0_12px_40px_rgba(0,0,0,0.85)] text-[#F2F2F3]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 border-b border-[#29292D] pb-3">
          <div className="flex items-center gap-2">
            <span className="text-[#C7A46A] text-sm">◈</span>
            <span className="text-xs tracking-[0.2em] font-semibold text-[#F2F2F3]">
              PHYSICS COPILOT CONFIGURATION
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-[#929298] hover:text-[#F2F2F3] text-sm transition-colors p-1"
          >
            ✕
          </button>
        </div>

        <p className="text-[#929298] text-xs leading-relaxed mb-4">
          By default, Physics Copilot uses the hosted <code className="text-[#F2F2F3]">/api/chat/stream</code> backend proxy (protecting server credentials). Optionally enter a session-only BYOK Groq key below (kept in memory for this tab only; never persisted to <code className="text-[#F2F2F3]">localStorage</code>).
        </p>

        {legacyPresent && (
          <div className="mb-4 p-2.5 border border-amber-400/40 bg-amber-950/30 text-amber-200 text-[11px] flex items-center justify-between gap-2">
            <span>Legacy key found in browser localStorage.</span>
            <button
              type="button"
              onClick={handleClearLegacy}
              className="px-2 py-1 border border-amber-400/50 text-amber-200 hover:bg-amber-400/15 shrink-0"
            >
              Remove Old Key
            </button>
          </div>
        )}

        <div className="space-y-3.5 mb-5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="groq-session-key" className="text-[10px] text-[#929298] uppercase tracking-wider">
                Optional Session BYOK Groq Key
              </label>
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="text-[10px] text-[#929298] hover:text-[#F2F2F3] transition-colors"
              >
                {showKey ? 'Hide' : 'Reveal'}
              </button>
            </div>
            <input
              id="groq-session-key"
              type={showKey ? 'text' : 'password'}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="gsk_... (leave blank for hosted proxy)"
              className="w-full bg-[#18181B] border border-[#29292D] text-[#F2F2F3] px-3 py-2 text-xs font-mono rounded-xs focus:border-[#C7A46A] focus:outline-none transition-colors placeholder:text-[#929298]/40"
            />
            <div className="flex items-center justify-between text-[10px] text-[#929298] mt-1.5">
              <span>Free key available at:</span>
              <a
                href="https://console.groq.com/keys"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#C7A46A] hover:underline"
              >
                console.groq.com/keys ↗
              </a>
            </div>
          </div>

          <div>
            <label htmlFor="copilot-model-select" className="text-[10px] text-[#929298] uppercase tracking-wider block mb-1.5">
              Reasoning Model
            </label>
            <select
              id="copilot-model-select"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="w-full bg-[#18181B] border border-[#29292D] text-[#F2F2F3] px-3 py-2 text-xs font-mono rounded-xs focus:border-[#C7A46A] focus:outline-none cursor-pointer"
            >
              {AVAILABLE_MODELS.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#121214] text-[#F2F2F3]">
                  {m.label} [{m.category}]
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#29292D]">
          {keyInput && (
            <button
              type="button"
              onClick={() => {
                setKeyInput('');
                saveStoredApiKey('', { persist: false });
                onKeySaved?.('');
              }}
              className="px-3 py-2 text-[11px] text-slate-300 hover:text-red-300 border border-[#29292D] mr-auto"
            >
              Forget Key
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 text-[11px] text-[#929298] hover:text-[#F2F2F3]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="px-4 py-2 text-[11px] bg-[#C7A46A]/20 hover:bg-[#C7A46A]/30 text-[#F2F2F3] border border-[#C7A46A]/60 font-semibold"
          >
            {savedSuccess ? '✓ Saved' : 'Apply'}
          </button>
        </div>
      </div>
    </div>
  );
}
