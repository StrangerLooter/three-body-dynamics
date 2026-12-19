/**
 * Markdown, LaTeX, code, table, and emoji sanitizer for natural TTS playback.
 * Never reads raw markup, code blocks, or broken TeX tokens aloud.
 */

const GREEK_MAP = [
  [/\\alpha/g, 'alpha'],
  [/\\beta/g, 'beta'],
  [/\\gamma/g, 'gamma'],
  [/\\delta/g, 'delta'],
  [/\\Delta/g, 'delta'],
  [/\\epsilon|\\varepsilon/g, 'epsilon'],
  [/\\theta/g, 'theta'],
  [/\\lambda/g, 'lambda'],
  [/\\mu/g, 'mu'],
  [/\\pi/g, 'pi'],
  [/\\rho/g, 'rho'],
  [/\\sigma/g, 'sigma'],
  [/\\omega/g, 'omega'],
  [/\\Omega/g, 'Omega'],
  [/\\Phi/g, 'Phi'],
  [/\\sum/g, 'sum'],
  [/\\sqrt/g, 'square root'],
  [/\\infty/g, 'infinity'],
  [/\\approx/g, 'approximately'],
  [/\\neq/g, 'not equal to'],
  [/\\leq|\\le/g, 'less than or equal to'],
  [/\\geq|\\ge/g, 'greater than or equal to'],
  [/\\times/g, 'times'],
];

function sanitizeMathSegment(tex, isDisplay) {
  const trimmed = String(tex || '').trim();
  if (!trimmed) return '';
  // Complex multi-line / matrix / heavy LaTeX -> announce concisely instead of raw TeX
  if (isDisplay && (trimmed.length > 55 || /\\begin|\\frac\{[^}]{8,}|\\int|\\partial/.test(trimmed))) {
    return 'Equation follows.';
  }
  let out = trimmed;
  for (const [re, word] of GREEK_MAP) {
    out = out.replace(re, ` ${word} `);
  }
  out = out
    .replace(/\\mathbf\{([^}]*)\}/g, '$1')
    .replace(/\\vec\{([^}]*)\}/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '$1 over $2')
    .replace(/[{}^_\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return out || 'Equation follows.';
}

export function sanitizeTextForSpeech(raw, { readCode = false } = {}) {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  let text = raw;

  // Remove <think> blocks and HTML tags
  text = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  text = text.replace(/<[^>]+>/g, ' ');

  // Fenced code blocks
  text = text.replace(/```[\s\S]*?```/g, (block) => {
    if (!readCode) return ' Code snippet omitted. ';
    return block.replace(/```[a-z0-9_-]*\n?/i, '').replace(/```/g, '');
  });

  // Markdown tables -> concise spoken placeholder
  text = text.replace(/(?:^\|.*\|[ \t]*\r?\n){2,}(?:\|.*\|[ \t]*\r?\n?)*/gm, ' Data table displayed on screen. ');

  // Display math $$...$$ and \[...\]
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, m) => ` ${sanitizeMathSegment(m, true)} `);
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => ` ${sanitizeMathSegment(m, true)} `);

  // Inline math $...$ and \(...\)
  text = text.replace(/(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/g, (_, m) => ` ${sanitizeMathSegment(m, false)} `);
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => ` ${sanitizeMathSegment(m, false)} `);

  // Links: [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');

  // Inline code backticks
  text = text.replace(/`([^`]+)`/g, '$1');

  // Headings and bullets -> natural pauses
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '$1.');
  text = text.replace(/^\s*[-*•]\s+/gm, '');
  text = text.replace(/^\s*\d+\.\s+/gm, '');

  // Bold/italic markers & blockquotes
  text = text.replace(/[*_~>]/g, '');

  // Citation markers like [1], [2] and decorative emoji/icons
  text = text.replace(/\[\d+\]/g, '');
  text = text.replace(/[\p{Extended_Pictographic}\u2600-\u27BF\u2300-\u23FF●▶⏸⏭⟲✓◈⚠◌⚙◨☰]+/gu, ' ');

  // Normalize punctuation spacing
  text = text
    .replace(/\r?\n{2,}/g, '. ')
    .replace(/\r?\n/g, '. ')
    .replace(/\.\s*\./g, '.')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}

/**
 * Split sanitized speech text into ordered sentence/clause chunks
 * without breaking words mid-token.
 */
export function chunkTextForSpeech(text, { maxChunkChars = 220 } = {}) {
  const clean = String(text || '').trim();
  if (!clean) return [];

  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const chunks = [];
  let current = '';

  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s) continue;
    if (!current) {
      if (s.length <= maxChunkChars) {
        current = s;
      } else {
        // Split very long sentence on whitespace without breaking words
        const words = s.split(/\s+/);
        let buf = '';
        for (const w of words) {
          if (buf && buf.length + 1 + w.length > maxChunkChars) {
            chunks.push(buf);
            buf = w;
          } else {
            buf = buf ? `${buf} ${w}` : w;
          }
        }
        if (buf) current = buf;
      }
    } else if (current.length + 1 + s.length <= maxChunkChars) {
      current = `${current} ${s}`;
    } else {
      chunks.push(current);
      current = s;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
