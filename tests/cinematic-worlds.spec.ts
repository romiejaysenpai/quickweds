import { test, expect } from '@playwright/test';
import designs from '../src/lib/cinematic-world-designs.json';
import { getCinematicWorld } from '../src/lib/cinematic-worlds';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });
test('the catalog exposes all twelve designs with working preview images', async ({ page }) => {
  await page.goto('/templates/cinematic');
  const catalog = page.locator('section[aria-labelledby="cinematic-catalog-title"]');
  await expect(catalog.locator('article')).toHaveCount(CINEMATIC_INVITATIONS.length);
  await expect(catalog.locator('article').first().getByRole('heading')).toHaveText('Wisteria');
  const names = await catalog.locator('article h3').allTextContents();
  expect(names.slice(-designs.length)).toEqual(designs.map(design => design.name));
  for (const design of designs) {
    const link = catalog.locator(`a[href="/preview/cinematic/${design.slug}"]`);
    await link.scrollIntoViewIfNeeded();
    await expect.poll(() => link.locator('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});
for (const width of [390, 1440]) for (const design of designs) test(`${design.slug} artwork, frames and footer at ${width}`, async ({ page }) => {
  test.setTimeout(75_000);
  await page.setViewportSize({ width, height: 900 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [], failed: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.url().includes('/templates/cinematic/worlds/') && response.status() >= 400) failed.push(response.url()); });
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  await page.route(/^https:\/\//, route => route.fulfill({ body: '', contentType: 'text/plain' }));
  await page.goto(`/preview/cinematic/${design.slug}`);
  await page.locator('[data-cinematic-open]').click();
  await expect(page.locator('[data-cinematic-phase]')).toHaveAttribute('data-cinematic-phase', 'open');
  await page.locator('.world-hero img').evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode().catch(() => {}))));
  await page.locator('.world-hero').screenshot({ path: `/tmp/qw-world-${design.slug}-${width}-hero.png` });
  for (const section of await page.locator('.world-section').all()) {
    await section.scrollIntoViewIfNeeded();
    await expect(section).toBeVisible();
    const box = await section.boundingBox(); expect(box!.width).toBeLessThanOrEqual(width + 2);
  }
  await page.locator('#attire').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-invitation-attire]')).toHaveCount(4);
  await expect(page.locator('.world-attire-frame img').first()).toBeVisible();
  await page.locator('#attire').screenshot({ path: `/tmp/qw-world-${design.slug}-${width}-attire.png` });
  await page.locator('.world-footer').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `/tmp/qw-world-${design.slug}-${width}-footer.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
  expect(failed).toEqual([]); expect(errors).toEqual([]);
});

for (const design of designs) test(`${design.slug} opening completes with motion enabled`, async ({ page }) => {
  test.setTimeout(35_000);
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  await page.goto(`/preview/cinematic/${design.slug}`);
  await page.locator('[data-cinematic-open]').click();
  const scene = getCinematicWorld(design.slug);
  if (scene.film) {
    await expect.poll(() => page.locator('.world-opening-film').evaluate(video => (video as HTMLVideoElement).duration)).toBeGreaterThan(0);
    await expect.poll(() => page.locator('.world-opening-film').evaluate(video => (video as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  }
  await expect(page.locator('[data-cinematic-phase]')).toHaveAttribute('data-cinematic-phase', 'open', { timeout: 20_000 });
  await expect(page.locator('.world-names')).toBeFocused();
  if (scene.loop) await expect.poll(() => page.locator('video[data-world-ambient]').evaluate(video => (video as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  if (scene.kind === 'stationery') {
    await page.locator('.world-date-tile').first().click();
    await expect(page.locator('.world-date-tile').first()).toHaveAttribute('aria-pressed', 'true');
  }
});

test('a failed opening film never prevents guests from reading or replying', async ({ page }) => {
  await page.route('**/templates/cinematic/worlds/assets/*.mp4', route => route.abort());
  await page.goto('/preview/cinematic/cloud-garden');
  await page.locator('[data-cinematic-open]').click();
  await expect(page.locator('[data-cinematic-phase]')).toHaveAttribute('data-cinematic-phase', 'open');
  await expect(page.locator('#rsvp form')).toBeAttached();
});

for (const design of designs) test(`${design.slug} keeps long names inside the mobile invitation`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  const wedding = weddingForTemplate(design.templateId, { template_style: design.id, bride_name: 'Alexandria Victoria Montgomery-Sutherland', groom_name: 'Christopher Alexander Fitzwilliam-Wellington' });
  await page.goto('/preview?preview=qa');
  await page.evaluate(w => sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding: w, gallery: [], previewRevision: 1 })), wedding);
  await page.reload(); await page.locator('[data-cinematic-open]').click();
  await expect(page.locator('[data-cinematic-phase]')).toHaveAttribute('data-cinematic-phase', 'open');
  const hero = (await page.locator('.world-hero').boundingBox())!, names = (await page.locator('.world-names').boundingBox())!;
  expect(names.y).toBeGreaterThanOrEqual(hero.y);
  expect(names.y + names.height).toBeLessThanOrEqual(hero.y + hero.height);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
});
