import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
const designs = JSON.parse(await fs.readFile('src/lib/editorial-cinematic-designs.json', 'utf8'));
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
const results = [];
for (const { slug } of designs) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750 });
  await page.addInitScript(() => {
    window.__timing = { lcp: null, longTasks: 0, longTaskMs: 0 };
    new PerformanceObserver(list => { for (const e of list.getEntries()) window.__timing.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver(list => { for (const e of list.getEntries()) { window.__timing.longTasks++; window.__timing.longTaskMs += e.duration; } }).observe({ type: 'longtask', buffered: true });
  });
  await page.goto(`${process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3197'}/preview/cinematic/${slug}`, { waitUntil: 'domcontentloaded' });
  await page.locator(`[data-editorial-scene="${slug}"]`).waitFor();
  await page.waitForTimeout(5000);
  const opener = page.locator('[data-cinematic-open]').first();
  if (await opener.isVisible()) await opener.click();
  const frames = await page.evaluate(() => new Promise(resolve => {
    const gaps = []; let previous = performance.now(); const start = previous;
    function frame(now) { gaps.push(now - previous); previous = now; if (now - start < 2000) requestAnimationFrame(frame); else resolve({ frames: gaps.length, gapsOver50ms: gaps.filter(n => n > 50).length, maxGapMs: Math.max(...gaps) }); }
    requestAnimationFrame(frame);
  }));
  results.push({ slug, ...await page.evaluate(() => ({ ...window.__timing, images: [...document.images].map(i => ({ loaded: i.complete && i.naturalWidth > 0, lazy: i.loading === 'lazy' })), imageTransferBytes: performance.getEntriesByType('resource').filter(e => e.initiatorType === 'img').reduce((n,e) => n + e.transferSize, 0) })), animation: frames });
  await context.close();
}
await browser.close();
await fs.writeFile('reports/editorial-mobile-performance.json', JSON.stringify({ conditions: 'Local production build, Chromium mobile viewport 390x844, 4x CPU slowdown, 150ms latency, 1.6Mbps download. One sample per design. LCP observed for five seconds after DOM ready. Frames sampled over two seconds after opening.', results }, null, 2));
