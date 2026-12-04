import { expect, test, type Locator, type Page } from '@playwright/test';
import designs from '../src/lib/pixaro-canva-designs.json';
import { weddingForTemplate } from './fixtures/wedding-preview';

async function loadWedding(page: Page, template: string, overrides: Record<string, unknown>) {
  const wedding = weddingForTemplate(template, overrides);
  if (!page.url().includes('/preview')) await page.goto('/preview?preview=qa');
  await page.evaluate(wedding => {
    sessionStorage.setItem(`quickweds_entrance_seen_${wedding.id}`, '1');
    sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: JSON.parse(wedding.gallery_images), previewRevision: 1 }));
  }, wedding);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-canva-wedding]')).toBeAttached();
}

async function expectPainted(fields: Locator) {
  expect(await fields.count()).toBeGreaterThan(0);
  for (const field of await fields.all()) {
    await expect(field).toBeVisible();
    const color = await field.evaluate(element => getComputedStyle(element).color);
    expect(color).not.toBe('rgba(0, 0, 0, 0)');
    expect(color).not.toBe('transparent');
  }
}

for (const width of [390, 1440]) for (const design of designs) {
  test(`${design.slug} paints saved names/date/contact and uses the couple's photos at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const saved = { template_style: design.id, bride_name: 'Avery Celeste', groom_name: 'Jordan Quinn',
      logo_initials: 'AZ', wedding_date: '2073-11-17', wedding_time: '11:42 AM',
      contact_person: 'Morgan · saved contact details', motif_color: design.accent };
    await loadWedding(page, design.templateId, saved);
    const root = page.locator(`[data-canva-wedding="${design.id}"]`);
    const envelope = root.locator('[data-canva-page="envelope"]');
    const coverNames = envelope.locator('[data-canva-text="names"], [data-canva-text="bride"], [data-canva-text="groom"]');
    if (await coverNames.count()) {
      await expect(envelope).toContainText('Avery Celeste');
      await expect(envelope).toContainText('Jordan Quinn');
      await expectPainted(coverNames);
    }
    if (design.family === 'burgundy-envelope') {
      await expect(envelope.locator('[data-canva-text="bride"]')).toHaveCSS('color', 'rgb(62, 42, 30)');
    }
    if (design.family === 'rose-and-sage') await expect(envelope.locator('[data-canva-text="initials"]')).toHaveText('AZ');
    await root.locator('[data-canva-open-envelope]').last().click();
    const invitation = root.locator('[data-canva-page="invitation"]');
    await expect(invitation).toContainText('Avery Celeste');
    await expect(invitation).toContainText('Jordan Quinn');
    await expectPainted(invitation.locator('[data-canva-text="names"], [data-canva-text="bride"], [data-canva-text="groom"]'));
    await expectPainted(invitation.locator('[data-canva-text="date"], [data-canva-text="dateNumeric"], [data-canva-text="time"]'));
    await expect(invitation).toContainText('11:42 AM');
    const closing = invitation.locator('[data-canva-region="scene"]').last();
    await expect(closing.locator('[data-canva-text="contact"]')).toHaveText(saved.contact_person);
    await expectPainted(closing.locator('[data-canva-text="contact"]'));
    const photo = weddingForTemplate(design.templateId).hero_image;
    await expect(closing.getByRole('img', { name: 'Avery Celeste and Jordan Quinn', exact: true })).toHaveCount(1);
    expect(await closing.locator('img').evaluateAll((images, photo) => images.some(image => image.getAttribute('src') === photo), photo)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    await loadWedding(page, design.templateId, { ...saved, is_thank_you_mode: true, show_photos_in_thank_you_mode: false });
    expect(await root.locator('img').evaluateAll((images, photo) => images.some(image => image.getAttribute('src') === photo), photo)).toBe(false);
  });
}

for (const width of [390, 1440]) test(`Mocha saved date and venue use visible single glyphs at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await loadWedding(page, 'vintage', { template_style: 'mocha-mousse', wedding_date: '2073-11-17', wedding_time: '11:42 AM', venue_name: 'Our Saved Hall', venue_address: 'Our Saved City' });
  const root = page.locator('[data-canva-wedding="mocha-mousse"]');
  await root.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
  const cover = root.locator('[data-canva-page="invitation"] [data-canva-region="scene"]').first();
  for (const field of ['day', 'month', 'year', 'time', 'venue', 'destination']) {
    const text = cover.locator(`[data-canva-text="${field}"]`);
    await expect(text).toHaveCount(1);
    await expectPainted(text);
  }
  await expect(cover).toContainText('Our Saved Hall');
});
