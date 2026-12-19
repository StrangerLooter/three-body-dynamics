# AI Backend API Contract (v1)

## Endpoints
1. `GET /api/models` — Returns allowlisted `ModelDescriptor[]` with capabilities, parameter constraints, and status.
2. `GET /api/health` — Returns `{ ok: true, provider: 'groq', serverConfigured: boolean, streamingSupported: true }` (no secrets).
3. `POST /api/chat` — Non-streaming validated completion returning normalized JSON.
4. `POST /api/chat/stream` — Server-Sent Events (`text/event-stream`) forwarding normalized stream events.

## Request Schema (`POST /api/chat` & `POST /api/chat/stream`)
```json
{
  "conversationId": "string (optional)",
  "turnId": "string (optional)",
  "model": "llama-3.3-70b-versatile",
  "mode": "normal",
  "responseStyle": "balanced",
  "messages": [
    { "role": "user", "content": "Explain the Figure-8 orbit." }
  ],
  "context": {
    "includeSimulation": true,
    "snapshotText": "[LIVE TELEMETRY ...]"
  },
  "generation": {
    "temperature": 0.2,
    "topP": null,
    "maxOutputTokens": 600
  }
}
```
- **Validation Limits:** Max body `64 KB`; max `24` messages; max `8,000` chars per message; allowed roles `user | assistant` only; model must exist in `MODEL_REGISTRY` with `status === 'available'`; mode must exist in `ASSISTANT_MODES`.

## Normalized Stream Events (`text/event-stream`)
- `message_start`: `{ type: "message_start", requestId, model, turnId }`
- `content_delta`: `{ type: "content_delta", delta }`
- `usage`: `{ type: "usage", inputTokens, outputTokens }`
- `message_complete`: `{ type: "message_complete", finishReason }`
- `message_error`: `{ type: "message_error", error: NormalizedAIError }`
- `message_cancelled`: `{ type: "message_cancelled" }`

## Normalized Error Shape
```json
{
  "code": "MODEL_UNAVAILABLE | RATE_LIMITED | SERVER_NOT_CONFIGURED | INVALID_REQUEST | PROVIDER_ERROR | NETWORK_ERROR | STREAM_INTERRUPTED | CANCELLED",
  "category": "client | auth | provider | network | application",
  "userMessage": "Human-readable actionable explanation",
  "retryable": false,
  "retryAfterMs": null,
  "requestId": "req_..."
}
```
