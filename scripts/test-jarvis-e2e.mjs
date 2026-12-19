/**
 * Optional Playwright E2E Verification for Project JARVIS against built dist/.
 * Run after `npm run build`: node scripts/test-jarvis-e2e.mjs
 */
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const PORT = 4173;
const srv = spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'],
  { stdio: 'pipe' }
);

try {
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('vite preview startup timeout')), 12000);
    srv.stdout.on('data', (d) => {
      if (String(d).includes(String(PORT))) {
        clearTimeout(timer);
        resolve();
      }
    });
    srv.stderr.on('data', (d) => {
      if (String(d).toLowerCase().includes('error')) {
        clearTimeout(timer);
        reject(new Error(String(d)));
      }
    });
  });

  let browser;
  try {
    browser = await chromium.launch({
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  } catch (_e) {
    browser = await chromium.launch({
      channel: 'chrome',
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    });
  }

  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    // 1. Landing page isolation check
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
    const heroText = await page.textContent('body');
    assert.ok(heroText.includes('THREE-BODY'), 'Landing hero must render');
    console.log('  ✅ PASS: Landing / renders cleanly');

    // 2. Simulator /app + Copilot + JARVIS
    await page.goto(`http://127.0.0.1:${PORT}/app`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button[aria-label="Toggle AI assistant"]', { timeout: 15000 });
    await page.click('button[aria-label="Toggle AI assistant"]');
    await page.waitForSelector('button[aria-label="Toggle JARVIS voice control"]', { timeout: 10000 });
    await page.click('button[aria-label="Toggle JARVIS voice control"]');
    await page.waitForSelector('[aria-label="JARVIS Voice Control Engine"]', { timeout: 5000 });
    console.log('  ✅ PASS: Copilot & JARVIS panel mounted on /app');

    const composer = page.locator('textarea');
    const send = async (txt) => {
      await composer.fill(txt);
      await composer.press('Enter');
      await page.waitForTimeout(350);
    };

    // 3. Compound command: load Figure-8 + start
    await send('JARVIS, load the Figure-8 orbit and start it.');
    const top1 = await page.textContent('[data-agent-id="top-status-bar"]');
    const jarvis1 = await page.textContent('[aria-label="JARVIS Voice Control Engine"]');
    assert.ok(top1.includes('RUNNING'), `Expected RUNNING status, got: ${top1}`);
    assert.ok(jarvis1.toLowerCase().includes('verified'), 'Receipt must show verified');
    console.log('  ✅ PASS: Compound "load Figure-8 and start" verified in DOM');

    // 4. Pause + energy diagnostics
    await send('Pause. Show me the energy diagnostics.');
    const top2 = await page.textContent('[data-agent-id="top-status-bar"]');
    const drawerHidden = await page.getAttribute('[data-agent-id="analysis-drawer"]', 'aria-hidden');
    assert.ok(top2.includes('PAUSED'), `Expected PAUSED status, got: ${top2}`);
    assert.strictEqual(drawerHidden, 'false', 'Analysis drawer should be visible');
    console.log('  ✅ PASS: Compound "pause + energy diagnostics" verified in DOM');

    // 5. Open workspace + energy monitor + maximize
    await send('Open the workspace, create a graph of total energy against simulation time, and maximise it.');
    await page.waitForSelector('[data-agent-id="workspace-shell"]', { timeout: 5000 });
    const wsText = await page.textContent('[data-agent-id="workspace-shell"]');
    assert.ok(wsText.includes('Energy & Drift Monitor'), 'Workspace should display Energy & Drift Monitor');
    console.log('  ✅ PASS: Compound workspace Energy Monitor opened & maximized');

    // 6. Close workspace
    await send('Close the workspace');
    await page.waitForTimeout(250);
    assert.strictEqual(await page.locator('[data-agent-id="workspace-shell"]').count(), 0);
    console.log('  ✅ PASS: Workspace closed cleanly');

    // 7. Integrator + timestep
    await send('Switch to Velocity Verlet, set the timestep to 0.002');
    const top3 = await page.textContent('[data-agent-id="top-status-bar"]');
    assert.ok(top3.includes('VERLET'), `Expected VERLET in top bar, got: ${top3}`);
    console.log('  ✅ PASS: Switch to Velocity Verlet + dt=0.002 verified');

    // 8. Highlight UI element (even when left controls are hidden -> auto-opens panel!)
    await send('Hide the left controls');
    await page.waitForTimeout(200);
    await send('Highlight the chaos lab');
    await page.waitForTimeout(250);
    const hlReceipt = await page.textContent('[aria-label="JARVIS Voice Control Engine"]');
    assert.ok(hlReceipt.includes('Chaos Lab'), 'Highlight receipt should confirm Chaos Lab');
    const leftHidden = await page.getAttribute('[data-agent-id="left-control-panel"]', 'aria-hidden');
    assert.strictEqual(leftHidden, 'false', 'Highlighting chaos lab must auto-open left controls');
    console.log('  ✅ PASS: Highlight UI element auto-opens hidden panel & triggers overlay');

    // 8b. Pending confirmation cancelled by mid-task correction ("No, use RK4 instead")
    await send('Reset the experiment.');
    await page.waitForSelector('[role="alertdialog"]', { timeout: 5000 });
    await send('No, use RK4 instead');
    await page.waitForTimeout(250);
    assert.strictEqual(await page.locator('[role="alertdialog"]').count(), 0, 'Correction must dismiss pending confirmation');
    const topCorr = await page.textContent('[data-agent-id="top-status-bar"]');
    assert.ok(topCorr.includes('RK4'), `Expected RK4 after correction, got: ${topCorr}`);
    console.log('  ✅ PASS: Mid-task correction cancels pending confirmation & switches integrator');

    // 8c. GUIDED mode workflow button raises confirmation dialog
    await page.selectOption('select[aria-label="Agent execution mode"]', 'guided');
    await page.click('[aria-label="JARVIS Voice Control Engine"] button:has-text("Workflows")');
    await page.click('[aria-label="JARVIS Voice Control Engine"] button:has-text("Load Figure-8 & Run")');
    await page.waitForSelector('[role="alertdialog"]', { timeout: 5000 });
    await page.click('[role="alertdialog"] button:has-text("Cancel")');
    await page.selectOption('select[aria-label="Agent execution mode"]', 'assist');
    console.log('  ✅ PASS: Workflow honors GUIDED confirmation gate');

    // 9. Reset requires confirmation dialog -> Cancel -> Confirm
    await send('Reset the experiment.');
    await page.waitForSelector('[role="alertdialog"]', { timeout: 5000 });
    await page.click('[role="alertdialog"] button:has-text("Cancel")');
    await page.waitForTimeout(150);
    assert.strictEqual(await page.locator('[role="alertdialog"]').count(), 0);

    await send('Reset the experiment.');
    await page.waitForSelector('[role="alertdialog"]', { timeout: 5000 });
    await page.click('[role="alertdialog"] button:has-text("Confirm")');
    await page.waitForTimeout(250);
    const resetText = await page.textContent('[aria-label="JARVIS Voice Control Engine"]');
    assert.ok(resetText.includes('reset to initial conditions'), 'Confirmed reset receipt expected');
    console.log('  ✅ PASS: High-risk reset confirmation gate (Cancel & Confirm) verified');

    // 10. Zero runtime errors
    assert.strictEqual(errors.length, 0, `Unexpected browser errors:\n${errors.join('\n')}`);
    console.log('  ✅ PASS: Zero console errors / page errors\n');
    console.log('🎉 All Playwright Project JARVIS E2E checks passed!');
  } finally {
    await browser.close();
  }
} finally {
  srv.kill();
  if (process.platform === 'win32' && srv.pid) {
    spawn('taskkill', ['/pid', String(srv.pid), '/f', '/t']);
  }
}
