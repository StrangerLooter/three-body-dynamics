import React, { useState } from 'react';
import {
  VOICE_PRESETS,
  MIN_SPEECH_RATE,
  MAX_SPEECH_RATE,
  STT_MODELS,
} from '../../../services/speech/index.js';

export function VoiceSettings({
  settings,
  capabilities,
  ttsState,
  ttsStatusText,
  onUpdate,
  onPreview,
  onStop,
  onReset,
  onClearCache,
}) {
  const [cacheNotice, setCacheNotice] = useState('');

  const handleClearCache = async () => {
    const res = await onClearCache();
    setCacheNotice(res?.ok ? 'Cached voice files cleared.' : 'Unable to clear browser cache.');
    setTimeout(() => setCacheNotice(''), 2500);
  };

  return (
    <div className="pt-2 mt-1 border-t border-[#24242E] space-y-2 text-[10px]">
      <div className="flex items-center justify-between">
        <span className="font-mono uppercase tracking-wider text-[#C7A46A]">
          Voice &amp; Speech
        </span>
        <button
          type="button"
          onClick={onReset}
          className="text-[#8E8E99] hover:text-white"
        >
          Reset
        </button>
      </div>

      {/* TTS Engine selector */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="copilot-tts-engine" className="text-[#8E8E99]">
          Voice Engine
        </label>
        <select
          id="copilot-tts-engine"
          value={settings.ttsEngine || 'kokoro'}
          onChange={(e) => onUpdate({ ttsEngine: e.target.value })}
          className="bg-[#0C0C0F] border border-[#2C2C38] text-[#EFEFF4] px-1.5 py-0.5 text-[10px] rounded focus:border-[#C7A46A] focus:outline-none"
        >
          <option value="kokoro">Kokoro-82M Neural (Local)</option>
          <option value="browser">Browser Built-in (Instant)</option>
        </select>
      </div>

      {/* Voice preset selector + preview */}
      <div className="space-y-1">
        <label htmlFor="copilot-voice" className="block text-[#8E8E99]">
          Assistant Voice Preset
        </label>
        <div className="flex items-center gap-1.5">
          <select
            id="copilot-voice"
            value={settings.voiceId}
            onChange={(e) => onUpdate({ voiceId: e.target.value })}
            className="flex-1 min-w-0 bg-[#0C0C0F] border border-[#2C2C38] text-[#EFEFF4] px-2 py-1 text-[10px] rounded focus:border-[#C7A46A] focus:outline-none"
          >
            {VOICE_PRESETS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => (ttsState === 'speaking' || ttsState === 'loading' ? onStop() : onPreview(settings.voiceId))}
            className="px-2 py-1 rounded border border-[#2C2C38] bg-[#181822] text-slate-200 hover:border-[#C7A46A]/60 shrink-0"
          >
            {ttsState === 'speaking' || ttsState === 'loading' ? 'Stop' : 'Preview'}
          </button>
        </div>
        {ttsStatusText && <p className="text-[9px] text-cyan-300">{ttsStatusText}</p>}
      </div>

      {/* Speech rate */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="copilot-voice-rate" className="text-[#8E8E99]">
          Speaking Rate ({settings.rate.toFixed(2)}×)
        </label>
        <input
          id="copilot-voice-rate"
          type="range"
          min={MIN_SPEECH_RATE}
          max={MAX_SPEECH_RATE}
          step="0.01"
          value={settings.rate}
          onChange={(e) => onUpdate({ rate: parseFloat(e.target.value) })}
          className="w-28 accent-[#C7A46A]"
        />
      </div>

      {/* Auto-read toggle (OFF by default) */}
      <label className="flex items-center justify-between gap-2 cursor-pointer text-[#B8B8C4]">
        <span>Auto-read assistant replies</span>
        <input
          type="checkbox"
          checked={settings.autoRead}
          onChange={(e) => onUpdate({ autoRead: e.target.checked })}
          className="accent-[#C7A46A]"
        />
      </label>

      {/* STT Language */}
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="copilot-stt-lang" className="text-[#8E8E99]">
          Voice Typing Accent
        </label>
        <select
          id="copilot-stt-lang"
          value={settings.sttLang || 'en-IN'}
          onChange={(e) => onUpdate({ sttLang: e.target.value })}
          className="bg-[#0C0C0F] border border-[#2C2C38] text-[#EFEFF4] px-1.5 py-0.5 text-[10px] rounded focus:border-[#C7A46A] focus:outline-none"
        >
          <option value="en-IN">English (India)</option>
          <option value="en-GB">English (UK)</option>
          <option value="en-US">English (US)</option>
        </select>
      </div>

      {/* Privacy & Backend Transparency */}
      <div className="rounded border border-white/10 bg-[#0C0C0F] p-2 text-[9px] leading-relaxed text-[#9A9AA6] space-y-1">
        <p>
          <strong className="text-slate-200">TTS:</strong>{' '}
          {settings.ttsEngine === 'browser'
            ? 'Browser-native device synthesis'
            : `Local Kokoro-82M neural worker (${capabilities?.webGpuAvailable ? 'WebGPU/WASM' : 'WASM'}) — downloads ~86 MB once from Hugging Face and caches locally`}
          .
        </p>
        <p>
          <strong className="text-amber-300">STT Fallback:</strong> Browser SpeechRecognition may
          use browser/OS cloud services. Transcripts stay editable before sending; final messages
          go to the configured AI provider only when you press Send.
        </p>
        <div className="flex items-center justify-between pt-1">
          <span className="text-[#7E7E8B]">
            Local ONNX options: {STT_MODELS.map((m) => m.approxSizeMb + 'MB').join(' / ')}
          </span>
          <button
            type="button"
            onClick={handleClearCache}
            className="text-cyan-300 hover:underline"
          >
            Clear cache
          </button>
        </div>
        {cacheNotice && <p className="text-emerald-300">{cacheNotice}</p>}
      </div>
    </div>
  );
}
