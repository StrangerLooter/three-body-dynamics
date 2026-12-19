/**
 * Central normalized error taxonomy for Physics Copilot.
 * Never exposes raw stack traces, internal URLs, or API secrets.
 */

export const ERROR_CODES = {
  MODEL_UNAVAILABLE: 'MODEL_UNAVAILABLE',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVER_NOT_CONFIGURED: 'SERVER_NOT_CONFIGURED',
  INVALID_API_KEY: 'INVALID_API_KEY',
  INVALID_REQUEST: 'INVALID_REQUEST',
  PROVIDER_ERROR: 'PROVIDER_ERROR',
  NETWORK_ERROR: 'NETWORK_ERROR',
  STREAM_INTERRUPTED: 'STREAM_INTERRUPTED',
  CANCELLED: 'CANCELLED',
  STORAGE_ERROR: 'STORAGE_ERROR',
};

export function createNormalizedError({
  code = ERROR_CODES.PROVIDER_ERROR,
  category = 'provider',
  message = 'AI request failed.',
  userMessage = 'The request could not be completed. Your prompt is saved.',
  retryable = false,
  retryAfterMs = null,
  requestId = null,
  providerStatus = null,
  suggestedAction = null,
} = {}) {
  const err = new Error(userMessage);
  err.name = 'AssistantError';
  err.normalized = {
    code,
    category,
    message,
    userMessage,
    retryable,
    retryAfterMs,
    requestId,
    providerStatus,
    suggestedAction,
  };
  return err;
}

export function mapHttpStatusToError(status, payload = {}, { model = null, retryAfterMs = null, requestId = null } = {}) {
  if (payload?.error?.code && payload?.error?.userMessage) {
    return createNormalizedError({ ...payload.error, requestId: payload.error.requestId || requestId });
  }

  const rawMsg = typeof payload?.error === 'string' ? payload.error : payload?.error?.message || '';

  if (status === 401 || status === 403) {
    return createNormalizedError({
      code: ERROR_CODES.INVALID_API_KEY,
      category: 'auth',
      message: 'Authentication rejected by provider.',
      userMessage: 'API key was rejected or lacks permission. Check your key in Settings.',
      retryable: false,
      providerStatus: status,
      requestId,
      suggestedAction: 'open_settings',
    });
  }
  if (status === 404) {
    return createNormalizedError({
      code: ERROR_CODES.MODEL_UNAVAILABLE,
      category: 'provider',
      message: `Model "${model || 'selected'}" is unavailable (404).`,
      userMessage: `The selected model${model ? ` (${model})` : ''} is currently unavailable. Choose another model in Settings.`,
      retryable: false,
      providerStatus: 404,
      requestId,
      suggestedAction: 'select_model',
    });
  }
  if (status === 429) {
    const sec = retryAfterMs ? Math.ceil(retryAfterMs / 1000) : null;
    return createNormalizedError({
      code: ERROR_CODES.RATE_LIMITED,
      category: 'provider',
      message: 'Rate limit exceeded.',
      userMessage: sec ? `Rate limit reached. Try again in ${sec}s.` : 'Rate limit reached. Please wait a moment before retrying.',
      retryable: true,
      retryAfterMs: retryAfterMs || 4000,
      providerStatus: 429,
      requestId,
    });
  }
  if (status === 501) {
    return createNormalizedError({
      code: ERROR_CODES.SERVER_NOT_CONFIGURED,
      category: 'auth',
      message: 'Server-side GROQ_API_KEY is not configured.',
      userMessage: 'Hosted AI is not configured on this server. Add a session BYOK key in Settings or configure GROQ_API_KEY.',
      retryable: false,
      providerStatus: 501,
      requestId,
      suggestedAction: 'open_settings',
    });
  }
  if (status === 400 || status === 413 || status === 422) {
    return createNormalizedError({
      code: ERROR_CODES.INVALID_REQUEST,
      category: 'client',
      message: rawMsg.slice(0, 160) || 'Invalid request parameters.',
      userMessage: rawMsg.slice(0, 160) || 'The request was rejected due to invalid parameters or message length.',
      retryable: false,
      providerStatus: status,
      requestId,
    });
  }
  return createNormalizedError({
    code: ERROR_CODES.PROVIDER_ERROR,
    category: 'provider',
    message: `Upstream provider error (${status}).`,
    userMessage: 'The AI service is temporarily unavailable. Your prompt is saved; retry when ready.',
    retryable: status >= 500,
    providerStatus: status,
    requestId,
  });
}

export function normalizeUnknownError(err) {
  if (err?.normalized) return err.normalized;
  if (err?.name === 'AbortError') {
    return {
      code: ERROR_CODES.CANCELLED,
      category: 'client',
      message: 'Request cancelled by user.',
      userMessage: 'Generation stopped.',
      retryable: true,
    };
  }
  const msg = String(err?.message || 'Unknown error');
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      code: ERROR_CODES.NETWORK_ERROR,
      category: 'network',
      message: 'Browser is offline.',
      userMessage: 'You appear to be offline. Your prompt is saved locally.',
      retryable: true,
    };
  }
  return {
    code: ERROR_CODES.NETWORK_ERROR,
    category: 'network',
    message: msg.slice(0, 160),
    userMessage: 'Connection interrupted. Your prompt is saved; you can retry safely.',
    retryable: true,
  };
}
