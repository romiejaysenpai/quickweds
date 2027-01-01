import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';
import { REFERENCE_INVITATIONS } from '../src/lib/reference-invitations';

const framed = ['artdeco', 'rustic', 'traditional', 'vintage', 'elegance', 'timeline', 'tropical', 'royal'];
const native = [...framed, 'film', 'glitch', 'celestial', 'modern-vow', 'envelope-wax-seal', 'torn-paper-terracotta', 'love-letter', 'butter-blue'];
const references = [1, 4, 6, 11, 14, 29, 32, 34, 39, 44, 50, 51, 52, 54, 60, 62].map(number => REFERENCE_INVITATIONS.find(reference => reference.reference === number)!);
const designs = [...native.map(template => ({ template, style: 'default' })), ...references.map(reference => ({ template: reference.templateId, style: reference.id }))];

for (const width of [320, 1440]) {
  for (const design of designs) {
    test(`${design.template}/${design.style} at ${width}: image finishes load and controls remain reachable`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await mockWeddingPage(page, design.template, { template_style: design.style });
      const abbreviatedNames = ['artdeco', 'rustic', 'tropical'].includes(design.template) && design.style === 'default';
      await expect(page.locator('h1').first()).toContainText(abbreviatedNames ? 'Amelia' : 'Amelia Rose');
      await expect(page.locator('h1').first()).toContainText(abbreviatedNames ? 'Mateo' : 'Mateo James');
      if (framed.includes(design.template) && design.style === 'default') {
        const frame = page.locator('[data-template-frame]').first();
        await expect(frame).toHaveAttribute('aria-hidden', 'true');
        expect(await frame.evaluate(element => getComputedStyle(element).borderImageSource)).toContain('/templates/elements/finishes/frame-');
      }
      const artwork = await page.locator('.wedding-template').evaluate(async root => {
        const sources = new Set<string>();
        for (const element of [root, ...root.querySelectorAll('*')]) {
          for (const pseudo of [null, '::before', '::after']) {
            const css = getComputedStyle(element, pseudo);
            for (const value of [css.backgroundImage, css.maskImage, css.borderImageSource]) {
              for (const match of value.matchAll(/url\(["']?(.*?)["']?\)/g)) {
                if (match[1].includes('/templates/')) sources.add(match[1]);
              }
            }
          }
        }
        const failures = (await Promise.all([...sources].map(async src => {
          const image = new Image(); image.src = src;
          try { await image.decode(); return image.naturalWidth > 0 ? null : src; } catch { return src; }
        }))).filter(Boolean);
        return { sources: [...sources], failures };
      });
      expect(artwork.failures, 'every active image finish decodes').toEqual([]);
      expect(artwork.sources.length).toBeGreaterThan(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
      // Wait for the title and its animated parents to finish fading in.
      await expect.poll(() => page.locator('h1').first().evaluate(heading => {
        let opacity = 1;
        for (let node: Element | null = heading; node; node = node.parentElement) {
          opacity *= Number(getComputedStyle(node).opacity);
        }
        return opacity;
      })).toBeGreaterThan(0.95);
      await page.screenshot({ path: `/tmp/quickweds-finishes-${design.template}-${design.style}-${width}.png` });
      if (framed.includes(design.template) && design.style === 'default') {
        await page.locator('[data-template-frame]').first().scrollIntoViewIfNeeded();
        await page.screenshot({ path: `/tmp/quickweds-finishes-${design.template}-${width}-frame.png` });
      }
      const cta = page.locator('a[data-wedding-control="primary"]').first();
      await cta.evaluate(element => element.scrollIntoView({ block: 'center' }));
      await expect.poll(() => cta.evaluate(element => {
        const box = element.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return Boolean(hit && element.contains(hit));
      }), { message: 'paper masks and decorative frames do not intercept the CTA' }).toBe(true);
    });
  }
}

test('image finishes preserve long names and custom paper without photos', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const design of designs) {
    await mockWeddingPage(page, design.template, { template_style: design.style, hero_image: '', couple_photo: '',
      bride_name: 'Alexandria Isabella Rose', groom_name: 'Christopher Alexander James', background_style: 'white', motif_color: '#216b74',
    });
    const abbreviatedNames = ['artdeco', 'rustic', 'tropical'].includes(design.template) && design.style === 'default';
    await expect(page.locator('h1').first()).toContainText(abbreviatedNames ? 'Christopher' : 'Christopher Alexander James');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${design.template}/${design.style}`).toBeLessThanOrEqual(2);
  }
});
