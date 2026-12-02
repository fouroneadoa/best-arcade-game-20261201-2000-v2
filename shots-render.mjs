// Render the 4 staged screenshots from the real game code (seed 7) with
// headless Chromium, saving JPEGs to screenshots/ and printing __shotInfo.
// Run from the repo root: node shots-render.mjs [--port 8123]
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const port = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] ?? 8123);
const shots = [
  { name: '1-start.jpg', query: '?shot=start&seed=7' },
  { name: '2-play.jpg', query: '?shot=play&seed=7' },
  { name: '3-climax.jpg', query: '?shot=climax&seed=7' },
  { name: '4-over.jpg', query: '?shot=end&seed=7' },
];

const server = spawn(process.execPath, ['serve.ts', '--port', String(port)], { cwd: process.cwd(), stdio: 'pipe' });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server did not start')), 15000);
  server.stdout.on('data', () => { clearTimeout(t); resolve(); });
  server.stderr.on('data', (d) => process.stderr.write(d));
});

const infos = {};
try {
  const browser = await chromium.launch({
    executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`,
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.error('PAGE ERROR', e.message));
  page.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE ERROR', m.text()); });
  mkdirSync('screenshots', { recursive: true });
  for (const s of shots) {
    await page.goto(`http://127.0.0.1:${port}/${s.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
    const info = await page.evaluate(() => window.__shotInfo);
    infos[s.name] = info;
    await page.screenshot({ path: `screenshots/${s.name}`, type: 'jpeg', quality: 82 });
    console.log(s.name, JSON.stringify(info));
  }
  await browser.close();
} finally {
  server.kill();
}
writeFileSync('shot-infos.json', JSON.stringify(infos, null, 2));
console.log('done');
