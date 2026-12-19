/**
 * Vercel Serverless Function: POST /api/chat
 * Validated, rate-limited non-streaming completion endpoint.
 * Never exposes GROQ_API_KEY or silently swaps models.
 */
import { validateChatRequest, REQUEST_LIMITS } from '../server/assistant/requestValidator.js';
import { checkRateLimit, getClientIp } from '../server/assistant/rateLimiter.js';

export default async function handler(req, res) {
  const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.', requestId } });
  }

  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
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
      body: JSON.stringify({ ...validation.upstreamBody, stream: false }),
      signal: controller.signal,
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({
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

    return res.status(200).json(data);
  } catch (err) {
    if (err?.name === 'AbortError') {
      return res.status(504).json({
        error: {
          code: 'NETWORK_ERROR',
          category: 'network',
          userMessage: 'Request timed out or was cancelled.',
          retryable: true,
        },
      });
    }
    return res.status(502).json({
      error: {
        code: 'NETWORK_ERROR',
        category: 'network',
        userMessage: 'Failed to reach upstream AI provider.',
        retryable: true,
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}
