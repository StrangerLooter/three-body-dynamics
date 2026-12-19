import { useState, useRef, useEffect, useCallback } from 'react';
import { DEFAULT_MODEL_ID, isModelAllowed } from '../config/modelRegistry.js';
import { isModeAllowed } from '../config/assistantModes.js';
import { resolveGenerationParams } from '../config/generationProfiles.js';
import { buildSimulationContext } from '../context/buildSimulationContext.js';
import { createMessage, createId, TURN_STATUSES } from '../core/messageFactory.js';
import { normalizeUnknownError } from '../core/errorMapper.js';
import { groqAdapter, stripThinkTags } from '../providers/groqAdapter.js';
import { parseNaturalLanguageCommand } from '../commands/commandParser.js';
import {
  conversationRepository,
  createConversationRecord,
  deriveConversationTitle,
} from '../persistence/conversationRepository.js';
import { getLocalPhysicsAnswer, getStoredApiKey, saveStoredApiKey } from '../../../services/aiService.js';
import { speakText, stopSpeech } from '../../../services/speechService.js';
import { downloadTextFile } from '../../../services/exportService.js';

const SETTINGS_STORAGE_KEY = 'copilot_settings_v1';

function loadSavedSettings() {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_e) {
    return {};
  }
}

function saveSettings(settings) {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (_e) { /* ignore */ }
}

export function useAssistant({ getSimulationState, getCommandActions }) {
  const initial = loadSavedSettings();
  const [open, setOpen] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(() =>
    createConversationRecord({
      model: isModelAllowed(initial.model) ? initial.model : DEFAULT_MODEL_ID,
      mode: isModeAllowed(initial.mode) ? initial.mode : 'normal',
    })
  );
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState(isModeAllowed(initial.mode) ? initial.mode : 'normal');
  const [model, setModel] = useState(isModelAllowed(initial.model) ? initial.model : DEFAULT_MODEL_ID);
  const [responseStyle, setResponseStyle] = useState(initial.responseStyle || 'balanced');
  const [temperature, setTemperature] = useState(
    typeof initial.temperature === 'number' ? initial.temperature : null
  );
  const [maxOutputTokens, setMaxOutputTokens] = useState(
    typeof initial.maxOutputTokens === 'number' ? initial.maxOutputTokens : null
  );
  const [includeContext, setIncludeContext] = useState(initial.includeContext !== false);
  const [contextDetail, setContextDetail] = useState(initial.contextDetail || 'compact');
  const [temporaryChat, setTemporaryChat] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sessionKey, setSessionKey] = useState(getStoredApiKey());
  const [narrateTimer, setNarrateTimer] = useState(null);

  const abortControllerRef = useRef(null);
  const activeConvIdRef = useRef(activeConv.id);
  const narrateRunningRef = useRef(false);

  activeConvIdRef.current = activeConv.id;

  // Load persisted conversations on mount
  useEffect(() => {
    conversationRepository.list().then((list) => {
      setConversations(list);
    });
  }, []);

  // Persist non-sensitive preferences
  useEffect(() => {
    saveSettings({
      mode,
      model,
      responseStyle,
      temperature,
      maxOutputTokens,
      includeContext,
      contextDetail,
    });
  }, [mode, model, responseStyle, temperature, maxOutputTokens, includeContext, contextDetail]);

  const persistConv = useCallback(async (conv) => {
    if (!conv || conv.temporary || conv.messages.length === 0) return;
    const saved = await conversationRepository.save(conv);
    setConversations((prev) => {
      const rest = prev.filter((c) => c.id !== saved.id);
      return [saved, ...rest].sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
    });
  }, []);

  const updateSessionKey = useCallback((k, { persist = false } = {}) => {
    saveStoredApiKey(k, { persist });
    setSessionKey(getStoredApiKey());
  }, []);

  const resetGenerationSettings = useCallback(() => {
    setResponseStyle('balanced');
    setTemperature(null);
    setMaxOutputTokens(null);
  }, []);

  const cancelGeneration = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setLoading(false);
  }, []);

  const streamAssistantReply = useCallback(
    async ({ baseMessages, modelMessages = null, convId, isTemp, userPromptText, assistantId }) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setLoading(true);

      const { sim, sysB } = getSimulationState?.() || {};
      const ctx = includeContext
        ? buildSimulationContext(sim, sysB, { detail: contextDetail })
        : { text: '', meta: null };

      try {
        const actions = getCommandActions?.() || {};
        const nlpReply = parseNaturalLanguageCommand(userPromptText, actions);
        if (nlpReply) {
          const doneMsg = createMessage({
            id: assistantId,
            conversationId: convId,
            role: 'assistant',
            content: nlpReply,
            status: TURN_STATUSES.COMPLETE,
            model: 'local-command',
            mode,
            contextMeta: ctx.meta,
          });
          const nextConv = {
            ...activeConv,
            id: convId,
            temporary: isTemp,
            title: activeConv.title === 'New Physics Chat' ? deriveConversationTitle(baseMessages) : activeConv.title,
            messages: [...baseMessages, doneMsg],
          };
          if (activeConvIdRef.current === convId) setActiveConv(nextConv);
          await persistConv(nextConv);
          return;
        }

        const localAnswer = getLocalPhysicsAnswer(userPromptText, !!sessionKey);
        if (localAnswer) {
          const doneMsg = createMessage({
            id: assistantId,
            conversationId: convId,
            role: 'assistant',
            content: localAnswer,
            status: TURN_STATUSES.COMPLETE,
            model: 'local-status',
            mode,
            contextMeta: ctx.meta,
          });
          const nextConv = {
            ...activeConv,
            id: convId,
            temporary: isTemp,
            title: activeConv.title === 'New Physics Chat' ? deriveConversationTitle(baseMessages) : activeConv.title,
            messages: [...baseMessages, doneMsg],
          };
          if (activeConvIdRef.current === convId) setActiveConv(nextConv);
          await persistConv(nextConv);
          return;
        }

        const genParams = resolveGenerationParams({
          mode,
          responseStyle,
          modelId: model,
          overrides: {
            ...(temperature != null ? { temperature } : {}),
            ...(maxOutputTokens != null ? { maxOutputTokens } : {}),
          },
        });

        let accumulated = '';
        let actualModel = model;
        let usage = null;
        let lastFlush = 0;

        const updateActiveAssistant = (patch) => {
          if (activeConvIdRef.current !== convId) return;
          setActiveConv((prev) => ({
            ...prev,
            messages: prev.messages.map((m) => (m.id === assistantId ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m)),
          }));
        };

        for await (const evt of groqAdapter.stream(
          {
            apiKey: sessionKey,
            model,
            mode,
            responseStyle: genParams.responseStyle,
            messages: modelMessages || baseMessages,
            simulationSnapshot: ctx.text,
            generation: genParams,
            conversationId: convId,
            turnId: assistantId,
          },
          { signal: controller.signal }
        )) {
          if (activeConvIdRef.current !== convId) break;
          if (evt.type === 'message_start' && evt.model) {
            actualModel = evt.model;
          } else if (evt.type === 'content_delta' && evt.delta) {
            accumulated += evt.delta;
            const now = performance.now();
            if (now - lastFlush > 45) {
              lastFlush = now;
              updateActiveAssistant({
                content: stripThinkTags(accumulated),
                status: TURN_STATUSES.STREAMING,
                model: actualModel,
              });
            }
          } else if (evt.type === 'usage') {
            usage = { inputTokens: evt.inputTokens ?? null, outputTokens: evt.outputTokens ?? null };
          }
        }

        const finalContent = stripThinkTags(accumulated) || '(No response received)';
        const finalMsg = createMessage({
          id: assistantId,
          conversationId: convId,
          role: 'assistant',
          content: finalContent,
          status: TURN_STATUSES.COMPLETE,
          model: actualModel,
          mode,
          usage,
          contextMeta: ctx.meta,
        });

        if (activeConvIdRef.current === convId) {
          setActiveConv((prev) => {
            const updated = {
              ...prev,
              title: prev.title === 'New Physics Chat' ? deriveConversationTitle(baseMessages) : prev.title,
              model: actualModel,
              mode,
              messages: prev.messages.map((m) => (m.id === assistantId ? finalMsg : m)),
            };
            persistConv(updated);
            return updated;
          });
        }
      } catch (err) {
        const norm = normalizeUnknownError(err);
        const isCancelled = norm.code === 'CANCELLED';
        if (activeConvIdRef.current === convId) {
          setActiveConv((prev) => {
            const updated = {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === assistantId
                  ? {
                      ...m,
                      status: isCancelled ? TURN_STATUSES.CANCELLED : TURN_STATUSES.ERROR,
                      error: isCancelled ? null : norm,
                      updatedAt: new Date().toISOString(),
                    }
                  : m
              ),
            };
            if (isCancelled && updated.messages.some((m) => m.id === assistantId && m.content)) {
              persistConv(updated);
            }
            return updated;
          });
        }
      } finally {
        if (abortControllerRef.current === controller) abortControllerRef.current = null;
        setLoading(false);
      }
    },
    [
      activeConv,
      contextDetail,
      getCommandActions,
      getSimulationState,
      includeContext,
      maxOutputTokens,
      mode,
      model,
      persistConv,
      responseStyle,
      sessionKey,
      temperature,
    ]
  );

  const sendMessage = useCallback(
    async (overrideText, options = {}) => {
      const text = (typeof overrideText === 'string' ? overrideText : input).trim();
      if (!text) return;
      if (abortControllerRef.current) abortControllerRef.current.abort();

      if (typeof overrideText !== 'string') setInput('');

      const convId = activeConv.id;
      const prependMessages = Array.isArray(options?.prependMessages) ? options.prependMessages : [];
      const actionContext = typeof options?.actionContext === 'string' ? options.actionContext.trim() : '';
      const llmPromptText = actionContext
        ? `${text}\n\n[Completed JARVIS actions before this question: ${actionContext}]`
        : text;
      const userMsg = createMessage({
        conversationId: convId,
        role: 'user',
        content: text,
        status: TURN_STATUSES.COMPLETE,
        mode,
      });
      const assistantId = createId('msg');
      const placeholder = createMessage({
        id: assistantId,
        conversationId: convId,
        role: 'assistant',
        content: '',
        status: TURN_STATUSES.STREAMING,
        model,
        mode,
        parentTurnId: userMsg.id,
      });

      const baseMessages = [...activeConv.messages, ...prependMessages, userMsg];
      const modelBaseMessages = actionContext
        ? [...activeConv.messages, ...prependMessages, { ...userMsg, content: llmPromptText }]
        : baseMessages;
      setActiveConv((prev) => ({
        ...prev,
        title: prev.title === 'New Physics Chat' ? deriveConversationTitle(baseMessages) : prev.title,
        messages: [...baseMessages, placeholder],
      }));

      await streamAssistantReply({
        baseMessages,
        modelMessages: modelBaseMessages,
        convId,
        isTemp: temporaryChat,
        userPromptText: text,
        assistantId,
      });
    },
    [activeConv, input, mode, model, streamAssistantReply, temporaryChat]
  );

  const regenerateMessage = useCallback(
    async (targetMessageId) => {
      if (loading) return;
      const msgs = activeConv.messages;
      const targetIdx = targetMessageId
        ? msgs.findIndex((m) => m.id === targetMessageId)
        : msgs.length - 1;
      if (targetIdx < 0) return;

      let userIdx = -1;
      for (let i = targetIdx; i >= 0; i--) {
        if (msgs[i].role === 'user') {
          userIdx = i;
          break;
        }
      }
      if (userIdx === -1) return;

      const baseMessages = msgs.slice(0, userIdx + 1);
      const userPromptText = msgs[userIdx].content;
      const assistantId = createId('msg');
      const placeholder = createMessage({
        id: assistantId,
        conversationId: activeConv.id,
        role: 'assistant',
        content: '',
        status: TURN_STATUSES.STREAMING,
        model,
        mode,
        parentTurnId: msgs[userIdx].id,
      });

      setActiveConv((prev) => ({
        ...prev,
        messages: [...baseMessages, placeholder],
      }));

      await streamAssistantReply({
        baseMessages,
        convId: activeConv.id,
        isTemp: temporaryChat,
        userPromptText,
        assistantId,
      });
    },
    [activeConv, loading, mode, model, streamAssistantReply, temporaryChat]
  );

  const editAndResend = useCallback(
    async (userMsgId, newText) => {
      const clean = (newText || '').trim();
      if (!clean || loading) return;
      const idx = activeConv.messages.findIndex((m) => m.id === userMsgId && m.role === 'user');
      if (idx < 0) return;

      const editedUser = { ...activeConv.messages[idx], content: clean, updatedAt: new Date().toISOString() };
      const baseMessages = [...activeConv.messages.slice(0, idx), editedUser];
      const assistantId = createId('msg');
      const placeholder = createMessage({
        id: assistantId,
        conversationId: activeConv.id,
        role: 'assistant',
        content: '',
        status: TURN_STATUSES.STREAMING,
        model,
        mode,
        parentTurnId: editedUser.id,
      });

      setActiveConv((prev) => ({ ...prev, messages: [...baseMessages, placeholder] }));
      await streamAssistantReply({
        baseMessages,
        convId: activeConv.id,
        isTemp: temporaryChat,
        userPromptText: clean,
        assistantId,
      });
    },
    [activeConv, loading, mode, model, streamAssistantReply, temporaryChat]
  );

  const newChat = useCallback(
    (isTemp = temporaryChat) => {
      cancelGeneration();
      const fresh = createConversationRecord({ model, mode, temporary: isTemp });
      setActiveConv(fresh);
    },
    [cancelGeneration, mode, model, temporaryChat]
  );

  const selectConversation = useCallback(
    async (id) => {
      cancelGeneration();
      const found = await conversationRepository.get(id);
      if (found) {
        setTemporaryChat(false);
        setActiveConv(found);
      }
    },
    [cancelGeneration]
  );

  const togglePinConversation = useCallback(async (id) => {
    const found = await conversationRepository.get(id);
    if (!found) return;
    const updated = await conversationRepository.save({ ...found, pinned: !found.pinned });
    setConversations((prev) =>
      prev
        .map((c) => (c.id === id ? updated : c))
        .sort((a, b) => (Boolean(a.pinned) !== Boolean(b.pinned) ? (a.pinned ? -1 : 1) : new Date(b.updatedAt) - new Date(a.updatedAt)))
    );
  }, []);

  const renameConversation = useCallback(async (id, nextTitle) => {
    const clean = (nextTitle || '').trim();
    if (!clean) return;
    const found = await conversationRepository.get(id);
    if (!found) return;
    const updated = await conversationRepository.save({ ...found, title: clean.slice(0, 80) });
    setConversations((prev) => prev.map((c) => (c.id === id ? updated : c)));
    if (activeConvIdRef.current === id) setActiveConv(updated);
  }, []);

  const deleteConversation = useCallback(
    async (id) => {
      await conversationRepository.remove(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvIdRef.current === id) {
        setActiveConv(createConversationRecord({ model, mode, temporary: temporaryChat }));
      }
    },
    [mode, model, temporaryChat]
  );

  const toggleTemporaryChat = useCallback(() => {
    cancelGeneration();
    setTemporaryChat((prev) => {
      const next = !prev;
      setActiveConv(createConversationRecord({ model, mode, temporary: next, title: next ? 'Temporary Chat' : 'New Physics Chat' }));
      return next;
    });
  }, [cancelGeneration, mode, model]);

  const exportCurrentConversation = useCallback(
    (format = 'markdown') => {
      if (!activeConv.messages.length) return;
      const content = conversationRepository.exportConversation(activeConv, format);
      const ext = format === 'json' ? 'json' : format === 'markdown' ? 'md' : 'txt';
      const mime = format === 'json' ? 'application/json' : 'text/plain';
      downloadTextFile(content, `physics-copilot-${Date.now()}.${ext}`, mime);
    },
    [activeConv]
  );

  const importConversationJSON = useCallback(async (rawText) => {
    const conv = conversationRepository.validateImportJSON(rawText);
    const saved = await conversationRepository.save(conv);
    setConversations((prev) => [saved, ...prev]);
    setTemporaryChat(false);
    setActiveConv(saved);
  }, []);

  const startNarrate = useCallback(() => {
    setMode('narrate');
    stopSpeech();
    if (narrateTimer) {
      clearInterval(narrateTimer);
      setNarrateTimer(null);
    }

    const runOnce = async () => {
      if (narrateRunningRef.current) return;
      narrateRunningRef.current = true;
      try {
        const { sim, sysB } = getSimulationState?.() || {};
        const ctx = buildSimulationContext(sim, sysB, { detail: 'compact' });
        const res = await groqAdapter.generate({
          apiKey: sessionKey,
          model,
          mode: 'narrate',
          responseStyle: 'concise',
          messages: [{ role: 'user', content: 'Narrate the current orbital motion briefly.' }],
          simulationSnapshot: ctx.text,
        });
        const msg = createMessage({
          conversationId: activeConvIdRef.current,
          role: 'assistant',
          content: `🎙 ${res.content}`,
          status: TURN_STATUSES.COMPLETE,
          model: res.model,
          mode: 'narrate',
        });
        setActiveConv((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
        speakText(res.content);
      } catch (_e) { /* silent skip on narrate poll failure */ } finally {
        narrateRunningRef.current = false;
      }
    };

    runOnce();
    const id = setInterval(runOnce, 9000);
    setNarrateTimer(id);
  }, [getSimulationState, model, narrateTimer, sessionKey]);

  const stopNarrate = useCallback(() => {
    if (narrateTimer) {
      clearInterval(narrateTimer);
      setNarrateTimer(null);
    }
    stopSpeech();
    narrateRunningRef.current = false;
    setMode('normal');
  }, [narrateTimer]);

  useEffect(() => {
    return () => {
      if (narrateTimer) clearInterval(narrateTimer);
      stopSpeech();
    };
  }, [narrateTimer]);

  const filteredConversations = searchQuery.trim()
    ? conversations.filter((c) => {
        const q = searchQuery.toLowerCase();
        return (
          (c.title || '').toLowerCase().includes(q) ||
          (c.messages || []).some((m) => (m.content || '').toLowerCase().includes(q))
        );
      })
    : conversations;

  const appendLocalTurn = useCallback(
    async (userText, assistantText, modelTag = 'jarvis-control') => {
      const cleanUser = String(userText || '').trim();
      const cleanReply = String(assistantText || '').trim();
      if (!cleanUser && !cleanReply) return [];
      const convId = activeConvIdRef.current;
      const additions = [];
      if (cleanUser) {
        additions.push(
          createMessage({
            conversationId: convId,
            role: 'user',
            content: cleanUser,
            status: TURN_STATUSES.COMPLETE,
            mode,
          })
        );
      }
      if (cleanReply) {
        additions.push(
          createMessage({
            conversationId: convId,
            role: 'assistant',
            content: cleanReply,
            status: TURN_STATUSES.COMPLETE,
            model: modelTag,
            mode,
          })
        );
      }
      setActiveConv((prev) => {
        const nextMsgs = [...prev.messages, ...additions];
        const updated = {
          ...prev,
          title: prev.title === 'New Physics Chat' ? deriveConversationTitle(nextMsgs) : prev.title,
          messages: nextMsgs,
        };
        persistConv(updated);
        return updated;
      });
      return additions;
    },
    [mode, persistConv]
  );

  return {
    open,
    setOpen,
    conversations: filteredConversations,
    activeConv,
    messages: activeConv.messages,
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
    contextDetail,
    setContextDetail,
    temporaryChat,
    toggleTemporaryChat,
    searchQuery,
    setSearchQuery,
    sessionKey,
    updateSessionKey,
    sendMessage,
    appendLocalTurn,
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
    narrateActive: Boolean(narrateTimer),
    startNarrate,
    stopNarrate,
  };
}
