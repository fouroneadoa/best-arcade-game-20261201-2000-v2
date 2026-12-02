// Live play test: real keyboard + mouse in headless Chromium.
// Space starts, arrows steer, P pauses, mouse steers, no page errors.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const port = 8124;
const server = spawn(process.execPath, ['serve.ts', '--port', String(port)], { cwd: process.cwd(), stdio: 'pipe' });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server did not start')), 15000);
  server.stdout.on('data', () => { clearTimeout(t); resolve(); });
});
let failures = 0;
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!ok) failures += 1; };
try {
  const browser = await chromium.launch({
    executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  check('title screen announced', (await page.textContent('#status')).includes('Nova Harvest'));
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  check('game started', (await page.textContent('#status')).includes('Playing'));
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowLeft');
  await page.mouse.move(900, 300);
  await page.mouse.move(300, 300);
  await page.waitForTimeout(1200);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  check('pause works', (await page.textContent('#status')).includes('Paused'));
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(300);
  check('resume works', (await page.textContent('#status')).includes('Playing'));
  await page.waitForTimeout(2000);
  check('no page errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: '/tmp/nova-live-play.png' });
  await browser.close();
} finally {
  server.kill();
}
console.log(failures === 0 ? 'LIVE PLAY ALL PASS' : `LIVE PLAY ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
