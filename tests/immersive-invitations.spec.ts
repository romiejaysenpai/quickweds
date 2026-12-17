import { expect, test } from '@playwright/test';
import { IMMERSIVE_INVITATIONS } from '../src/lib/immersive-invitations';
import { weddingForTemplate } from './fixtures/wedding-preview';

for (const design of IMMERSIVE_INVITATIONS.filter(design => design.renderer !== 'canva')) {
  test(`${design.slug} applies custom design settings and fits long names at 320px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
    await page.goto('/preview?preview=immersive-settings');
    const wedding = weddingForTemplate(design.templateId, {
      template_style: design.id, bride_name: 'Alexandria-Marguerite', groom_name: 'Christopher Emmanuel',
      motif_color: '#5A246C', font_style: 'Modern', section_title_font_style: 'modern-sans',
      hero_image: '', couple_photo: '', gallery_images: '[]',
    });
    await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:immersive-settings', JSON.stringify({
      type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: 1,
    })), wedding);
    await page.reload();
    const root = page.locator('[data-cinematic-invitation]');
    await root.locator('[data-cinematic-open]').click();
    await expect(root).toHaveAttribute('data-cinematic-phase', 'open');
    if (design.kind === 'book') await root.getByRole('button', { name: 'Turn the page for me', exact: true }).click();
    await expect(root.locator('h1').first()).toContainText('Alexandria-Marguerite');
    await expect(root.locator('h1').first()).toHaveCSS('text-transform', 'uppercase');
    await expect(root.getByRole('button', {name:'Submit RSVP',exact:true})).toHaveCSS('background-color', 'rgb(90, 36, 108)');
    await expect(root.locator('img[src*="example.test"]')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    await page.evaluate(wedding => window.postMessage({ type: 'UPDATE_PREVIEW', wedding: { ...wedding, is_save_the_date: true }, gallery: [], previewRevision: 2 }, location.origin), wedding);
    await expect(root.locator('#rsvp')).toHaveCount(0);
    await expect(root.locator('form')).toHaveCount(0);
    await expect(root.getByRole('link', { name: 'RSVP', exact: true })).toHaveCount(0);
  });
}
