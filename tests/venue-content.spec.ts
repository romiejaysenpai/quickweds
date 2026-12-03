import { expect, test } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { TEMPLATES } from '../src/lib/template-catalog';
import { mockWeddingPage, weddingForTemplate } from './fixtures/wedding-preview';

// Mocked photo requests must reach Playwright rather than the PWA image cache.
test.use({ serviceWorkers: 'block' });

const ceremonyPhoto = '/qa-ceremony.jpg';
const receptionPhoto = '/qa-reception.jpg';
const blank = { venue_name: '', venue_address: '', maps_link: '', reception_venue_name: '', reception_venue_address: '', reception_maps_link: '', reception_venue_photos: [], faq_items: [] };
const saved = { venue_name: 'Our saved chapel', venue_address: '12 Chapel Road, Our City', maps_link: 'https://example.test/ceremony-map', reception_venue_name: 'Our saved hall', reception_venue_address: '34 Reception Road, Our City', reception_maps_link: 'https://example.test/reception-map', reception_venue_photos: [receptionPhoto], faq_items: [{ question: 'Ceremony photos', answer: JSON.stringify([ceremonyPhoto]) }, { question: 'Reception time', answer: '7:45 PM' }] };

for (const width of [390, 1440]) for (const design of CINEMATIC_INVITATIONS.filter(item => !item.format || item.format === 'invitation')) {
  test(`${design.slug} uses supplied venue content and hides empty cards at ${width}px`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('**/qa-ceremony.jpg', route => route.fulfill({ path: 'public/templates/cinematic/assets/1d5c736d20452137.jpg', contentType: 'image/jpeg' }));
    await page.route('**/qa-reception.jpg', route => route.fulfill({ path: 'public/templates/cinematic/assets/aca40002b387d232.jpg', contentType: 'image/jpeg' }));
    await mockWeddingPage(page, design.templateId, { template_style: design.id, ...saved });
    await page.locator('[data-cinematic-open]').first().click();
    await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'open');
    const ceremony = page.locator('[data-wedding-venue="ceremony"]'), reception = page.locator('[data-wedding-venue="reception"]');
    await expect(ceremony).toContainText(saved.venue_name);
    if (design.slug === 'rose-gate') await page.getByRole('button', { name: 'Celebration', exact: true }).click();
    await expect(reception).toContainText(saved.reception_venue_name);
    await expect(reception).toContainText(saved.reception_venue_address);
    await expect(reception).toContainText('7:45 PM');
    await expect(reception.locator('a').filter({ hasText: /map|direction/i }).first()).toHaveAttribute('href', saved.reception_maps_link);
    await expect(reception).not.toContainText(saved.venue_name);
    if (design.slug === 'emerald-lace') {
      await expect(ceremony.locator('.es-arch img')).toHaveAttribute('src', ceremonyPhoto);
      await expect(reception.locator('.es-arch img')).toHaveAttribute('src', receptionPhoto);
      await page.locator('#venue').scrollIntoViewIfNeeded();
      await expect(page.locator('#venue .es-arch img')).toHaveCount(2);
      await expect.poll(() => page.locator('#venue img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
      await expect(page.locator('#venue .es-arch img')).toHaveCount(2);
      await page.locator('#venue').screenshot({ path: `/tmp/qw-venue-content/emerald-lace-${width}.png` });
    }
    let revision = 2;
    const update = async (overrides: Record<string, unknown>) => {
      const wedding = weddingForTemplate(design.templateId, { template_style: design.id, ...blank, ...overrides });
      await page.evaluate(({ wedding, revision }) => window.postMessage({ type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: revision }, location.origin), { wedding, revision: revision++ });
    };
    // Time/date by themselves must not create a venue or a map.
    await update({});
    await expect(page.locator('[data-cinematic-section="venue"]')).toHaveCount(0);
    await expect(page.locator('[data-wedding-venue]')).toHaveCount(0);
    await update({ venue_name: saved.venue_name, venue_address: saved.venue_address });
    await expect(ceremony).toContainText(saved.venue_name);
    await expect(reception).toHaveCount(0);
    await expect(ceremony.locator('img[alt$=" venue"]')).toHaveCount(0);
    await update({ reception_venue_address: saved.reception_venue_address, reception_maps_link: saved.reception_maps_link });
    await expect(reception).toContainText(saved.reception_venue_address);
    await expect(ceremony).toHaveCount(0);
    await expect(reception).not.toContainText('4:30 PM');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
}

for (const style of ['default', 'pearls-and-pears', 'sofia-sand']) test(`${style} hides blank shared venue cards`, async ({ page }) => {
  const design = CANVA_WEDDING_DESIGNS.find(item => item.id === style);
  await mockWeddingPage(page, design?.templateId || 'classic', { template_style: style, ...blank });
  if (style === 'sofia-sand') await expect(page.locator('[data-sofia-sand]')).toBeAttached();
  else if (style !== 'default') await expect(page.locator('[data-canva-wedding]')).toHaveAttribute('data-canva-wedding', style);
  await expect(page.locator('[data-wedding-venue]')).toHaveCount(0);
  await expect(page.getByText('Destination TBD', { exact: true })).toHaveCount(0);
});

for (let start = 0; start < TEMPLATES.length; start += 10) test(`native templates ${start + 1}–${start + 10} hide empty venues`, async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  for (const template of TEMPLATES.slice(start, start + 10)) await test.step(template.id, async () => {
    await mockWeddingPage(page, template.id, { template_style: 'default', ...blank });
    await expect(page.locator('[data-wedding-venue]')).toHaveCount(0);
    await expect(page.locator('[data-wedding-section="reception-venue"]')).toHaveCount(0);
    await expect(page.getByText('Destination TBD', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Celebration Venue', { exact: true })).toHaveCount(0);
  });
  expect(errors).toEqual([]);
});
