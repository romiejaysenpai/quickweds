import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { INVITATION_PAGES, INVITATION_COLLECTIONS } from '../src/lib/invitation-pages';
import { getTemplateUseIntent, getTemplateUsePath } from '../src/lib/template-use';
import { siteOrigin } from '../src/lib/seo';

test('invitation catalog uses genuine artwork and valid Pro template selections', () => {
  expect(INVITATION_PAGES).toHaveLength(20);
  expect(INVITATION_COLLECTIONS).toHaveLength(6);
  const paths = [...INVITATION_PAGES, ...INVITATION_COLLECTIONS].map(item => item.path);
  expect(new Set(paths).size).toBe(paths.length);
  for (const design of INVITATION_PAGES) {
    expect(existsSync(`public${design.image}`), design.image).toBe(true);
    expect(design.preview).toMatch(/^\/preview\/(canva|cinematic)\//);
    expect(INVITATION_COLLECTIONS.some(item => item.pages.includes(design))).toBe(true);
    expect(getTemplateUseIntent(getTemplateUsePath(design.templateId, design.designId))).toMatchObject({
      name: design.name, templateId: design.templateId, style: design.designId, requiresPro: true,
    });
  }
});

test('gallery search handles colors, names, an empty result and collection navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/invitations');
  const search = page.getByRole('searchbox', { name: 'Search wedding invitations' });
  const cards = page.locator('main li a[href^="/invitations/"]');
  await expect(cards).toHaveCount(INVITATION_PAGES.length);
  await search.fill('  SAGE  green ');
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute('href', '/invitations/sage-green-wedding-invitation');
  await search.fill('Crimson Seal');
  await expect(cards).toHaveAttribute('href', '/invitations/animated-envelope-wedding-invitation');
  await search.fill('zzz-no-such-design');
  await expect(cards).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(cards).toHaveCount(INVITATION_PAGES.length);
  await page.getByRole('link', { name: 'Filipino weddings', exact: true }).click();
  await expect(page).toHaveURL(/\/invitations\/collections\/filipino$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Wedding Invitations for Filipino Couples');
  await expect(page.locator('main a[href="/invitations/filipiniana-wedding-invitation"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

for (const [width, designId] of [[390, 'boarding-pass'], [1280, 'cinematic-crimson-seal']] as const) {
  test(`search engines can reach invitation details and pricing without JavaScript at ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width, height: 900 } });
    try {
      const page = await context.newPage();
      const design = INVITATION_PAGES.find(item => item.designId === designId)!;
      await page.goto('/invitations');
      await expect(page.locator('main li a[href^="/invitations/"]')).toHaveCount(INVITATION_PAGES.length);
      const collection = INVITATION_COLLECTIONS.find(item => item.pages.includes(design))!;
      await page.locator(`main a[href="${collection.path}"]`).click();
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', siteOrigin + collection.path);
      await page.locator(`main a[href="${design.path}"]`).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(design.title);
      await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', siteOrigin + design.path);
      await expect(page.locator('meta[property="og:image"]').first()).toHaveAttribute('content', siteOrigin + design.image);
      await expect(page.locator('main')).toContainText('Publishing requires Pro');
      await expect(page.locator('blockquote')).toContainText(design.wording);
      await expect(page.getByRole('link', { name: 'Live preview', exact: true })).toHaveAttribute('href', design.preview);
      const login = page.getByRole('link', { name: 'Use Template', exact: true });
      const selection = getTemplateUsePath(design.templateId, design.designId);
      await expect(login).toHaveAttribute('href', `/login?next=${encodeURIComponent(selection)}`);
      const schema = JSON.parse(await page.locator('main script[type="application/ld+json"]').innerText());
      expect(schema['@graph'][0].mainEntity).toMatchObject({ name: design.name, url: siteOrigin + design.path });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    } finally {
      await context.close();
    }
  });
}
