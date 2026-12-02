import { expect, test } from '@playwright/test';
import { REFERENCE_INVITATIONS } from '../src/lib/reference-invitations';
import { usesQuietSectionOrnaments } from '../src/lib/template-design';
import { mockWeddingPage } from './fixtures/wedding-preview';

for (const width of [320, 1440]) {
  for (let start = 0; start < REFERENCE_INVITATIONS.length; start += 10) {
    const references = REFERENCE_INVITATIONS.slice(start, start + 10);
    test(`secondary image frames at ${width}, references ${start + 1}–${start + references.length}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      for (const reference of references) {
        await test.step(reference.id, async () => {
          await mockWeddingPage(page, reference.templateId, { template_style: reference.id });
          const frames = await page.locator('[data-reference-invitation]').evaluate(async root => {
            const sources = new Set<string>();
            for (const element of root.querySelectorAll('*')) {
              for (const pseudo of [null, '::before', '::after']) {
                const css = getComputedStyle(element, pseudo);
                if (css.content === 'none' && pseudo) continue;
                for (const value of [css.borderImageSource, css.backgroundImage, css.maskImage]) {
                  for (const match of value.matchAll(/url\(["']?(.*?)["']?\)/g)) {
                    if (match[1].includes('/templates/')) sources.add(match[1]);
                  }
                }
              }
            }
            const failures = (await Promise.all([...sources].map(async src => {
              const image = new Image(); image.src = src;
              try { await image.decode(); return image.naturalWidth ? null : src; } catch { return src; }
            }))).filter(Boolean);
            return { sources: [...sources], failures };
          });
          expect(frames.failures, reference.id).toEqual([]);
          expect(frames.sources.some(src => src.includes('/finishes/frame-')), reference.id).toBe(true);
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), reference.id).toBeLessThanOrEqual(2);
          const email = page.locator('#rsvp input[type="email"]').first();
          await email.scrollIntoViewIfNeeded();
          await expect.poll(() => email.evaluate(element => {
            const box = element.getBoundingClientRect();
            return element === document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
          }), { message: `${reference.id}: decorative frames leave RSVP fields reachable` }).toBe(true);
          if ([1, 15, 29, 43, 46, 62].includes(reference.reference)) {
            await page.locator('#bio').scrollIntoViewIfNeeded();
            await page.screenshot({ path: `/tmp/quickweds-secondary-${reference.id}-${width}.png` });
            if (reference.reference === 46) {
              await page.locator('#countdown').scrollIntoViewIfNeeded();
              await page.screenshot({ path: `/tmp/quickweds-secondary-pearls-${width}.png` });
            }
          }
        });
      }
    });
  }

  test(`entourage image materials retain names and fit at ${width}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const template of ['artdeco', 'royal', 'editorial', 'film', 'boho', 'vintage', 'classic', 'whimsical']) {
      await mockWeddingPage(page, template);
      const section = page.locator('#entourage');
      await section.scrollIntoViewIfNeeded();
      await expect(section.getByText('Lena Park', { exact: true })).toBeVisible();
      const frame = section.locator('[data-template-frame]');
      if (usesQuietSectionOrnaments(template)) {
        await expect(frame).toHaveCount(0);
      } else {
        await expect(frame).toHaveAttribute('aria-hidden', 'true');
        expect(await frame.evaluate(element => getComputedStyle(element).borderImageSource)).toContain('/finishes/frame-');
      }
      expect(await section.locator('[data-wedding-card]').first().evaluate(element => element.scrollWidth - element.clientWidth), `${template}: framed content fits`).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${template}: page fits`).toBeLessThanOrEqual(2);
      await page.screenshot({ path: `/tmp/quickweds-secondary-entourage-${template}-${width}.png` });
    }
  });
}

test('custom card selections bypass secondary image frames', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const number of [1, 29, 43, 46, 62]) {
    const reference = REFERENCE_INVITATIONS.find(item => item.reference === number)!;
    await mockWeddingPage(page, reference.templateId, { template_style: reference.id, card_style: 'arch_panel' });
    const imageFrames = await page.locator('[data-reference-invitation]').evaluate(root => {
      return [...root.querySelectorAll('*')].filter(element => {
        const css = getComputedStyle(element, '::before');
        return css.content !== 'none' && css.borderImageSource.includes('/finishes/frame-');
      }).length;
    });
    expect(imageFrames, reference.id).toBe(0);
    await expect(page.locator('#entourage [data-template-frame]')).toHaveCount(0);
  }
});
