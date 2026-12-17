import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';
import designs from '../src/lib/editorial-cinematic-designs.json';

for (const { slug } of designs) {
  for (const width of [390, 1440]) {
    test(`${slug} guest actions at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: width === 390 ? 'reduce' : 'no-preference' });
      const errors: string[] = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('/preview/cinematic/' + slug, { waitUntil: 'domcontentloaded' });
      const scene = page.locator(`[data-editorial-scene="${slug}"]`);
      if (slug === 'crimson-seal' || slug === 'garnet-suite') {
        await scene.locator('[data-cinematic-open]').first().press('Enter');
        await expect(scene).toHaveAttribute('data-cinematic-phase', 'open');
      }
      const actions = scene.locator('.qw-ed-footer-strip, .qw-ed-floating-extras, .qw-ed-noir-mobile-bar').first();
      await expect(actions).toBeVisible();
      if (await scene.locator('.qw-ed-footer-strip').count()) {
        await expect(scene.locator('#rsvp')).toHaveCount(1);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      await actions.getByRole('button', { name: /Wishes/ }).or(scene.locator('.qw-ed-floating-extras')).first().click();
      const dialog = scene.getByRole('dialog', { name: /Wishes/ });
      await expect(dialog).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      expect(errors).toEqual([]);
    });
  }
}

test('stylesheet failure still shows the preview reply form', async ({ page }) => {
  await page.route('**/editorial/como-noir.css*', route => route.abort());
  await page.goto('/preview/cinematic/como-noir');
  await expect(page.locator('.qw-ed-fallback #rsvp')).toContainText('replies are not sent');
});

for (const slug of ['como-noir', 'siena-script', 'sorrento-sun', 'cotswold-manor', 'travertine']) {
  test(`${slug} hides incomplete couple sections`, async ({ page }) => {
    const design = designs.find(item => item.slug === slug)!;
    const wedding = weddingForTemplate(design.templateId, {
      id: 'preview', template_style: design.id, bride_name: 'Morgan', groom_name: 'Alex',
      story: '', program_timeline: '', wedding_time: '', dress_code: '',
      hero_image: '', couple_photo: '', gallery_images: '[]',
    });
    await page.addInitScript(wedding => sessionStorage.setItem('quickweds-builder-preview:default', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [] })), wedding);
    await page.goto('/preview');
    const scene = page.locator(`[data-editorial-scene="${slug}"]`);
    await expect(scene).toBeVisible();
    await expect(scene.locator('#rsvp')).toHaveCount(1);
    await expect(scene.locator('#story, #our-story, #schedule, #gallery, #images')).toHaveCount(0);
    await expect(scene).toContainText('Morgan');
  });
}

test('live countdown advances while the guest panel stays open', async ({ page }) => {
  const design = designs.find(item => item.slug === 'como-noir')!;
  const wedding = weddingForTemplate(design.templateId, {
    id: 'preview', template_style: design.id, wedding_date: '2099-06-20',
  });
  await page.addInitScript(wedding => sessionStorage.setItem('quickweds-builder-preview:default',
    JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [] })), wedding);
  await page.goto('/preview');
  const clock = page.locator('#countdown');
  await expect(clock).toContainText(/\d{4,}/);
  await page.locator('.qw-ed-footer-strip').getByRole('button', { name: /Wishes/ }).click();
  const before = await clock.textContent();
  await expect.poll(() => clock.textContent()).not.toBe(before);
  await expect(page.getByRole('dialog', { name: /Wishes/ })).toBeVisible();
});

test('editorial photos prioritize the first portrait and defer the rest', async ({ page }) => {
  await page.goto('/preview/cinematic/como-noir');
  const photos = page.locator('[data-editorial-scene] img');
  await expect(photos.first()).toHaveAttribute('fetchpriority', 'high');
  await expect(photos.nth(1)).toHaveAttribute('loading', 'lazy');
  await expect(photos.first()).toHaveAttribute('decoding', 'async');
});

test('supported wedding photos receive responsive image candidates', async ({ page }) => {
  const design = designs.find(item => item.slug === 'como-noir')!;
  const wedding = weddingForTemplate(design.templateId, { id: 'preview', template_style: design.id,
    hero_image: 'https://res.cloudinary.com/demo/image/upload/sample.jpg' });
  await page.addInitScript(wedding => sessionStorage.setItem('quickweds-builder-preview:default',
    JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [] })), wedding);
  await page.goto('/preview');
  const portrait = page.locator('[data-editorial-scene] img[fetchpriority="high"]').first();
  await expect(portrait).toHaveAttribute('srcset', /640w/);
  await expect(portrait).toHaveAttribute('sizes', /100vw/);
});
