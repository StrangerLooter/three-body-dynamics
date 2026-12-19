import { MODEL_REGISTRY } from '../../src/features/assistant/config/modelRegistry.js';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: { code: 'INVALID_REQUEST', userMessage: 'Method not allowed.' } });
  }
  return res.status(200).json({ provider: 'groq', models: MODEL_REGISTRY });
}
