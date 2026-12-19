/**
 * Vercel Serverless Function: POST /api/chat/stream
 * Real end-to-end SSE streaming proxy with request validation, rate limiting,
 * disconnect cancellation propagation, and normalized stream events.
 */
import { validateChatRequest, REQUEST_LIMITS } from '../../server/assistant/requestValidator.js';
import { checkRateLimit, getClientIp } from '../../server/assistant/rateLimiter.js';
import { parseSSEStream } from '../../src/features/assistant/api/streamParser.js';

function writeEvent(res, payload) {
  if (res.writableEnded || res.destroyed) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export default async function handler(req, res) {
  const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.', requestId } });
  }

  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(415).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Content-Type must be application/json.', requestId } });
  }

  const apiKey = (process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(501).json({
      error: {
        code: 'SERVER_NOT_CONFIGURED',
        category: 'auth',
        userMessage: 'Hosted AI is not configured on this server. Add a session BYOK key in Settings.',
        retryable: false,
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
        userMessage: `Too many requests. Try again in ${Math.ceil(rl.retryAfterMs / 1000)}s.`,
        retryable: true,
        retryAfterMs: rl.retryAfterMs,
      },
    });
  }

  const validation = validateChatRequest(req.body);
  if (!validation.ok) {
    return res.status(validation.status).json({
      error: {
        code: validation.code,
        category: 'client',
        userMessage: validation.userMessage,
        retryable: false,
      },
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_LIMITS.upstreamTimeoutMs);
  req.on?.('close', () => controller.abort());

  try {
    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ ...validation.upstreamBody, stream: true }),
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      return res.status(upstream.status || 502).json({
        error: {
          code: upstream.status === 404 ? 'MODEL_UNAVAILABLE' : upstream.status === 429 ? 'RATE_LIMITED' : 'PROVIDER_ERROR',
          category: 'provider',
          userMessage:
            upstream.status === 404
              ? `Model "${validation.model}" is currently unavailable on Groq.`
              : 'Upstream AI provider returned an error.',
          retryable: upstream.status >= 500 || upstream.status === 429,
          providerStatus: upstream.status,
        },
      });
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    const requestId = `req_${Date.now().toString(36)}`;
    writeEvent(res, {
      type: 'message_start',
      requestId,
      model: validation.model,
      turnId: validation.turnId,
    });

    for await (const evt of parseSSEStream(upstream.body)) {
      if (controller.signal.aborted || res.writableEnded || res.destroyed) break;
      if (evt.type === 'stream_done') break;
      const delta = evt.choices?.[0]?.delta?.content;
      if (delta) {
        writeEvent(res, { type: 'content_delta', delta });
      }
      if (evt.x_groq?.usage || evt.usage) {
        const u = evt.x_groq?.usage || evt.usage;
        writeEvent(res, {
          type: 'usage',
          inputTokens: u.prompt_tokens ?? null,
          outputTokens: u.completion_tokens ?? null,
        });
      }
    }

    if (!res.writableEnded && !res.destroyed) {
      writeEvent(res, { type: 'message_complete', finishReason: 'stop' });
      res.write('data: [DONE]\n\n');
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      return res.status(err?.name === 'AbortError' ? 504 : 502).json({
        error: {
          code: 'STREAM_INTERRUPTED',
          category: 'network',
          userMessage: 'Streaming connection interrupted.',
          retryable: true,
        },
      });
    }
    if (!res.writableEnded && !res.destroyed) {
      writeEvent(res, {
        type: 'message_error',
        error: {
          code: err?.name === 'AbortError' ? 'CANCELLED' : 'STREAM_INTERRUPTED',
          category: 'network',
          userMessage: err?.name === 'AbortError' ? 'Generation stopped.' : 'Stream interrupted.',
          retryable: true,
        },
      });
      res.end();
    }
  } finally {
    clearTimeout(timeout);
  }
}
