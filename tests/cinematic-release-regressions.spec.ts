import { expect, test } from '@playwright/test';
import framer from '../src/lib/pixaro-framer-designs.json';
import canva from '../src/lib/pixaro-canva-designs.json';
import { mockWeddingPage, weddingForTemplate } from './fixtures/wedding-preview';

for (const design of framer.filter(item => item.format === 'invitation')) {
  test(`${design.slug} shows cash-fund-only gifts`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, design.templateId, { template_style: design.id, gift_bank: '', gift_account_number: '', gift_account_name: '', gift_qr_image: '', gift_registry_links: '', payment_links: '', cash_funds: JSON.stringify([{ title: 'Our saved honeymoon fund', description: 'Our saved gift description', targetAmount: 1000, current: 0, currency: '$' }]) });
    await page.locator('[data-cinematic-open]').first().click();
    await expect(page.locator('#gift')).toContainText('Our saved honeymoon fund');
  });
  test(`${design.slug} honors the thank-you photo privacy setting`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, design.templateId, { template_style: design.id, is_thank_you_mode: true, show_photos_in_thank_you_mode: false });
    await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'open');
    await expect(page.getByRole('img', { name: 'Our wedding memory', exact: true })).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(0);
  });
}

for (const design of canva) test(`${design.slug} retains the shared background music player`, async ({ page }) => {
  await page.route('**/test-audio.mp3', route => route.fulfill({ body: '', contentType: 'audio/mpeg' }));
  const wedding = weddingForTemplate(design.templateId, { template_style: design.id, background_music_enabled: true, background_music_url: 'https://example.com/test-audio.mp3', background_music_title: 'Our song' });
  await page.goto('/preview?preview=qa');
  await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: JSON.parse(wedding.gallery_images), previewRevision: 1 })), wedding);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play invitation music', exact: true })).toBeAttached();
});

for (const [slug, templateId] of [['wisteria', 'classic'], ['amalfi', 'riviera'], ['emerald-lace', 'royal']]) test(`${slug} also hides its gallery in thank-you mode`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, templateId, { template_style: `cinematic-${slug}`, is_thank_you_mode: true, show_photos_in_thank_you_mode: false });
  const hasSavedPhotos = await page.locator('[data-cinematic-invitation] img').evaluateAll(images => images.some(image => (image as HTMLImageElement).src.startsWith('data:image/svg+xml')));
  expect(hasSavedPhotos).toBe(false);
});

test('empty serialized gift lists do not show an empty gift section', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-painted-sky', gift_bank: '', gift_account_number: '', gift_qr_image: '', gift_registry_links: '[]', cash_funds: '[]', payment_links: '[]' });
  await page.locator('[data-cinematic-open]').first().click();
  await expect(page.locator('#gift')).toHaveCount(0);
});

test('payment links work without bank details or a cash fund', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-painted-sky', gift_bank: '', gift_account_number: '', gift_qr_image: '', gift_registry_links: '[]', cash_funds: '[]', payment_links: JSON.stringify([{ label: 'Our saved payment link', url: 'https://example.com/our-gift' }]) });
  await page.locator('[data-cinematic-open]').first().click();
  await expect(page.locator('#gift').getByRole('link', { name: /Our saved payment link/ })).toHaveAttribute('href', 'https://example.com/our-gift');
});
