/**
 * Clean-room streaming reply sanitizer for voice captions & TTS.
 * Removes synthetic tool-call echoes (e.g. "[called play_sim {}]", "Tool use: ...")
 * and bracketed control cues across arbitrary chunk boundaries so they are never read aloud.
 */

const TOOL_ECHO_PREFIXES = ['[called ', 'Tool use:', 'Tool result:'];
const TOOL_ECHO_FULL_LINE = /^[ \t]*(?:\[called [\w.-]+(?: [^\n]*)?\]|Tool (?:use|result):[^\n]*)[ \t]*$/i;
const CONTROL_TAG_RE = /\[(?:happy|calm|thoughtful|pause|break|note|system|thinking|internal)\]\s*/gi;

export function createReplyFilter() {
  let lineBuffer = '';

  function findEchoStart(line, isOpenLine) {
    const bracketIdx = line.toLowerCase().indexOf('[called ');
    if (bracketIdx >= 0) return bracketIdx;

    const trimmed = line.replace(/^[ \t]+/, '');
    const lower = trimmed.toLowerCase();
    for (const prefix of TOOL_ECHO_PREFIXES) {
      if (prefix !== '[called ' && lower.startsWith(prefix.toLowerCase())) {
        return line.length - trimmed.length;
      }
    }

    if (isOpenLine) {
      for (const prefix of TOOL_ECHO_PREFIXES) {
        const pLow = prefix.toLowerCase();
        const maxLen = Math.min(prefix.length - 1, line.length);
        for (let len = maxLen; len > 0; len--) {
          const tail = line.slice(line.length - len).toLowerCase();
          const startsAtLineBegin = !line.slice(0, line.length - len).trim();
          if (pLow.startsWith(tail) && (prefix === '[called ' || startsAtLineBegin)) {
            return line.length - len;
          }
        }
      }
    }
    return -1;
  }

  function push(chunk) {
    if (!chunk) return '';
    lineBuffer += String(chunk);
    let emitted = '';

    for (;;) {
      const nl = lineBuffer.indexOf('\n');
      const line = nl < 0 ? lineBuffer : lineBuffer.slice(0, nl);
      let holdAt = findEchoStart(line, nl < 0);

      if (holdAt < 0 && nl < 0) {
        // Hold trailing whitespace in case an echo begins next chunk
        holdAt = line.replace(/[ \t]+$/, '').length;
      }

      if (holdAt < 0) {
        emitted += line + '\n';
        lineBuffer = lineBuffer.slice(nl + 1);
        continue;
      }

      const cutFrom = line.slice(0, holdAt).replace(/[ \t]+$/, '').length;
      emitted += line.slice(0, cutFrom);

      if (nl < 0) {
        lineBuffer = line.slice(cutFrom);
        break;
      }

      const remainder = line.slice(cutFrom);
      if (!TOOL_ECHO_FULL_LINE.test(remainder.slice(holdAt - cutFrom))) {
        emitted += remainder + '\n';
      } else if (cutFrom > 0) {
        emitted += '\n';
      }
      lineBuffer = lineBuffer.slice(nl + 1);
    }

    return emitted.replace(CONTROL_TAG_RE, '');
  }

  function flush() {
    const tail = lineBuffer;
    lineBuffer = '';
    if (!tail || TOOL_ECHO_FULL_LINE.test(tail)) return '';
    return tail.replace(CONTROL_TAG_RE, '');
  }

  return { push, flush };
}

/**
 * Clean-room filter dropping leaked bold "-ing" reasoning summaries sent as plain text
 * (e.g. "**Planning Response**\n\nI should call...\n\n\nSure, running it now.") before speech.
 */
const THOUGHT_HEADING_RE = /^\*\*[A-Z][a-z]+ing(?: [^*\n]{1,80})?\*\*\n\n(?:I |I'|I\u2019|My |The user)[\s\S]*?\n\n\n/;

export function stripThoughtSummary(text) {
  const s = String(text || '');
  return s.replace(THOUGHT_HEADING_RE, '').trimStart();
}

/**
 * Strip Markdown/LaTeX noise from a completed reply so speech engines speak natural prose.
 */
export function toSpokenPlainText(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\$\$[\s\S]*?\$\$/g, ' formula ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(CONTROL_TAG_RE, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~#>]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
