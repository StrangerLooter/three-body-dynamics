/**
 * Vercel Serverless Function: /api/chat
 * Proxies chat completions to Groq using server-side process.env.GROQ_API_KEY
 * so deployments do not require exposing an API key in client-side bundles.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = (process.env.GROQ_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(501).json({ error: 'Server-side GROQ_API_KEY is not configured.' });
  }

  try {
    const { model, messages, temperature = 0.15, top_p = 0.85, max_tokens = 400 } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'Missing messages array.' });
    }

    const upstream = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'llama-3.3-70b-versatile',
        messages,
        temperature,
        top_p,
        max_tokens,
      }),
    });

    const data = await upstream.json();
    return res.status(upstream.status).json(data);
  } catch (err) {
    return res.status(502).json({ error: err?.message || 'Upstream Groq proxy error' });
  }
}
