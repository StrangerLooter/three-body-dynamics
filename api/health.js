export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.' } });
  }
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).json({
    ok: true,
    status: 'operational',
    streamingSupported: true,
  });
}
