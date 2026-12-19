import React, { useRef, useEffect, useState } from 'react';
import { FormattedMessage } from './ChatFormatter.jsx';
import { ASSISTANT_MODE_LIST } from '../../features/assistant/config/assistantModes.js';
import { AVAILABLE_MODELS, getModelById } from '../../features/assistant/config/modelRegistry.js';
import { RESPONSE_STYLES } from '../../features/assistant/config/generationProfiles.js';
import { useSpeechOutput } from '../../features/assistant/hooks/useSpeechOutput.js';
import { useVoiceInput } from '../../features/assistant/hooks/useVoiceInput.js';
import { VoiceSettings } from '../../features/assistant/components/VoiceSettings.jsx';
import { VoiceInputButton } from '../../features/assistant/components/VoiceInputButton.jsx';
import { useAgentControl } from '../../features/agent-control/hooks/useAgentControl.js';
import { VoiceControlPanel } from '../../features/agent-control/components/VoiceControlPanel.jsx';

const STARTER_PROMPTS = [
  { label: 'Explain Current Orbit', text: 'Explain what is currently happening in this simulation — orbital configuration, invariants, and stability.' },
  { label: 'Energy & Drift', text: 'Evaluate the current energy conservation and numerical drift of the active integrator.' },
  { label: 'Derive Equations', text: 'Derive the Newtonian three-body equations of motion with Plummer softening in LaTeX.' },
  { label: 'Quiz Me', text: 'Ask me one diagnostic multiple-choice physics question based on the current simulation.' },
];

export function ChatPanel({
  assistant,
  agentAdapter,
  onClose,
  onOpenApiKeyModal,
  telemetry,
  simState,
}) {
  const {
    conversations,
    activeConv,
    messages,
    input,
    setInput,
    loading,
    mode,
    setMode,
    model,
    setModel,
    responseStyle,
    setResponseStyle,
    temperature,
    setTemperature,
    maxOutputTokens,
    setMaxOutputTokens,
    resetGenerationSettings,
    includeContext,
    setIncludeContext,
    temporaryChat,
    toggleTemporaryChat,
    searchQuery,
    setSearchQuery,
    sessionKey,
    sendMessage,
    cancelGeneration,
    regenerateMessage,
    editAndResend,
    newChat,
    selectConversation,
    togglePinConversation,
    renameConversation,
    deleteConversation,
    exportCurrentConversation,
    importConversationJSON,
    appendLocalTurn,
    narrateActive,
    startNarrate,
    stopNarrate,
  } = assistant;

  const [isWide, setIsWide] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [jarvisOpen, setJarvisOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [importError, setImportError] = useState(null);

  const listRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const [showJumpToBottom, setShowJumpToBottom] = useState(false);
  const importInputRef = useRef(null);
  const inputRef = useRef(null);
  const lastAutoReadIdRef = useRef(null);

  const speech = useSpeechOutput();
  const agent = useAgentControl({
    adapter: agentAdapter,
    onFallbackToLlm: (text, meta) => sendMessage(text, { actionContext: meta?.actionSummary || '' }),
    onTranscriptTurn: (userText, source, replyText) => {
      appendLocalTurn?.(
        userText,
        replyText,
        source === 'workflow' ? 'jarvis-workflow' : 'jarvis-voice'
      );
    },
  });
  const voiceInput = useVoiceInput({
    onTranscript: (text) => {
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      setTimeout(() => inputRef.current?.focus(), 0);
    },
  });

  // Stop speech and mic cleanly when ChatPanel unmounts
  useEffect(() => {
    return () => {
      speech.stop();
      voiceInput.cancel();
    };
  }, []);

  // Optional auto-read (OFF by default) when an assistant message finishes streaming
  useEffect(() => {
    if (!speech.settings.autoRead || loading || messages.length === 0) return;
    const last = messages[messages.length - 1];
    if (
      last &&
      last.role === 'assistant' &&
      last.status !== 'streaming' &&
      last.content &&
      last.id !== lastAutoReadIdRef.current
    ) {
      lastAutoReadIdRef.current = last.id;
      speech.speak(last.content, { messageId: last.id });
    }
  }, [messages, loading, speech.settings.autoRead]);

  const activeModelObj = getModelById(model);
  const supportsTemp = activeModelObj?.capabilities?.temperature !== false;

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 90;
    isNearBottomRef.current = nearBottom;
    setShowJumpToBottom(!nearBottom);
  };

  useEffect(() => {
    const el = listRef.current;
    if (el && isNearBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      setShowJumpToBottom(false);
    }
  }, [messages, loading]);

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const text = input.trim();
    if (!text || loading) return;
    if (agentAdapter) {
      setInput('');
      const res = await agent.submitCommand(text, {
        source: 'text',
        speak: Boolean(agent.voiceState?.active),
        deferFallback: true,
      });
      if (res && res.status === 'delegated_llm') {
        sendMessage(res.text || text);
      } else if (res && res.status !== 'empty') {
        const added = await appendLocalTurn?.(text, res.summary || 'Done.', 'jarvis-control');
        if (res.followUpQuestion) {
          sendMessage(res.followUpQuestion, {
            prependMessages: Array.isArray(added) ? added : [],
            actionContext: res.summary || '',
          });
        }
      }
      setTimeout(() => inputRef.current?.focus(), 0);
      return;
    }
    sendMessage();
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = (id, text) => {
    navigator.clipboard?.writeText?.(text || '');
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setImportError(null);
      const text = await file.text();
      await importConversationJSON(text);
    } catch (err) {
      setImportError(err.message || 'Import failed.');
    } finally {
      e.target.value = '';
    }
  };

  const simTimeLabel = Number.isFinite(telemetry?.simTime)
    ? `${telemetry.simTime.toFixed(1)}s`
    : `${(simState?.simTime || 0).toFixed(1)}s`;

  return (
    <div
      className={`fixed left-2 right-2 sm:left-auto sm:right-3 bottom-[calc(var(--transport-h)+var(--safe-bottom)+0.5rem+var(--overscan))] ${isWide ? 'w-auto sm:w-[40rem]' : 'w-auto sm:w-[29rem]'
        } max-w-[calc(100vw-1rem)] h-[min(36rem,calc(var(--app-height)-var(--topbar-h)-var(--transport-h)-1rem))] sm:h-[min(42rem,calc(var(--app-height)-var(--topbar-h)-var(--transport-h)-1.5rem))] bg-[#0C0C0F] border border-[#27272F] rounded-lg shadow-[0_20px_60px_rgba(0,0,0,0.95)] z-40 flex flex-col font-sans select-none overflow-hidden transition-all duration-200`}
      role="region"
      aria-label="Physics Copilot Chat"
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#22222B] bg-[#121216] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => { setHistoryOpen((v) => !v); setSettingsOpen(false); }}
            title="Conversation History"
            aria-label="Toggle conversation history"
            aria-expanded={historyOpen}
            className={`px-1.5 py-1 text-xs rounded border transition-colors ${historyOpen ? 'border-[#C7A46A]/60 text-[#C7A46A] bg-[#C7A46A]/10' : 'border-transparent text-[#A0A0AC] hover:text-white'
              }`}
          >
            ☰
          </button>
          <span className="text-[#C7A46A] text-sm leading-none shrink-0">◈</span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold tracking-wider text-white truncate">COPILOT</span>
              {temporaryChat && (
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono">
                  TEMP
                </span>
              )}
            </div>
            <div className="text-[10px] text-[#8E8E99] truncate max-w-[160px] sm:max-w-[210px]">
              {activeModelObj?.displayName || model}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => { setJarvisOpen((v) => !v); }}
            title="Toggle Project JARVIS Voice Control Engine"
            aria-label="Toggle JARVIS voice control"
            aria-pressed={jarvisOpen}
            className={`px-2 py-1 text-[10px] rounded border font-mono transition-colors ${jarvisOpen || agent.voiceState?.active
                ? 'border-cyan-400/70 text-cyan-200 bg-cyan-500/15'
                : 'border-[#2A2A34] text-[#B8B8C4] hover:text-white hover:border-cyan-400/50'
              }`}
          >
            JARVIS
          </button>
          <button
            type="button"
            onClick={() => newChat(temporaryChat)}
            title="New Chat"
            aria-label="New chat"
            className="px-2 py-1 text-[11px] rounded border border-[#2A2A34] text-[#D0D0DA] hover:text-white hover:border-[#C7A46A]/50 transition-colors"
          >
            + New
          </button>
          <button
            type="button"
            onClick={toggleTemporaryChat}
            title="Toggle Temporary Chat (not saved locally)"
            aria-label="Toggle temporary chat"
            aria-pressed={temporaryChat}
            className={`px-1.5 py-1 text-[10px] rounded border font-mono transition-colors ${temporaryChat
                ? 'border-amber-400/50 text-amber-300 bg-amber-500/10'
                : 'border-transparent text-[#8E8E99] hover:text-white'
              }`}
          >
            ◌
          </button>
          <button
            type="button"
            onClick={() => { setSettingsOpen((v) => !v); setHistoryOpen(false); }}
            title="Model & Generation Settings"
            aria-label="Toggle generation settings"
            aria-expanded={settingsOpen}
            className={`px-1.5 py-1 text-xs rounded border transition-colors ${settingsOpen ? 'border-[#C7A46A]/60 text-[#C7A46A] bg-[#C7A46A]/10' : 'border-transparent text-[#8E8E99] hover:text-white'
              }`}
          >
            ⚙
          </button>
          <button
            type="button"
            onClick={() => setIsWide((v) => !v)}
            title={isWide ? 'Compact Width' : 'Wide View'}
            aria-label="Toggle wide view"
            className="hidden sm:inline-flex px-1.5 py-1 text-xs text-[#8E8E99] hover:text-white"
          >
            {isWide ? '◧' : '◨'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Physics Copilot"
            className="px-1.5 py-1 text-xs text-[#8E8E99] hover:text-white"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Project JARVIS Voice Control Engine Drawer (shows automatically when confirmation or voice is active) */}
      {(jarvisOpen || agent.voiceState?.active || agent.status?.pendingConfirmation) && (
        <VoiceControlPanel
          status={agent.status}
          voiceState={agent.voiceState}
          onStartVoice={agent.startVoice}
          onStopVoice={agent.stopVoice}
          onToggleMute={agent.toggleMute}
          onToggleContinuous={agent.toggleContinuous}
          onBargeIn={agent.bargeIn}
          onSetMode={agent.setMode}
          onConfirm={agent.confirmPending}
          onDeny={agent.denyPending}
          onUndo={agent.undo}
          onRunWorkflow={agent.runWorkflow}
        />
      )}

      {/* Collapsible Settings Popover */}
      {settingsOpen && (
        <div className="p-3 border-b border-[#24242E] bg-[#14141A] text-xs space-y-2.5 shrink-0 max-h-72 overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#C7A46A]">Model &amp; Generation</span>
            <button
              type="button"
              onClick={resetGenerationSettings}
              className="text-[10px] text-[#9A9AA6] hover:text-white underline"
            >
              Reset defaults
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-[#8E8E99] block mb-1">Model</label>
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full bg-[#0C0C0F] border border-[#2C2C38] text-[#EFEFF4] px-2 py-1 text-[11px] rounded focus:border-[#C7A46A] focus:outline-none"
              >
                {AVAILABLE_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} [{m.category}]
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-[#8E8E99] block mb-1">Task Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full bg-[#0C0C0F] border border-[#2C2C38] text-[#EFEFF4] px-2 py-1 text-[11px] rounded focus:border-[#C7A46A] focus:outline-none"
              >
                {ASSISTANT_MODE_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} — {m.description.slice(0, 34)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#8E8E99]">Response Style</span>
            <div className="flex gap-1">
              {Object.values(RESPONSE_STYLES).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setResponseStyle(st.id)}
                  className={`px-2 py-0.5 text-[10px] rounded border ${responseStyle === st.id
                      ? 'border-[#C7A46A]/60 bg-[#C7A46A]/15 text-white'
                      : 'border-[#2A2A34] text-[#9A9AA6] hover:text-white'
                    }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {supportsTemp && (
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="copilot-temp" className="text-[10px] text-[#8E8E99]">
                Temperature ({temperature != null ? temperature.toFixed(2) : 'Profile'})
              </label>
              <input
                id="copilot-temp"
                type="range"
                min="0"
                max="1.5"
                step="0.05"
                value={temperature ?? 0.25}
                onChange={(e) => setTemperature(parseFloat(e.target.value))}
                className="w-32 accent-[#C7A46A]"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-3">
            <label htmlFor="copilot-tokens" className="text-[10px] text-[#8E8E99]">
              Max Tokens ({maxOutputTokens ?? RESPONSE_STYLES[responseStyle]?.maxOutputTokens ?? 650})
            </label>
            <input
              id="copilot-tokens"
              type="range"
              min="128"
              max="2048"
              step="64"
              value={maxOutputTokens ?? RESPONSE_STYLES[responseStyle]?.maxOutputTokens ?? 650}
              onChange={(e) => setMaxOutputTokens(parseInt(e.target.value, 10))}
              className="w-32 accent-[#C7A46A]"
            />
          </div>

          <VoiceSettings
            settings={speech.settings}
            capabilities={speech.capabilities}
            ttsState={speech.ttsState}
            ttsStatusText={speech.ttsStatusText}
            onUpdate={speech.updateSettings}
            onPreview={speech.previewVoice}
            onStop={speech.stop}
            onReset={speech.resetSettings}
            onClearCache={speech.clearCachedModels}
          />

          <div className="pt-1.5 border-t border-[#24242E] flex items-center justify-between text-[10px]">
            <span className="text-[#8E8E99]">
              {sessionKey ? '🔑 Session BYOK active' : '🛡 Hosted /api/chat/stream'}
            </span>
            <button
              type="button"
              onClick={() => { setSettingsOpen(false); onOpenApiKeyModal?.(); }}
              className="text-[#C7A46A] hover:underline"
            >
              Key &amp; Privacy ↗
            </button>
          </div>
        </div>
      )}

      {/* Collapsible History Drawer */}
      {historyOpen && (
        <div className="p-2.5 border-b border-[#24242E] bg-[#111116] text-xs space-y-2 shrink-0 max-h-64 overflow-y-auto custom-scrollbar">
          <div className="flex items-center gap-1.5">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="flex-1 bg-[#0C0C0F] border border-[#2A2A34] px-2 py-1 text-[11px] text-white rounded focus:border-[#C7A46A] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => exportCurrentConversation('markdown')}
              title="Export Markdown"
              className="px-2 py-1 border border-[#2A2A34] text-[10px] text-[#B8B8C4] hover:text-white rounded"
            >
              MD
            </button>
            <button
              type="button"
              onClick={() => exportCurrentConversation('json')}
              title="Export JSON"
              className="px-2 py-1 border border-[#2A2A34] text-[10px] text-[#B8B8C4] hover:text-white rounded"
            >
              JSON
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Import JSON"
              className="px-2 py-1 border border-[#2A2A34] text-[10px] text-[#B8B8C4] hover:text-white rounded"
            >
              Import
            </button>
            <input ref={importInputRef} type="file" accept=".json" onChange={handleImportFile} className="hidden" />
          </div>

          {importError && <div className="text-[10px] text-red-400">{importError}</div>}

          {conversations.length === 0 ? (
            <div className="text-[11px] text-[#7E7E8B] py-2 text-center">No saved conversations yet.</div>
          ) : (
            <div className="space-y-1">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-[11px] ${c.id === activeConv.id
                      ? 'border-[#C7A46A]/50 bg-[#C7A46A]/10 text-white'
                      : 'border-[#22222B] bg-[#0C0C0F] text-[#B8B8C4] hover:border-[#353544]'
                    }`}
                >
                  {renamingId === c.id ? (
                    <form
                      className="flex-1 flex gap-1"
                      onSubmit={(e) => {
                        e.preventDefault();
                        renameConversation(c.id, renameText);
                        setRenamingId(null);
                      }}
                    >
                      <input
                        value={renameText}
                        onChange={(e) => setRenameText(e.target.value)}
                        className="flex-1 bg-black border border-[#C7A46A]/50 px-1.5 py-0.5 text-[11px] text-white rounded"
                        autoFocus
                      />
                      <button type="submit" className="text-[10px] text-cyan-300 px-1">Save</button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { selectConversation(c.id); setHistoryOpen(false); }}
                      className="flex-1 text-left truncate"
                    >
                      {c.pinned ? '📌 ' : ''}{c.title}
                    </button>
                  )}
                  <div className="flex items-center gap-1 shrink-0 text-[10px]">
                    <button
                      type="button"
                      onClick={() => togglePinConversation(c.id)}
                      title={c.pinned ? 'Unpin' : 'Pin'}
                      className="text-[#8E8E99] hover:text-amber-300 px-1"
                    >
                      📌
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRenamingId(c.id); setRenameText(c.title); }}
                      title="Rename"
                      className="text-[#8E8E99] hover:text-white px-1"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConversation(c.id)}
                      title="Delete"
                      className="text-[#8E8E99] hover:text-red-400 px-1"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Message Transcript */}
      <div
        ref={listRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-3 py-3 space-y-3 custom-scrollbar min-h-0"
      >
        {messages.length === 0 ? (
          <div className="h-full flex flex-col justify-center items-center text-center px-2 space-y-4">
            <div>
              <div className="text-[#C7A46A] text-lg mb-1">◈</div>
              <h3 className="text-sm font-semibold text-white">Physics Copilot</h3>
              <p className="text-[11px] text-[#8E8E99] mt-1 max-w-xs">
                Ask about orbital mechanics, Hamiltonian invariants, or issue direct commands like <code className="text-cyan-300">load figure-8</code> or <code className="text-cyan-300">integrator yoshida4</code>.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 w-full max-w-sm">
              {STARTER_PROMPTS.map((sp) => (
                <button
                  key={sp.label}
                  type="button"
                  onClick={() => sendMessage(sp.text)}
                  className="text-left px-2.5 py-2 rounded border border-[#252530] bg-[#131319] hover:border-[#C7A46A]/50 text-[11px] text-[#D4D4DE] hover:text-white transition-colors"
                >
                  {sp.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              {m.role === 'user' ? (
                <div className="max-w-[88%] space-y-1">
                  {editingMsgId === m.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        editAndResend(m.id, editingText);
                        setEditingMsgId(null);
                      }}
                      className="bg-[#181820] border border-[#C7A46A]/60 rounded-lg p-2 space-y-1.5"
                    >
                      <textarea
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        rows={2}
                        className="w-full bg-[#0C0C0F] border border-[#2A2A34] text-xs text-white p-1.5 rounded focus:outline-none"
                      />
                      <div className="flex justify-end gap-1.5 text-[10px]">
                        <button type="button" onClick={() => setEditingMsgId(null)} className="text-[#8E8E99] px-2 py-0.5">Cancel</button>
                        <button type="submit" className="bg-[#C7A46A]/25 border border-[#C7A46A]/60 text-white px-2 py-0.5 rounded">Send</button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="rounded-2xl rounded-tr-xs bg-[#1F1F27] text-[#EDEDF0] border border-[#2E2E3A] px-3.5 py-2 text-xs leading-relaxed break-words shadow-sm">
                        {m.content}
                      </div>
                      <div className="flex justify-end gap-2 text-[10px] text-[#7A7A88]">
                        <button
                          type="button"
                          onClick={() => { setEditingMsgId(m.id); setEditingText(m.content); }}
                          className="hover:text-white"
                        >
                          Edit
                        </button>
                        <button type="button" onClick={() => handleCopy(m.id, m.content)} className="hover:text-white">
                          {copiedId === m.id ? '✓ Copied' : 'Copy'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="w-full space-y-1.5">
                  <div className="flex items-center gap-2 text-[10px] text-[#8E8E99]">
                    <span className="text-[#C7A46A]">◈</span>
                    <span className="font-mono">{m.model || model}</span>
                    {m.status === 'streaming' && (
                      <span className="text-cyan-300 font-mono">● streaming</span>
                    )}
                    {m.status === 'cancelled' && (
                      <span className="text-amber-300 font-mono">stopped</span>
                    )}
                  </div>

                  {m.content ? (
                    <FormattedMessage content={m.content} />
                  ) : m.status === 'streaming' ? (
                    <div className="text-xs text-[#8E8E99] italic">Waiting for first token…</div>
                  ) : null}

                  {m.status === 'error' && m.error && (
                    <div className="p-2.5 rounded border border-red-500/40 bg-red-950/25 text-xs text-red-200 space-y-1.5">
                      <div>⚠ {m.error.userMessage}</div>
                      <div className="flex gap-2 text-[10px]">
                        {m.error.retryable && (
                          <button
                            type="button"
                            onClick={() => regenerateMessage(m.id)}
                            className="px-2 py-0.5 border border-red-400/50 hover:bg-red-500/20 rounded"
                          >
                            Retry
                          </button>
                        )}
                        {m.error.suggestedAction && (
                          <button
                            type="button"
                            onClick={() => {
                              if (m.error.suggestedAction === 'open_settings') onOpenApiKeyModal?.();
                              else setSettingsOpen(true);
                            }}
                            className="px-2 py-0.5 border border-[#C7A46A]/50 text-[#C7A46A] rounded"
                          >
                            Open Settings
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {m.status !== 'streaming' && m.content && (
                    <div className="flex items-center gap-2.5 text-[10px] text-[#7A7A88] pt-0.5">
                      <button type="button" onClick={() => handleCopy(m.id, m.content)} className="hover:text-white">
                        {copiedId === m.id ? '✓ Copied' : 'Copy'}
                      </button>
                      <button type="button" onClick={() => regenerateMessage(m.id)} className="hover:text-white">
                        Regenerate
                      </button>
                      {speech.speakingMessageId === m.id && speech.ttsState !== 'idle' ? (
                        <>
                          {speech.ttsState === 'loading' ? (
                            <span className="text-cyan-300 font-mono">
                              {speech.ttsStatusText || 'Preparing neural voice…'}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => (speech.ttsState === 'paused' ? speech.resume() : speech.pause())}
                              className="text-cyan-300 hover:text-cyan-200"
                            >
                              {speech.ttsState === 'paused' ? 'Resume' : 'Pause'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => speech.stop()}
                            className="text-amber-300 hover:text-amber-200"
                          >
                            Stop
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => speech.speak(m.content, { messageId: m.id })}
                          className="hover:text-white"
                        >
                          Read aloud
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Composer */}
      <form onSubmit={handleSubmit} className="p-2.5 border-t border-[#22222B] bg-[#101015] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <button
            type="button"
            onClick={() => setIncludeContext((v) => !v)}
            className={`px-2 py-0.5 rounded border font-mono transition-colors ${includeContext
                ? 'border-cyan-400/40 bg-cyan-400/10 text-cyan-200'
                : 'border-[#2A2A34] text-[#8E8E99]'
              }`}
          >
            {includeContext ? `● Live context (t=${simTimeLabel})` : '○ Context OFF'}
          </button>

          <div className="flex items-center gap-1.5 relative">
            <span className="text-[10px] font-mono text-[#9A9AA6] uppercase">{mode}</span>
            <button
              type="button"
              onClick={() => setToolsMenuOpen((v) => !v)}
              aria-label="Quick tools and prompts"
              className="px-2 py-0.5 rounded border border-[#2A2A34] text-[#C7A46A] hover:border-[#C7A46A]/60"
            >
              + Tools
            </button>

            {toolsMenuOpen && (
              <div className="absolute right-0 bottom-full mb-1.5 w-48 bg-[#15151C] border border-[#2E2E3A] rounded shadow-xl p-1.5 space-y-1 z-50 text-[11px]">
                <button
                  type="button"
                  onClick={() => { setToolsMenuOpen(false); narrateActive ? stopNarrate() : startNarrate(); }}
                  className="w-full text-left px-2 py-1 rounded hover:bg-[#1F1F29] text-slate-200"
                >
                  {narrateActive ? '⏹ Stop Live Narration' : '🎙 Start Live Narration'}
                </button>
                <button
                  type="button"
                  onClick={() => { setToolsMenuOpen(false); sendMessage('Give me a structured scientific report of the current simulation state.'); }}
                  className="w-full text-left px-2 py-1 rounded hover:bg-[#1F1F29] text-slate-200"
                >
                  📄 Generate Report
                </button>
                <button
                  type="button"
                  onClick={() => { setToolsMenuOpen(false); sendMessage('You are a viva judge. Ask me one tough question about this simulation.'); }}
                  className="w-full text-left px-2 py-1 rounded hover:bg-[#1F1F29] text-slate-200"
                >
                  ⚖ Viva Judge Question
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Voice typing live status / partial transcript / error */}
        {(voiceInput.isListening || voiceInput.partialText || voiceInput.errorMsg) && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-2 px-2 py-1 rounded border border-white/10 bg-[#14141D] text-[10px]"
          >
            {voiceInput.errorMsg ? (
              <span className="text-amber-300 truncate">{voiceInput.errorMsg}</span>
            ) : (
              <span className="text-cyan-200 truncate">
                {voiceInput.partialText
                  ? `🎤 "${voiceInput.partialText}"`
                  : '🎤 Listening… speak clearly (browser-native fallback may use cloud)'}
              </span>
            )}
            {voiceInput.errorMsg && (
              <button
                type="button"
                onClick={voiceInput.clearError}
                className="text-slate-400 hover:text-white shrink-0"
              >
                ✕
              </button>
            )}
          </div>
        )}

        <div className="flex items-end gap-2 relative">
          {showJumpToBottom && (
            <button
              type="button"
              onClick={() => {
                const el = listRef.current;
                if (el) {
                  el.scrollTop = el.scrollHeight;
                  isNearBottomRef.current = true;
                  setShowJumpToBottom(false);
                }
              }}
              className="absolute -top-9 right-1 z-10 px-2.5 py-1 rounded-full bg-[#181822] border border-[#C7A46A]/50 text-[10px] text-[#E6C78E] shadow-md hover:bg-[#222230]"
            >
              Jump to Bottom ↓
            </button>
          )}
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={2}
            placeholder="Ask physics or command ('load figure-8', 'pause', 'integrator yoshida4')..."
            className="flex-1 bg-[#17171E] border border-[#2C2C38] focus:border-[#C7A46A] rounded-md px-3 py-2 text-xs text-white placeholder:text-[#7E7E8B] resize-none focus:outline-none custom-scrollbar"
          />
          <VoiceInputButton
            isListening={voiceInput.isListening}
            isSupported={voiceInput.isSupported}
            onToggle={voiceInput.toggle}
            onCancel={voiceInput.cancel}
          />
          {loading ? (
            <button
              type="button"
              onClick={cancelGeneration}
              className="px-3 py-2 rounded-md bg-red-500/20 border border-red-400/60 text-red-200 text-xs font-semibold hover:bg-red-500/30 shrink-0"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="px-3.5 py-2 rounded-md bg-[#C7A46A]/20 border border-[#C7A46A]/60 text-white text-xs font-semibold hover:bg-[#C7A46A]/30 disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            >
              Send
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
