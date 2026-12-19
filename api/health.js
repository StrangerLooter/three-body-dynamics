export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.' } });
  }
  return res.status(200).json({
    ok: true,
    provider: 'groq',
    serverConfigured: Boolean((process.env.GROQ_API_KEY || '').trim()),
    streamingSupported: true,
  });
}
