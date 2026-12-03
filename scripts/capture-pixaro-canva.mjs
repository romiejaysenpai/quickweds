/** Capture the rendered, responsive stationery layers; source scripts never ship in QuickWeds. */
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
const audit = JSON.parse(await fs.readFile('docs/pixaro-cinematic-expansion-plan.json', 'utf8'));
const extract = await fs.readFile('scripts/lib/extract-canva-reference.js', 'utf8');
const output = '/tmp/qw-pixaro-canva';
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-crashpad-for-testing', '--disable-updater-scheduler'] });
let next = 0;
try {
  await Promise.all([0, 1].map(async () => {
    while (next < audit.canvaSaveTheDates.length) {
      const design = audit.canvaSaveTheDates[next++];
      const folder = `${output}/${design.id}`;
      await fs.mkdir(folder, { recursive: true });
      const context = await browser.newContext({ reducedMotion: 'reduce' });
      await context.addInitScript(() => {
        let bootstrap;
        Object.defineProperty(window, 'bootstrap', { configurable: true, get: () => bootstrap, set: value => { bootstrap = value; window.__qwBootstrap = structuredClone(value); } });
      });
      const page = await context.newPage();
      try {
        for (const width of [1440, 390]) for (const view of ['envelope', 'invitation']) {
          const file = `${folder}/${view}-${width}.json`;
          try { await fs.access(file); continue; } catch { /* Capture a missing variant. */ }
          await page.setViewportSize({ width, height: 1000 });
          const url = design.preview.replace(/\/$/, '') + (view === 'invitation' ? '/opened' : '');
          await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
          await page.locator('main img').first().waitFor({ state: 'attached' });
          await page.evaluate(`(${extract})()`);
          const raw = await page.evaluate(() => window.__qwReference);
          const data = JSON.parse(raw);
          if (!data.sections.length || data.width !== width) throw Error('Incomplete rendered reference');
          await fs.writeFile(file, raw);
          await page.screenshot({ path: `${folder}/${view}-${width}.png` });
          console.log(design.id, view, width, data.sections.length);
        }
      } catch (error) { console.error('FAILED', design.id, error.message); process.exitCode = 1; }
      finally { await context.close(); }
    }
  }));
} finally { await browser.close(); }
