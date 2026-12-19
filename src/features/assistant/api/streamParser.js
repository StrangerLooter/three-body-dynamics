/**
 * Provider-neutral SSE stream parser for fetch() ReadableStream bodies.
 * Handles split chunks, partial UTF-8 sequences, multiple events per chunk,
 * keepalive lines, and stream interruptions cleanly.
 */

export async function* parseSSEStream(readableStream) {
  const reader = readableStream.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith(':')) continue;
        if (!line.startsWith('data:')) continue;

        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === '[DONE]') {
          yield { type: 'stream_done' };
          return;
        }
        try {
          const parsed = JSON.parse(payload);
          yield parsed;
        } catch (_err) {
          // Ignore malformed partial JSON frame rather than crashing the stream
        }
      }
    }

    buffer += decoder.decode();
    const trailing = buffer.trim();
    if (trailing.startsWith('data:')) {
      const payload = trailing.slice(5).trim();
      if (payload && payload !== '[DONE]') {
        try {
          yield JSON.parse(payload);
        } catch (_err) { /* ignore trailing fragment */ }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
