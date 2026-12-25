/**
 * Vercel Serverless Function: POST /api/voice/token
 * Issues a short-lived ephemeral auth token for Gemini Live WebSocket sessions.
 * Never exposes GEMINI_API_KEY to the browser; returns 501 cleanly when unconfigured
 * so the client falls back smoothly to Classic voice mode.
 */
import { checkRateLimit, getClientIp } from '../../server/assistant/rateLimiter.js';
import { DEFAULT_LIVE_MODEL } from '../../src/features/agent-control/voice/voiceModeConfig.js';

const TOKEN_ENDPOINT = 'https://generativelanguage.googleapis.com/v1alpha/auth_tokens';
const TOKEN_TTL_MS = 10 * 60 * 1000;
const NEW_SESSION_WINDOW_MS = 60 * 1000;

export default async function handler(req, res) {
  const requestId = `vt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({
      error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.', requestId },
    });
  }

  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return res.status(415).json({
      error: { code: 'INVALID_REQUEST', userMessage: 'Content-Type must be application/json.', requestId },
    });
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(501).json({
      error: {
        code: 'LIVE_NOT_CONFIGURED',
        category: 'config',
        userMessage: 'Gemini Live voice is not configured on this server. Using Classic mode.',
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
        userMessage: `Too many Live voice requests. Try again in ${Math.ceil(rl.retryAfterMs / 1000)}s.`,
        retryable: true,
        retryAfterMs: rl.retryAfterMs,
        requestId,
      },
    });
  }

  const now = Date.now();
  const expiresAt = new Date(now + TOKEN_TTL_MS).toISOString();
  const newSessionExpiresAt = new Date(now + NEW_SESSION_WINDOW_MS).toISOString();
  const model =
    typeof req.body?.model === 'string' && req.body.model.startsWith('gemini-')
      ? req.body.model.trim()
      : DEFAULT_LIVE_MODEL;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const upstream = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        uses: 1,
        expireTime: expiresAt,
        newSessionExpireTime: newSessionExpiresAt,
      }),
      signal: controller.signal,
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok || !data?.name) {
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: {
          code: upstream.status === 429 ? 'RATE_LIMITED' : 'TOKEN_ISSUANCE_FAILED',
          category: 'provider',
          userMessage:
            upstream.status === 429
              ? 'Gemini quota reached. Falling back to Classic voice mode.'
              : 'Could not start a Gemini Live session token. Falling back to Classic mode.',
          retryable: upstream.status >= 500 || upstream.status === 429,
          providerStatus: upstream.status,
          requestId,
        },
      });
    }

    return res.status(200).json({
      token: data.name,
      model,
      expiresAt,
      requestId,
    });
  } catch (err) {
    return res.status(err?.name === 'AbortError' ? 504 : 502).json({
      error: {
        code: 'NETWORK_ERROR',
        category: 'network',
        userMessage: 'Failed to reach Gemini Live token service.',
        retryable: true,
        requestId,
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}
