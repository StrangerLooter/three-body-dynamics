export const DEFAULT_MODEL_ID = 'openai/gpt-oss-120b';

export const AVAILABLE_MODELS = [
  { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B (Default)', description: 'Balanced reasoning & physics capability' },
  { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B Instant', description: 'Ultra-low latency real-time reasoning' },
  { id: 'llama3-70b-8192', label: 'Llama 3 70B', description: 'High capability open model' },
  { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', description: 'Flagship open weights model' },
  { id: 'mixtral-8x7b-32768', label: 'Mixtral 8x7B', description: 'High context window' },
];
