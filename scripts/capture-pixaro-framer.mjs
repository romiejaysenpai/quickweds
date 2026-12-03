/** Build-time reference capture only. No third-party runtime is embedded in wedding pages. */
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
const audit = JSON.parse(await fs.readFile('docs/pixaro-cinematic-expansion-plan.json', 'utf8'));
const roots = { 'bordeaux-jewel': '.bjw', 'secret-garden': '.sg-root', velvet: '.ti-root', 'midnight-seal': '.mn-root', 'ivory-chateau': '.ic-root', oliveto: '.ti-root', rosette: '.ti-root', 'satin-ribbon': '.eg-root', 'something-blue': '.sb-root', 'pearl-lace': '.pl-root', 'painted-sky': '.psw', 'rose-gate': '.rg', 'embroidered-garden': '.eg-root', 'navy-velvet': '.ti-root', 'ivory-seal': '.isw', wisteria: '.ti-root', amalfi: '.am-root', 'emerald-lace': '.elw' };
const jobs = audit.framerFamilies.flatMap(family => [
  ...(!family.existingFullInvitation ? [{ family: family.id, slug: family.id, source: family.preview }] : []),
  { family: family.id, slug: `${family.id}-save-the-date`, source: family.saveTheDatePreview || `https://${family.id}-save-the-date.framer.website/` },
]).filter(job => !process.env.PIXARO_CAPTURE || job.slug === process.env.PIXARO_CAPTURE);
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-crashpad-for-testing', '--disable-updater-scheduler'] });
let next = 0;
try {
  await Promise.all([0, 1].map(async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const folder = `/tmp/qw-pixaro-framer/${job.slug}`;
      await fs.mkdir(folder, { recursive: true });
      const context = await browser.newContext();
      const page = await context.newPage();
      try {
        for (const width of [1440, 390]) {
          try { await fs.access(`${folder}/open-${width}.html`); continue; } catch { /* Missing capture. */ }
          await page.setViewportSize({ width, height: 1000 });
          await page.goto(job.source, { waitUntil: 'networkidle', timeout: 45000 });
          const root = page.locator(roots[job.family]).filter({ visible: true }).first();
          await root.waitFor({ state: 'visible' });
          await page.evaluate(() => document.fonts.ready);
          await fs.writeFile(`${folder}/closed-${width}.html`, await page.content());
          const open = page.getByRole('button', { name: /tap.*open|pull.*cord|swipe.*cloud/i }).filter({ visible: true }).first();
          await open.click({ force: true, timeout: 10000 });
          const duration = await page.locator('video').evaluateAll(videos => Math.max(0, ...videos.map(v => Number.isFinite(v.duration) ? v.duration : 0)));
          await page.waitForTimeout(Math.min(7500, Math.max(2600, duration * 1000 + 400)));
          if (job.family === 'velvet' || job.family === 'pearl-lace') {
            for (const canvas of await root.locator('canvas').all()) {
              const box = await canvas.boundingBox();
              if (!box || box.width > 600) continue;
              await canvas.evaluate(el => { el.style.scrollMargin = '0px'; el.scrollIntoView({ block: 'center', behavior: 'instant' }); });
              await page.waitForTimeout(700);
              const rect = await canvas.boundingBox();
              for (let y = 8; y < rect.height; y += 10) {
                await page.mouse.move(rect.x + 3, rect.y + y); await page.mouse.down();
                await page.mouse.move(rect.x + rect.width - 3, rect.y + y, { steps: 12 }); await page.mouse.up();
              }
            }
            await page.waitForTimeout(300);
          }
          await page.evaluate(async () => {
            for (const section of document.querySelectorAll('section')) { section.scrollIntoView({ block: 'center', behavior: 'instant' }); await new Promise(r => setTimeout(r, 35)); }
          });
          await page.evaluate(() => scrollTo(0, 0));
          await fs.writeFile(`${folder}/open-${width}.html`, await page.content());
          await page.screenshot({ path: `${folder}/preview-${width}.png` });
          await fs.writeFile(`${folder}/meta.json`, JSON.stringify({ ...job, selector: roots[job.family], videoDuration: duration }));
          console.log(job.slug, width, 'captured');
        }
      } catch (error) { console.error('FAILED', job.slug, error.message); process.exitCode = 1; }
      finally { await context.close(); }
    }
  }));
} finally { await browser.close(); }
