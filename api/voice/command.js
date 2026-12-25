/**
 * Vercel Serverless Function: POST /api/voice/command
 * Fast low-latency tool-proposal fallback for Classic voice mode when the local
 * deterministic parser defers an ambiguous natural-language command.
 * Uses Groq llama-3.1-8b-instant server-side only; NEVER executes simulator mutations.
 * Client strictly validates every proposed { tool, args } via policyEngine.js.
 */
import { checkRateLimit, getClientIp } from '../../server/assistant/rateLimiter.js';
import { getToolCatalogSummary } from '../../src/features/agent-control/tools/toolRegistry.js';

const FAST_GROQ_MODEL = 'llama-3.1-8b-instant';
const MAX_UTTERANCE_LEN = 300;

export default async function handler(req, res) {
  const requestId = `vc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.', requestId } });
  }

  const ct = String(req.headers?.['content-type'] || '').toLowerCase();
  if (!ct.includes('application/json')) {
    return res.status(415).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Content-Type must be application/json.', requestId } });
  }

  const apiKey = String(process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(501).json({
      error: {
        code: 'FAST_COMMAND_NOT_CONFIGURED',
        category: 'config',
        userMessage: 'Fast cloud command fallback is not configured. Using local parser only.',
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
        userMessage: 'Rate limit reached. Use direct simulator commands.',
        retryable: true,
        requestId,
      },
    });
  }

  const utterance = String(req.body?.text || '').trim().slice(0, MAX_UTTERANCE_LEN);
  if (!utterance) {
    return res.status(400).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Command text is required.', requestId } });
  }

  const catalog = getToolCatalogSummary()
    .map((t) => `${t.name}: ${t.description}`)
    .join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  req.on?.('close', () => controller.abort());

  try {
    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: FAST_GROQ_MODEL,
        temperature: 0,
        max_tokens: 180,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'Map the user utterance (English, Hindi, or Hinglish) to ONE allowlisted Three-Body Dynamics simulator tool, or reply {"tool":null,"reply":"short spoken answer"}. Never invent tool names.\nAllowlisted tools:\n' +
              catalog,
          },
          { role: 'user', content: utterance },
        ],
      }),
      signal: controller.signal,
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return res.status(upstream.status === 429 ? 429 : 502).json({
        error: {
          code: upstream.status === 429 ? 'RATE_LIMITED' : 'PROVIDER_ERROR',
          userMessage: 'Fast command model unavailable.',
          retryable: upstream.status >= 500 || upstream.status === 429,
          requestId,
        },
      });
    }

    const rawContent = data?.choices?.[0]?.message?.content || '{}';
    let proposal;
    try {
      proposal = JSON.parse(rawContent);
    } catch {
      proposal = { tool: null, args: {}, reply: 'Could not parse command proposal.' };
    }

    return res.status(200).json({
      tool: typeof proposal?.tool === 'string' ? proposal.tool : null,
      args: proposal?.args && typeof proposal.args === 'object' ? proposal.args : {},
      reply: typeof proposal?.reply === 'string' ? proposal.reply.slice(0, 220) : '',
      model: FAST_GROQ_MODEL,
      requestId,
    });
  } catch (err) {
    return res.status(err?.name === 'AbortError' ? 504 : 502).json({
      error: {
        code: 'NETWORK_ERROR',
        userMessage: 'Fast command request timed out.',
        retryable: true,
        requestId,
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}
