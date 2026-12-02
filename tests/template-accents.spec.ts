import { expect, test, type Locator } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';

async function expectArtworkLoaded(artwork: Locator) {
  // CSS mask failures are invisible to img.complete, so decode their URL explicitly.
  const loaded = await artwork.locator(':scope > span').evaluate(async element => {
    const url = getComputedStyle(element).maskImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
    if (!url) return false;
    const image = new Image();
    image.src = url;
    try { await image.decode(); } catch { return false; }
    return image.naturalWidth > 0;
  });
  expect(loaded, 'decorative artwork decodes').toBe(true);
}

for (const [template, style] of [['classic', 'default'], ['midnight', 'default'], ['garden', 'garden_v2'], ['pearl-coastal', 'reference-45'], ['love-letter', 'default']]) {
  test(`${template}/${style}: editable section motifs remain usable on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const accent of ['olive', 'pearls', 'coastal', 'deco']) {
      await mockWeddingPage(page, template, { template_style: style, accent_style: accent });
      const ornaments = page.locator(`[data-section-accent="${accent}"]`);
      await expect(ornaments.first()).toBeAttached();
      expect(await ornaments.count()).toBeGreaterThan(1);
      await expect(ornaments.first().locator('[data-decorative-artwork]')).toHaveCount(1);
      await expect(ornaments.first().locator('svg')).toHaveCount(0);
      // FAQ has a corner and a mobile divider; the footer also has two corners.
      for (const placement of ['corner-top-right', 'divider']) {
        await expect(page.locator(`#faq [data-section-accent="${accent}"][data-section-ornament="${placement}"]`)).toHaveCount(1);
      }
      for (const placement of ['corner-top-right', 'corner-bottom-left', 'divider']) {
        await expect(page.locator(`footer [data-section-accent="${accent}"][data-section-ornament="${placement}"]`)).toHaveCount(1);
      }
      await expect(page.locator('#rsvp')).toHaveCount(1);
      expect(await page.locator('.wedding-template').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(2);
    }
    await mockWeddingPage(page, template, { template_style: style, accent_style: 'clean' });
    await expect(page.locator('[data-section-accent]')).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(1);
  });
}

const accents = ['olive', 'eucalyptus', 'pampas', 'pearls', 'coastal', 'deco', 'ribbon', 'monstera', 'sakura', 'gold-arch', 'sparkles', 'petals', 'dots'];

for (const template of ['classic', 'midnight']) {
  for (const width of [320, 1440]) {
    test(`${template} at ${width}px: image accents load, follow motif, and fit the page`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const accent of accents) {
        await mockWeddingPage(page, template, { accent_style: accent, motif_color: '#216b74' });
        const ornament = page.locator(`footer [data-section-accent="${accent}"] [data-decorative-artwork]`).first();
        await ornament.scrollIntoViewIfNeeded();
        const mask = ornament.locator(':scope > span');
        await expect(mask).toHaveCSS('background-color', 'rgb(33, 107, 116)');
        await expect(ornament.locator('svg')).toHaveCount(0);
        await expectArtworkLoaded(ornament);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), accent).toBeLessThanOrEqual(2);
        await expect(page.locator('#rsvp')).toHaveCount(1);
        if (['olive', 'pearls', 'deco'].includes(accent)) {
          await page.locator('footer').screenshot({ path: `/tmp/quickweds-phase1-${template}-${width}-${accent}.png` });
        }
      }
    });
  }
}

test('legacy accents still render and motif changes update image tints', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const accent of ['floral', 'boho', 'tropical', 'minimal']) {
    await mockWeddingPage(page, 'classic', { accent_style: accent, motif_color: '#982f51' });
    const artwork = page.locator(`footer [data-section-accent="${accent}"] [data-decorative-artwork]`).first();
    await expect(artwork).toHaveCount(1);
    await expect(artwork.locator(':scope > span')).toHaveCSS('background-color', 'rgb(152, 47, 81)');
  }
});

test('builder preview updates artwork and motif in place with motion enabled', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await mockWeddingPage(page, 'classic', { accent_style: 'olive', motif_color: '#982f51' });
  const artwork = page.locator('footer [data-section-accent="olive"] [data-decorative-artwork]').first();
  await expect(artwork.locator(':scope > span')).toHaveCSS('background-color', 'rgb(152, 47, 81)');
  await page.evaluate(() => {
    const payload = JSON.parse(sessionStorage.getItem('quickweds-builder-preview:qa')!);
    payload.wedding.motif_color = '#216b74';
    payload.wedding.accent_style = 'gold-arch';
    payload.previewRevision = 2;
    window.postMessage(payload, location.origin);
  });
  const updated = page.locator('footer [data-section-accent="gold-arch"] [data-decorative-artwork]').first();
  await expect(updated.locator(':scope > span')).toHaveCSS('background-color', 'rgb(33, 107, 116)');
  await expectArtworkLoaded(updated);
  await expect(page.locator('[data-section-accent="olive"]')).toHaveCount(0);
  const animated = page.locator('.fixed [data-decorative-artwork], .fixed > [data-decorative-artwork]').first();
  await expect(animated).toBeAttached();
  await expect.poll(() => animated.evaluate(element => Number(getComputedStyle(element.parentElement!).opacity))).toBeGreaterThan(0.9);
});

test('default illustrated dividers use artwork and clean rules stay minimal', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const template of ['classic', 'garden', 'riviera', 'royal', 'celestial']) {
    await mockWeddingPage(page, template, { accent_style: 'auto', motif_color: '#216b74' });
    const divider = page.locator('footer [data-decorative-artwork="mask"]').first();
    await expect(divider).toHaveCount(1);
    await expectArtworkLoaded(divider);
    await expect(divider.locator(':scope > span')).toHaveCSS('background-color', 'rgb(33, 107, 116)');
    await divider.scrollIntoViewIfNeeded();
    await page.locator('footer').screenshot({ path: `/tmp/quickweds-phase1-divider-${template}.png` });
  }
  for (const template of ['minimal', 'nordic']) {
    await mockWeddingPage(page, template, { accent_style: 'auto' });
    await expect(page.locator('footer [data-decorative-artwork]')).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(1);
  }
});
