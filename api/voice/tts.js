/**
 * Vercel Serverless Function: POST /api/voice/tts
 * Clean-room streaming Gemini TTS proxy (Interactions API -> 24 kHz PCM16 SSE).
 * Never exposes GEMINI_API_KEY to the browser; returns 501 cleanly when unconfigured.
 */
import { checkRateLimit, getClientIp } from '../../server/assistant/rateLimiter.js';

const GEMINI_INTERACTIONS_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const DEFAULT_TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const DEFAULT_TTS_VOICE = 'Charon';
const MAX_TEXT_LEN = 400;

export default async function handler(req, res) {
  const requestId = `tts_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.', requestId } });
  }

  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return res.status(415).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Content-Type must be application/json.', requestId } });
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(501).json({
      error: {
        code: 'TTS_NOT_CONFIGURED',
        category: 'config',
        userMessage: 'Cloud TTS is not configured on this server. Using browser voice.',
        retryable: false,
        requestId,
      },
    });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(Math.ceil(rl.retryAfterMs / 1000)));
    return res.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        category: 'provider',
        userMessage: 'Too many TTS requests. Falling back to browser voice.',
        retryable: true,
        requestId,
      },
    });
  }

  const text = String(req.body?.text || '').trim().slice(0, MAX_TEXT_LEN);
  if (!text) {
    return res.status(400).json({
      error: { code: 'INVALID_REQUEST', userMessage: 'Text is required for speech synthesis.', requestId },
    });
  }

  const voice = typeof req.body?.voice === 'string' && /^[A-Za-z]{2,24}$/.test(req.body.voice)
    ? req.body.voice
    : DEFAULT_TTS_VOICE;
  const model = typeof req.body?.model === 'string' && req.body.model.startsWith('gemini-')
    ? req.body.model.trim()
    : DEFAULT_TTS_MODEL;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  req.on?.('close', () => controller.abort());

  try {
    const upstream = await fetch(GEMINI_INTERACTIONS_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        model,
        input: [
          {
            type: 'user_input',
            content: [{ type: 'text', text }],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice }] },
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: {
          code: upstream.status === 429 ? 'RATE_LIMITED' : 'TTS_PROVIDER_ERROR',
          userMessage: 'Cloud TTS unavailable. Falling back to browser voice.',
          retryable: upstream.status >= 500 || upstream.status === 429,
          providerStatus: upstream.status,
          requestId,
        },
      });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let carry = '';

    for (;;) {
      const { value, done } = await reader.read();
      if (done || controller.signal.aborted || res.writableEnded || res.destroyed) break;
      carry += decoder.decode(value, { stream: true });
      const lines = carry.split('\n');
      carry = lines.pop() || '';
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        res.write(`data: ${payload}\n\n`);
      }
    }

    if (!res.writableEnded && !res.destroyed) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      return res.status(err?.name === 'AbortError' ? 504 : 502).json({
        error: {
          code: 'NETWORK_ERROR',
          userMessage: 'TTS stream failed.',
          retryable: true,
          requestId,
        },
      });
    }
    if (!res.writableEnded && !res.destroyed) res.end();
  } finally {
    clearTimeout(timeout);
  }
}
