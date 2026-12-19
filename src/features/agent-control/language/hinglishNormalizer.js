/**
 * Language & Script Normalizer for English, Hindi (Devanagari), Romanised Hindi, and Hinglish.
 * Runs deterministically BEFORE intentPlanner so English technical identifiers (yoshida4, rk4,
 * figureEight, poincare, jacobi, ftle, cr3bp, jpl) stay intact while Hindi/Hinglish grammar maps
 * cleanly to canonical command phrasing. Zero external dependencies, zero network calls.
 */

const DEVANAGARI_RE = /[\u0900-\u097F]/;

// Longer/more specific Devanagari phrases first
const DEVANAGARI_PHRASE_MAP = Object.freeze([
  ['जार्विस', 'jarvis'],
  ['हे जार्विस', 'jarvis'],
  ['एनालिसिस ड्रॉअर', 'analysis drawer'],
  ['एनालिसिस पैनल', 'analysis'],
  ['एनालिसिस', 'analysis'],
  ['चैटबॉट', 'chatbot'],
  ['चैट बॉक्स', 'chatbot'],
  ['चैट', 'chat'],
  ['फिगर एट', 'figure eight'],
  ['फिगर 8', 'figure 8'],
  ['फिगर-8', 'figure-8'],
  ['लैग्रांज ट्रायंगल', 'lagrange triangle'],
  ['लैग्रांज पॉइंट्स', 'lagrange points'],
  ['लैग्रांज', 'lagrange'],
  ['सोलर सिस्टम', 'solar system'],
  ['सिमुलेशन', 'simulation'],
  ['पोटेंशियल ग्रिड', 'potential grid'],
  ['पोटेंशियल रिलीफ', 'potential relief'],
  ['स्पेसग्रिड', 'potential relief'],
  ['स्पेस ग्रिड', 'potential relief'],
  ['पॉइन्केयर सेक्शन', 'poincare section'],
  ['पॉइन्केयर', 'poincare'],
  ['एनर्जी ग्राफ', 'energy graph'],
  ['एनर्जी', 'energy'],
  ['ऊर्जा ग्राफ', 'energy graph'],
  ['ऊर्जा', 'energy'],
  ['मोमेंटम', 'momentum'],
  ['कैओस लैब', 'chaos lab'],
  ['केओस लैब', 'chaos lab'],
  ['वैलिडेशन लैब', 'validation lab'],
  ['वर्कस्पेस', 'workspace'],
  ['योशिदा', 'yoshida'],
  ['वेर्लेट', 'verlet'],
  ['आइलर', 'euler'],
  ['ट्रेल्स', 'trails'],
  ['वेक्टर्स', 'vectors'],
  ['लेबल्स', 'labels'],
  ['ग्रिड', 'grid'],
  ['ऑर्बिट', 'orbit'],
  ['प्रीसेट', 'preset'],
  ['टाइमस्टेप', 'timestep'],
  ['स्पीड', 'speed'],
  ['गति', 'speed'],
  ['कैमरा', 'camera'],
  ['ऊपर से देखो', 'top view'],
  ['टॉप व्यू', 'top view'],
  ['फ्रंट व्यू', 'front view'],
  ['साइड व्यू', 'side view'],
  ['फ्री ऑर्बिट', 'free orbit'],
  ['ऑटो ऑर्बिट', 'auto orbit'],
  ['पहला बॉडी', 'body 1'],
  ['दूसरा बॉडी', 'body 2'],
  ['दूसरे बॉडी', 'body 2'],
  ['तीसरा बॉडी', 'body 3'],
  ['तीसरे बॉडी', 'body 3'],
  ['बॉडी', 'body'],
  ['एक', 'one'],
  ['दो', 'two'],
  ['तीन', 'three'],
  ['आधा', 'half'],
  ['दुगना', 'double'],
  ['डबल', 'double'],
  ['बंद कर दो', 'close'],
  ['बंद करो', 'close'],
  ['खोल दो', 'open'],
  ['खोलो', 'open'],
  ['दिखाओ', 'show'],
  ['दिखा दो', 'show'],
  ['छुपाओ', 'hide'],
  ['हटाओ', 'hide'],
  ['चलाओ', 'run'],
  ['शुरू करो', 'start'],
  ['रोक दो', 'pause'],
  ['रोको', 'pause'],
  ['रीसेट करो', 'reset'],
  ['रीसेट', 'reset'],
  ['लोड करो', 'load'],
  ['लगाओ', 'load'],
  ['सेलेक्ट करो', 'select'],
  ['फॉलो करो', 'follow'],
  ['तेज करो', 'speed up'],
  ['धीरे करो', 'slow down'],
  ['बढ़ाओ', 'increase'],
  ['कम करो', 'decrease'],
  ['चालू करो', 'enable'],
  ['ऑन करो', 'enable'],
  ['ऑफ करो', 'disable'],
  ['और', 'and'],
  ['पहले', ''],
  ['फिर', 'then'],
  ['उसके बाद', 'then'],
  ['को', ''],
  ['का', ''],
  ['की', ''],
  ['के', ''],
  ['वाला', ''],
  ['वाली', ''],
  ['पे', 'to'],
  ['पर', 'to'],
  ['में', ''],
  ['कर दो', ''],
  ['करना', ''],
  ['करो', ''],
]);

// Hinglish / Romanised Hindi phrase hints
const HINGLISH_HINT_RE =
  /\b(?:kholo|khol\s+do|band\s+karo|band\s+kar\s+do|chalao|rok\s+do|roko|dikhao|dikha\s+do|chhupao|lagao|tez\s+karo|dheere\s+karo|badhao|kam\s+karo|dugna|aadha|pehla|pehle|doosra|doosre|dusra|dusre|teesra|teesre|tisra|tisre|phir|wala|wali|kar\s+do|karo|karna|upar\s+se\s+dekho|ka|ki|ke|ko|se|pe)\b/i;

/**
 * Detect script/language loosely for UI status display (never persisted).
 * Returns: 'hi-deva' | 'hinglish' | 'en'
 */
export function detectCommandLanguage(raw) {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (!s) return 'en';
  if (DEVANAGARI_RE.test(s)) return 'hi-deva';
  if (HINGLISH_HINT_RE.test(s)) return 'hinglish';
  return 'en';
}

/**
 * Convert Devanagari/Hindi/Hinglish phrasing into canonical English command form
 * while preserving technical terms and numbers.
 * Does NOT guess ambiguous targets (e.g., "mass ko do kar do" still keeps body unspecified).
 */
export function normalizeMultilingualCommand(raw) {
  const original = typeof raw === 'string' ? raw.trim() : '';
  if (!original) {
    return { raw: '', normalized: '', language: 'en', changed: false };
  }

  const language = detectCommandLanguage(original);
  let text = original;

  // 1. Transliterate Devanagari phrases if present
  if (language === 'hi-deva') {
    for (const [hi, en] of DEVANAGARI_PHRASE_MAP) {
      if (text.includes(hi)) {
        text = text.split(hi).join(` ${en} `);
      }
    }
    text = text.replace(/\s+/g, ' ').trim();
  }

  // 2. Apply Romanised Hindi / Hinglish normalization when Devanagari or Hinglish tokens exist
  if (language === 'hi-deva' || language === 'hinglish') {
    let s = ` ${text} `;

    // Sequencing connectors
    s = s.replace(/\bpehle\b/gi, ' ');
    s = s.replace(/\b(?:uske\s+baad|phir)\b/gi, ' and then ');
    s = s.replace(/\baur\b/gi, ' and ');
    s = s.replace(/\bkarke\b/gi, ' and then ');

    // Body ordinals
    s = s.replace(/\b(?:pehla|pehle)\s+(?:body|grah|planet)\b/gi, 'body 1');
    s = s.replace(/\b(?:doosra|doosre|dusra|dusre)\s+(?:body|grah|planet)\b/gi, 'body 2');
    s = s.replace(/\b(?:teesra|teesre|tisra|tisre)\s+(?:body|grah|planet)\b/gi, 'body 3');

    // View & speed idioms
    s = s.replace(/\bupar\s+se\s+dekho\b/gi, 'top view');
    s = s.replace(/\b(?:tez|fast)\s+kar(?:\s+do|o|na)?\b/gi, 'speed up');
    s = s.replace(/\bspeed\s+badha(?:o|do)\b/gi, 'speed up');
    s = s.replace(/\b(?:dheere|slow)\s+kar(?:\s+do|o|na)?\b/gi, 'slow down');
    s = s.replace(/\bspeed\s+kam\s+kar(?:\s+do|o|na)?\b/gi, 'slow down');
    s = s.replace(/\bspeed\s+(?:dugna|double)\s+kar(?:\s+do|o|na)?\b/gi, 'double the speed');
    s = s.replace(/\bspeed\s+(?:aadha|half)\s+kar(?:\s+do|o|na)?\b/gi, 'half the speed');
    s = s.replace(/\btimestep\s+(?:aadha|half)\s+kar(?:\s+do|o|na)?\b/gi, 'halve timestep');

    // Hindi verbs at clause end (object-first Hindi word order -> verb-first canonical English)
    const moveVerbToFront = (clause) => {
      const c = clause.trim().replace(/\s+/g, ' ');
      if (!c) return c;
      const rules = [
        [/^(.*?)\s+(?:open|open\s+kar(?:\s+do|o|na)?|khol(?:\s+do|o|na)?)$/i, 'open $1'],
        [/^(.*?)\s+(?:close|close\s+kar(?:\s+do|o|na)?|band\s+kar(?:\s+do|o|na)?)$/i, 'close $1'],
        [/^(.*?)\s+(?:show|show\s+kar(?:\s+do|o|na)?|dikha(?:\s+do|o|na)?)$/i, 'show $1'],
        [/^(.*?)\s+(?:hide|hide\s+kar(?:\s+do|o|na)?|chhupa(?:\s+do|o|na)?)$/i, 'hide $1'],
        [/^(.*?)\s+(?:load|load\s+kar(?:\s+do|o|na)?|laga(?:\s+do|o|na)?)$/i, 'load $1'],
        [/^(.*?)\s+(?:run|start|run\s+kar(?:\s+do|o|na)?|start\s+kar(?:\s+do|o|na)?|chala(?:\s+do|o|na)?)$/i, 'run $1'],
        [/^(.*?)\s+(?:pause|pause\s+kar(?:\s+do|o|na)?|rok(?:\s+do|o|na)?)$/i, 'pause $1'],
        [/^(.*?)\s+(?:select|select\s+kar(?:\s+do|o|na)?|chuno)$/i, 'select $1'],
        [/^(.*?)\s+(?:follow|follow\s+kar(?:\s+do|o|na)?)$/i, 'follow $1'],
        [/^(.*?)\s+(?:enable|on\s+kar(?:\s+do|o|na)?|enable\s+kar(?:\s+do|o|na)?|chalu\s+kar(?:\s+do|o|na)?)$/i, 'enable $1'],
        [/^(.*?)\s+(?:disable|off\s+kar(?:\s+do|o|na)?|disable\s+kar(?:\s+do|o|na)?)$/i, 'disable $1'],
        [/^(.*?)\s+(?:reset|reset\s+kar(?:\s+do|o|na)?)$/i, 'reset $1'],
      ];
      for (const [re, repl] of rules) {
        if (re.test(c)) {
          return c.replace(re, repl).trim();
        }
      }
      return c;
    };

    // Strip filler postpositions before reordering verbs per clause
    s = s
      .replace(/\b(?:wala|wali|wale)\b/gi, ' ')
      .replace(/\b(?:ko|ka|ki|ke)\b/gi, ' ')
      .replace(/\b(?:pe|par)\s+le\s+jao\b/gi, ' ')
      .replace(/\b(?:kar\s+do|karo|karna)\s*$/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const parts = s.split(/\s*(?:\band\s+then\b|\bthen\b|\band\b|;|,)\s*/i).filter(Boolean);
    const reordered = parts.map(moveVerbToFront);
    text = reordered.join(' and ').replace(/\s+/g, ' ').trim();
  }

  // Final cleanup for lone Devanagari/Hinglish verbs
  text = text
    .replace(/\b(?:kholo|khol do)\b/gi, 'open')
    .replace(/\b(?:band karo|band kar do)\b/gi, 'close')
    .replace(/\b(?:chalao|chala do)\b/gi, 'run')
    .replace(/\b(?:rok do|roko)\b/gi, 'pause')
    .replace(/\b(?:dikhao|dikha do)\b/gi, 'show')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    raw: original,
    normalized: text,
    language,
    changed: text.toLowerCase() !== original.toLowerCase(),
  };
}
