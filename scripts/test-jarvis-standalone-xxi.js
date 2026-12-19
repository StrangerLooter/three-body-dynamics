/**
 * Master Prompt XXI Regression Suite:
 * 1. Strict separation invariant: ChatPanel does NOT own useAgentControl or route JARVIS -> appendLocalTurn.
 * 2. App.jsx mounts StandaloneJarvisDock as a persistent sibling of ChatPanel.
 * 3. Hindi (Devanagari), Romanised Hindi, and Hinglish command normalization & planning.
 * 4. Hindi/Hinglish spoken number resolution.
 * 5. Provider-neutral STT registry exposes honest privacy labels (never mislabels browser STT as local).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  detectCommandLanguage,
  normalizeMultilingualCommand,
} from '../src/features/agent-control/language/hinglishNormalizer.js';
import { planUtterance } from '../src/features/agent-control/planner/intentPlanner.js';
import { parseSpokenNumber } from '../src/features/agent-control/planner/entityResolver.js';
import { listSttProviders, getSttProvider } from '../src/services/speech/stt/providerRegistry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  PASS: ${name}`);
}

console.log('Running Project JARVIS Standalone & Multilingual Tests (Master Prompt XXI)...');

test('1. ChatPanel.jsx no longer owns useAgentControl or routes JARVIS into appendLocalTurn', () => {
  const chatSrc = fs.readFileSync(path.join(ROOT, 'src/components/chat/ChatPanel.jsx'), 'utf8');
  assert.ok(!chatSrc.includes('useAgentControl'), 'ChatPanel must not instantiate useAgentControl');
  assert.ok(!chatSrc.includes('onTranscriptTurn'), 'ChatPanel must not wire onTranscriptTurn');
  assert.ok(!chatSrc.includes('VoiceControlPanel'), 'ChatPanel must not embed VoiceControlPanel');
});

test('2. App.jsx mounts StandaloneJarvisDock as a persistent sibling outside chatOpen conditional', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
  assert.ok(appSrc.includes('StandaloneJarvisDock'), 'App.jsx must mount StandaloneJarvisDock');
  const dockIdx = appSrc.indexOf('<StandaloneJarvisDock');
  const chatIdx = appSrc.indexOf('{chatOpen && (');
  assert.ok(dockIdx > 0 && chatIdx > 0 && dockIdx < chatIdx, 'StandaloneJarvisDock must sit outside {chatOpen && ...}');
});

test('3. StandaloneJarvisDock disables both onTranscriptTurn and onFallbackToLlm', () => {
  const dockSrc = fs.readFileSync(
    path.join(ROOT, 'src/features/agent-control/components/StandaloneJarvisDock.jsx'),
    'utf8'
  );
  assert.match(dockSrc, /onFallbackToLlm:\s*null/);
  assert.match(dockSrc, /onTranscriptTurn:\s*null/);
  assert.ok(!dockSrc.includes('indexedDB'), 'JARVIS dock must not use IndexedDB');
});

test('4. Language detection identifies Devanagari, Hinglish, and English', () => {
  assert.equal(detectCommandLanguage('एनालिसिस खोलो'), 'hi-deva');
  assert.equal(detectCommandLanguage('analysis kholo'), 'hinglish');
  assert.equal(detectCommandLanguage('open analysis'), 'en');
});

test('5. Hinglish & Devanagari commands plan directly to canonical allowlisted tools', () => {
  const p1 = planUtterance('Jarvis, analysis kholo');
  assert.equal(p1.steps[0]?.tool, 'open_analysis_drawer', `Expected open_analysis_drawer, got ${JSON.stringify(p1)}`);

  const p2 = planUtterance('एनालिसिस खोलो');
  assert.equal(p2.steps[0]?.tool, 'open_analysis_drawer', `Expected open_analysis_drawer, got ${JSON.stringify(p2)}`);

  const p3 = planUtterance('Figure Eight wala orbit load karo');
  assert.equal(p3.steps[0]?.tool, 'load_simulation_preset');
  assert.equal(p3.steps[0]?.arguments?.presetKey, 'figureEight');

  const p4 = planUtterance('doosre body ko select karo');
  assert.equal(p4.steps[0]?.tool, 'select_body');
  assert.equal(p4.steps[0]?.arguments?.bodyIndex, 1);

  const p5 = planUtterance('speed dugna kar do', { snapshot: { simulation: { speed: 1 } } });
  assert.equal(p5.steps[0]?.tool, 'set_simulation_speed', `Expected set_simulation_speed, got ${JSON.stringify(p5)}`);
  assert.equal(p5.steps[0]?.arguments?.speed, 2);
});

test('6. Spoken Hindi/Hinglish numbers parse accurately without breaking English', () => {
  assert.equal(parseSpokenNumber('ek'), 1);
  assert.equal(parseSpokenNumber('do'), 2);
  assert.equal(parseSpokenNumber('teen'), 3);
  assert.equal(parseSpokenNumber('aadha'), 0.5);
  assert.equal(parseSpokenNumber('dugna'), 2);
  assert.equal(parseSpokenNumber('one times ten to the minus six'), 1e-6);
});

test('7. Technical identifiers remain preserved after multilingual normalization', () => {
  const r = normalizeMultilingualCommand('yoshida fourth order select karo');
  assert.ok(r.normalized.toLowerCase().includes('yoshida'), `Lost yoshida in: ${r.normalized}`);
  const r2 = normalizeMultilingualCommand('poincare section kholo');
  assert.ok(r2.normalized.toLowerCase().includes('poincare'), `Lost poincare in: ${r2.normalized}`);
});

test('8. Provider-neutral STT registry honestly labels browser STT as browser-uncertain', () => {
  const list = listSttProviders();
  assert.ok(list.length >= 2, 'Expected browser-stt and browser-whisper-local descriptors');
  const browserStt = getSttProvider('browser-stt');
  assert.equal(browserStt.privacy, 'browser-uncertain');
  const localWhisper = getSttProvider('browser-whisper-local');
  assert.equal(localWhisper.privacy, 'local');
  assert.equal(localWhisper.isSupported(), false, 'Unbundled local Whisper must not claim active support');
});

console.log(`\nALL ${passed}/${passed} Master Prompt XXI tests PASSED.`);
