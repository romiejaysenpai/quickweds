import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';

for (const [slug, template] of [['blue-hour', 'cinematic'], ['paper-studio', 'minimal'], ['cinema-club', 'film']]) {
  test(`${slug} demo links to guest details and RSVP`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/preview/cinematic/' + slug);
    const root = page.locator('[data-cinematic-invitation]');
    await expect(root.locator('header img:visible')).toHaveCount(slug === 'cinema-club' ? 3 : 1);
    await expect(root.locator('#details')).toContainText('Villa Belvedere');
    await root.getByRole('link', { name: 'RSVP', exact: true }).click();
    await expect(root.locator('#rsvp')).toBeInViewport();
    await expect(root.locator('#rsvp form')).toBeVisible();
    await expect(page.getByText('Free to build and preview · Pro to publish')).toBeVisible();
  });

  test(`${slug} fits long names without photos on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await mockWeddingPage(page, template, {
      template_style: 'cinematic-' + slug, bride_name: 'Alexandria-Marguerite', groom_name: 'Christopher Emmanuel',
      hero_image: '', couple_photo: '', gallery_images: '[]',
    });
    const cover = page.locator('[data-cinematic-invitation] header').first();
    await expect(cover.locator('h1')).toContainText('Alexandria-Marguerite');
    await expect(cover.locator('img')).toHaveCount(0);
    expect(await cover.evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(320);
    await expect(cover.getByRole('link', { name: 'Details' })).toBeVisible();
  });
}
