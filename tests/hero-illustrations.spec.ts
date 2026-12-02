import { expect, test } from '@playwright/test';
import { REFERENCE_INVITATIONS } from '../src/lib/reference-invitations';
import { mockWeddingPage } from './fixtures/wedding-preview';

const designs = [
  { template: 'editorial-romance', assets: ['sprig'] },
  { template: 'envelope-wax-seal', assets: ['floralArch'] },
  { template: 'pearl-coastal', assets: ['shell', 'pearl'] },
  { template: 'watercolor-meadow', assets: ['swallows', 'pineTreeline'] },
  { template: 'ribbon-romance', assets: ['bow'] },
  { template: 'heirloom', assets: ['foliage'] },
  { template: 'estate', assets: ['arch'] },
  { template: 'moonlit', assets: ['stars'] },
  { template: 'saffron', assets: ['sun'] },
  { template: 'winter-rose', assets: ['bow'] },
  ...[
    ['reference-01', ['oliveRoses']],
    ['reference-06', ['linework']],
    ['reference-28', ['pavilion']],
    ['reference-29', ['bow']],
    ['reference-32', ['lights', 'foliage']],
    ['reference-33', ['eucalyptus']],
    ['reference-34', ['calla']],
    ['reference-41', ['snow']],
    ['reference-43', ['pearlSwag']],
    ['reference-53', ['pinkPeonies']],
    ['reference-59', ['villa']],
    ['reference-62', ['songbird']],
  ].map(([id, assets]) => {
    const reference = REFERENCE_INVITATIONS.find(item => item.id === id)!;
    return { template: reference.templateId, style: reference.id, assets: assets as string[] };
  }),
];

for (const width of [320, 1440]) {
  for (const design of designs) {
    const style = 'style' in design ? design.style : 'default';
    test(`${design.template}/${style} at ${width}: illustration loads and invitation remains usable`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockWeddingPage(page, design.template, { template_style: style, motif_color: '#216b74' });
      for (const asset of design.assets) {
        const illustration = page.locator(`[data-template-illustration="${asset}"]:visible`).first();
        await expect(illustration).toBeAttached();
        await expect(illustration).toHaveAttribute('aria-hidden', 'true');
        const dimensions = await illustration.evaluate(element => ({ width: element.clientWidth, height: element.clientHeight }));
        expect(dimensions.width, asset).toBeGreaterThan(0);
        expect(dimensions.height, asset).toBeGreaterThan(0);
      }
      const failures = await page.locator('[data-template-illustration]').evaluateAll(async elements => {
        const sources = new Set<string>();
        for (const element of elements) {
          const img = element.querySelector('img');
          if (img) sources.add(img.src);
          const mask = element.querySelector('[data-decorative-artwork] > span');
          const url = mask && getComputedStyle(mask).maskImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
          if (url) sources.add(url);
        }
        return (await Promise.all([...sources].map(async src => {
          const img = new Image();
          img.src = src;
          try { await img.decode(); return img.naturalWidth ? null : src; } catch { return src; }
        }))).filter(Boolean);
      });
      expect(failures, 'every referenced illustration decodes').toEqual([]);
      await expect(page.locator('h1').first()).toContainText('Amelia Rose');
      await expect(page.locator('h1').first()).toContainText('Mateo James');
      if (style === 'reference-29') {
        const bow = await page.locator('[data-template-illustration="bow"]').first().boundingBox();
        const title = await page.locator('h1').first().boundingBox();
        expect(bow!.y).toBeGreaterThanOrEqual(0);
        expect(bow!.y + bow!.height).toBeLessThan(title!.y);
      }
      for (const id of ['details', 'rsvp', 'gallery']) await expect(page.locator(`#${id}`)).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({ path: `/tmp/quickweds-phase2-${design.template}-${style}-${width}.png` });
    });
  }
}

test('illustration colors update live and long names work without couple photos', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 320, height: 900 });
  for (const design of designs) {
    const style = 'style' in design ? design.style : 'default';
    await mockWeddingPage(page, design.template, {
      template_style: style, hero_image: '', couple_photo: '',
      bride_name: 'Alexandria Isabella Rose', groom_name: 'Christopher Alexander James', motif_color: '#982f51',
    });
    await expect(page.locator('h1').first()).toContainText('Alexandria Isabella Rose');
    // Editorial ink ornaments follow the template's readable ink; motif artwork follows the color picker.
    const artwork = page.locator('[data-template-illustration]:not([data-template-illustration="sprig"]):not([data-template-illustration="floralArch"]) [data-decorative-artwork] > span').first();
    if (await artwork.count()) {
      const before = await artwork.evaluate(element => getComputedStyle(element).backgroundColor);
      await page.evaluate(() => {
        const payload = JSON.parse(sessionStorage.getItem('quickweds-builder-preview:qa')!);
        payload.wedding.motif_color = '#216b74';
        payload.previewRevision = 2;
        window.postMessage(payload, location.origin);
      });
      await expect.poll(() => artwork.evaluate(element => getComputedStyle(element).backgroundColor)).not.toBe(before);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${design.template}/${style}`).toBeLessThanOrEqual(2);
    if (['moonlit', 'winter-rose'].includes(design.template)) {
      await page.screenshot({ path: `/tmp/quickweds-phase2-${design.template}-no-photo.png` });
    }
  }
});
