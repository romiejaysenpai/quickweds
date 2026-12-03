import { expect, test } from '@playwright/test';

for (const width of [375, 768, 1440]) test(`homepage shows video, eight templates and scrolling features in order at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const video = page.locator('#demo-video');
  const templates = page.locator('#templates');
  const features = page.locator('#features');
  await expect(video.locator('video')).toHaveCount(1);
  await expect(features.locator('video')).toHaveCount(0);
  await expect(templates).toHaveCount(1);
  await expect(templates.locator('[data-home-template]')).toHaveCount(8);
  const order = await page.locator('main').evaluate(main => {
    const sections = Array.from(main.querySelectorAll('section'));
    return ['demo-video', 'templates', 'features'].map(id => sections.findIndex(section => section.id === id));
  });
  expect(order[0]).toBeLessThan(order[1]);
  expect(order[1]).toBeLessThan(order[2]);
  await templates.scrollIntoViewIfNeeded();
  // Lower cards remain outside the mobile viewport, so trigger their lazy images before decoding.
  await templates.locator('img').evaluateAll(images => images.forEach(image => {
    (image as HTMLImageElement).loading = 'eager';
  }));
  await expect.poll(() => templates.locator('img').evaluateAll(images => images.every(image => {
    const img = image as HTMLImageElement;
    return img.complete && img.naturalWidth > 0;
  }))).toBe(true);
  expect(await templates.locator('img').evaluateAll(async images => {
    await Promise.all(images.map(image => (image as HTMLImageElement).decode()));
    return images.every(image => (image as HTMLImageElement).naturalWidth > 0);
  })).toBe(true);
  await expect(templates.getByRole('link', { name: 'Browse all templates', exact: true })).toHaveAttribute('href', '/templates');
  const links = templates.getByRole('link', { name: /^Preview design:/ });
  await expect(links).toHaveCount(8);
  await links.first().click();
  await expect(page).toHaveURL(/\/preview\/canva\/.+#invitation$/);
  await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
  await page.goBack();
  const navigate = async (name: 'Templates' | 'Features', id: string) => {
    if (width < 1024) await page.getByRole('button', { name: /open navigation menu/i }).click();
    await page.getByRole('link', { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect.poll(() => page.locator(`#${id} h2`).evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(80);
    if (width < 1024) await expect(page.locator('#landing-mobile-menu')).toHaveCount(0);
  };
  await navigate('Templates', 'templates');
  await navigate('Features', 'features');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
  expect(errors).toEqual([]);
});
