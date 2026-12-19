import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const URL = process.env.QA_URL || 'http://localhost:4173';
const OUT_DIR = process.env.QA_OUT_DIR || 'qa-artifacts';
fs.mkdirSync(OUT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: 'small-phone', width: 320, height: 568 },
  { name: 'common-phone', width: 360, height: 800 },
  { name: 'iphone', width: 390, height: 844 },
  { name: 'large-phone', width: 430, height: 932 },
  { name: 'phone-landscape', width: 844, height: 390 },
  { name: 'tablet-portrait', width: 768, height: 1024 },
  { name: 'tablet-landscape', width: 1024, height: 768 },
  { name: 'compact-laptop', width: 1280, height: 720 },
  { name: 'standard-laptop', width: 1366, height: 768 },
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'full-hd', width: 1920, height: 1080 },
  { name: 'qhd', width: 2560, height: 1440 },
  { name: '4k-tv', width: 3840, height: 2160 },
  { name: 'ultrawide', width: 3440, height: 1440 },
];

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'],
});

const results = [];

for (const vp of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.width < 768 ? 2 : 1,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);

  // Enter simulator if welcome screen is visible
  const launchBtn = page.getByRole('button', { name: /enter|launch|start/i }).first();
  if (await launchBtn.isVisible().catch(() => false)) {
    await launchBtn.click();
    await page.waitForTimeout(600);
  }

  const metrics = await page.evaluate(() => {
    const docEl = document.documentElement;
    const root = document.getElementById('root');
    const canvas = document.querySelector('canvas');
    const rect = canvas ? canvas.getBoundingClientRect() : null;
    return {
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: docEl.scrollWidth,
      scrollHeight: docEl.scrollHeight,
      rootHeight: root ? root.getBoundingClientRect().height : 0,
      canvasWidth: rect ? Math.round(rect.width) : 0,
      canvasHeight: rect ? Math.round(rect.height) : 0,
      overflowX: docEl.scrollWidth > window.innerWidth,
      overflowY: docEl.scrollHeight > window.innerHeight,
    };
  });

  // Measure 40 frames of RAF timing on key viewports
  let frameStats = null;
  if (['iphone', 'tablet-portrait', 'desktop'].includes(vp.name)) {
    frameStats = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const deltas = [];
          let prev = performance.now();
          let count = 0;
          function tick(now) {
            deltas.push(now - prev);
            prev = now;
            count++;
            if (count >= 40) {
              const sorted = [...deltas].sort((a, b) => a - b);
              const p50 = sorted[Math.floor(sorted.length * 0.5)];
              const p95 = sorted[Math.floor(sorted.length * 0.95)];
              const p99 = sorted[sorted.length - 1];
              resolve({ p50: +p50.toFixed(2), p95: +p95.toFixed(2), p99: +p99.toFixed(2) });
            } else {
              requestAnimationFrame(tick);
            }
          }
          requestAnimationFrame(tick);
        })
    );
    await page.screenshot({ path: path.join(OUT_DIR, `${vp.name}.png`) });
  }

  results.push({ ...vp, ...metrics, frameStats, errorsCount: errors.length, errors: errors.slice(0, 3) });
  await context.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
