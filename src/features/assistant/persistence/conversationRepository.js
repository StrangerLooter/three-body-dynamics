/**
 * Local-first conversation repository backed by IndexedDB (with in-memory fallback).
 * Never persists API keys, secrets, or temporary chats.
 */

import { createId } from '../core/messageFactory.js';

const DB_NAME = 'three_body_copilot_db';
const DB_VERSION = 1;
const STORE_CONVERSATIONS = 'conversations';
const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB cap

const memoryStore = new Map();

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDB()) return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_CONVERSATIONS)) {
        const store = db.createObjectStore(STORE_CONVERSATIONS, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export function createConversationRecord({
  id = createId('conv'),
  title = 'New Physics Chat',
  messages = [],
  pinned = false,
  archived = false,
  temporary = false,
  model = null,
  mode = 'normal',
} = {}) {
  const now = new Date().toISOString();
  return {
    id,
    title,
    messages,
    pinned,
    archived,
    temporary,
    model,
    mode,
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveConversationTitle(messages = []) {
  const firstUser = messages.find((m) => m.role === 'user' && m.content?.trim());
  if (!firstUser) return 'New Physics Chat';
  const clean = firstUser.content.trim().replace(/\s+/g, ' ');
  return clean.length > 48 ? `${clean.slice(0, 45)}...` : clean;
}

export const conversationRepository = {
  async list({ includeArchived = false } = {}) {
    let items = [];
    if (hasIndexedDB()) {
      try {
        const db = await openDB();
        items = await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
          const req = tx.objectStore(STORE_CONVERSATIONS).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => reject(req.error);
        });
      } catch (_err) {
        items = Array.from(memoryStore.values());
      }
    } else {
      items = Array.from(memoryStore.values());
    }

    return items
      .filter((c) => !c.temporary && (includeArchived || !c.archived))
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  },

  async save(conversation) {
    if (!conversation || conversation.temporary) return conversation;
    const record = {
      ...conversation,
      updatedAt: new Date().toISOString(),
    };
    memoryStore.set(record.id, record);
    if (hasIndexedDB()) {
      try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
          tx.objectStore(STORE_CONVERSATIONS).put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch (_err) { /* fallback to memoryStore */ }
    }
    return record;
  },

  async get(id) {
    if (!id) return null;
    if (hasIndexedDB()) {
      try {
        const db = await openDB();
        const found = await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CONVERSATIONS, 'readonly');
          const req = tx.objectStore(STORE_CONVERSATIONS).get(id);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => reject(req.error);
        });
        if (found) return found;
      } catch (_err) { /* fallback */ }
    }
    return memoryStore.get(id) || null;
  },

  async remove(id) {
    memoryStore.delete(id);
    if (hasIndexedDB()) {
      try {
        const db = await openDB();
        await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_CONVERSATIONS, 'readwrite');
          tx.objectStore(STORE_CONVERSATIONS).delete(id);
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch (_err) { /* ignore */ }
    }
  },

  async search(query) {
    const q = (query || '').trim().toLowerCase();
    const all = await this.list();
    if (!q) return all;
    return all.filter((c) => {
      if ((c.title || '').toLowerCase().includes(q)) return true;
      return (c.messages || []).some((m) => (m.content || '').toLowerCase().includes(q));
    });
  },

  exportConversation(conversation, format = 'markdown') {
    const msgs = conversation?.messages || [];
    const title = conversation?.title || 'Physics Copilot Conversation';
    if (format === 'json') {
      return JSON.stringify(
        {
          schemaVersion: 1,
          exportedAt: new Date().toISOString(),
          title,
          model: conversation?.model || null,
          mode: conversation?.mode || 'normal',
          messages: msgs.map((m) => ({
            id: m.id,
            role: m.role,
            content: String(m.content || ''),
            status: m.status || 'complete',
            createdAt: m.createdAt || null,
          })),
        },
        null,
        2
      );
    }
    if (format === 'markdown') {
      const body = msgs
        .map((m) => `### ${m.role === 'user' ? 'User' : 'Physics Copilot'}\n\n${m.content || ''}`)
        .join('\n\n---\n\n');
      return `# ${title}\n\n${body}`;
    }
    const body = msgs
      .map((m) => `[${String(m.role || 'user').toUpperCase()}]\n${m.content || ''}`)
      .join('\n\n---\n\n');
    return `THREE-BODY DYNAMICS — ${title}\n${'='.repeat(45)}\n\n${body}`;
  },

  validateImportJSON(rawText) {
    if (typeof rawText !== 'string' || rawText.length > MAX_IMPORT_BYTES) {
      throw new Error('Imported file exceeds 2 MB size limit or is invalid.');
    }
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.messages)) {
      throw new Error('Invalid conversation schema: missing messages array.');
    }
    const safeMessages = parsed.messages
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(0, 200)
      .map((m) => ({
        id: createId('msg'),
        role: m.role,
        content: m.content.slice(0, 8000),
        status: 'complete',
        createdAt: typeof m.createdAt === 'string' ? m.createdAt : new Date().toISOString(),
      }));
    return createConversationRecord({
      title: typeof parsed.title === 'string' ? parsed.title.slice(0, 80) : deriveConversationTitle(safeMessages),
      messages: safeMessages,
      model: typeof parsed.model === 'string' ? parsed.model : null,
      mode: typeof parsed.mode === 'string' ? parsed.mode : 'normal',
    });
  },
};
