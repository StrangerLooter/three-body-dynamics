export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.' } });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const hasGroq = Boolean((process.env.GROQ_API_KEY || process.env.VITE_GROQ_API_KEY || '').trim());
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || '').trim());
  return res.status(200).json({
    ok: true,
    status: 'operational',
    streamingSupported: true,
    liveVoiceConfigured: hasGemini,
    ttsConfigured: hasGemini,
    fastCommandConfigured: hasGroq || hasGemini,
  });
}
