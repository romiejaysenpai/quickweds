import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';
import { serializeDressCodeValue } from '../src/lib/dress-code';

const settings = {
  sponsors: { attire: 'Sponsor evening attire', color: '#657A54', suitColor: '#1D2330' },
  guests: { attire: 'Garden formal', color: '#A65572', dressColor: '#A65572', suitColor: '#324F73' },
  bridesmaids: { attire: 'Silk gowns', color: '#8B5575' },
  groomsmen: { attire: 'Three-piece suits', color: '#2D4D38', suitColor: '#2D4D38', notes: 'White shirts and dark shoes' },
};
const designs = [['classic', 'default'], ['royal', 'default'], ['pearl-coastal', 'default'], ['minimal', 'minimal_v3'], ['envelope-wax-seal', 'reference-01'], ['pearl-coastal', 'reference-46'], ['vintage', 'reference-62']];

for (const width of [320, 1440]) {
  for (const [template, style] of designs) {
    test(`six-person attire ${template}/${style} at ${width}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockWeddingPage(page, template, { template_style: style, dress_code: serializeDressCodeValue(settings) });
      const section = page.locator('#attire');
      await expect(section).toContainText('Three-piece suits');
      await expect(section).toContainText('White shirts and dark shoes');
      for (const variant of ['guests', 'groomsmen']) {
        const illustration = section.locator(`[data-attire-illustration="${variant}"]`);
        await expect(illustration).toHaveCount(1);
        await expect(illustration).toHaveAttribute('aria-hidden', 'true');
        await illustration.scrollIntoViewIfNeeded();
        await expect.poll(() => illustration.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBe(960);
        const masks = await illustration.locator('[data-attire-tint]').evaluateAll(async elements => Promise.all(elements.map(async element => {
          const match = getComputedStyle(element).maskImage.match(/url\(["']?(.*?)["']?\)/);
          if (!match) return false;
          const image = new Image(); image.src = match[1];
          try { await image.decode(); return image.naturalWidth === 960 && image.naturalHeight === 480; } catch { return false; }
        })));
        expect(masks.every(Boolean)).toBe(true);
        await expect.poll(() => illustration.evaluate(element => {
          for (let current: HTMLElement | null = element as HTMLElement; current; current = current.parentElement) {
            if (current.style.opacity && Number(current.style.opacity) < .995) return false;
          }
          return true;
        })).toBe(true);
        const bounds = await illustration.boundingBox();
        const sectionBounds = await section.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(sectionBounds!.x - 1);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(sectionBounds!.x + sectionBounds!.width + 1);
        await illustration.screenshot({ path: `/tmp/quickweds-attire-${variant}-${template}-${style}-${width}.png` });
      }
      await expect(section.locator('[data-attire-illustration="guests"] [data-attire-tint="dress"]')).toHaveCSS('background-color', 'rgb(166, 85, 114)');
      await expect(section.locator('[data-attire-illustration="guests"] [data-attire-tint="suit"]')).toHaveCSS('background-color', 'rgb(50, 79, 115)');
      await expect(section.locator('[data-attire-illustration="groomsmen"] [data-attire-tint="suit"]')).toHaveCSS('background-color', 'rgb(45, 77, 56)');
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    });
  }
}

test('groomsmen are optional and suit colors update independently of guest dresses', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const existing = { ...settings, groomsmen: undefined };
  await mockWeddingPage(page, 'classic', { dress_code: serializeDressCodeValue(existing) });
  await expect(page.locator('[data-attire-illustration="groomsmen"]')).toHaveCount(0);
  await expect(page.locator('[data-attire-illustration="bridesmaids"]')).toHaveCount(1);
  await mockWeddingPage(page, 'classic', { dress_code: serializeDressCodeValue({ ...settings, groomsmen: { ...settings.groomsmen, suitColor: '#D8C3A5' } }) });
  await expect(page.locator('#attire [data-attire-illustration="groomsmen"] [data-attire-tint="suit"]')).toHaveCSS('background-color', 'rgb(216, 195, 165)');
  await expect(page.locator('#attire [data-attire-illustration="guests"] [data-attire-tint="dress"]')).toHaveCSS('background-color', 'rgb(166, 85, 114)');
});
