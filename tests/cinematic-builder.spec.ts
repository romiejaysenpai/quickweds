import { expect, test } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { weddingForTemplate } from './fixtures/wedding-preview';

test('builder selects cinematic designs, edits guest content, saves it and restores it', async ({ page }) => {
  test.setTimeout(180_000);
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  await page.addInitScript(({ user }) => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), { user });
  let wedding = weddingForTemplate('classic', { id, user_id: user.id });
  const writes: Record<string, unknown>[] = [];
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
  await page.route('**/api/builder/can-publish', route => route.fulfill({ json: { allowed: true } }));
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
  // All database/auth calls are fulfilled locally. This test never writes a real wedding.
  await page.route('https://*.supabase.co/**', route => {
    const request = route.request(), url = request.url();
    if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (url.includes('/rest/v1/weddings') && request.method() === 'PATCH') {
      const data = request.postDataJSON(); writes.push(data); wedding = { ...wedding, ...data };
      return route.fulfill({ status: 204 });
    }
    if (url.includes('user_app_profiles')) return route.fulfill({ json: { is_pro: true } });
    if (url.includes('/storage/v1/object/public/')) return route.fulfill({ path: 'public/templates/elements/attire/attire-filipiniana-base-v1.webp', contentType: 'image/webp' });
    return route.fulfill({ json: [], headers: { 'content-range': '0-0/1' } });
  });
  page.on('dialog', dialog => dialog.accept());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/builder?edit=${id}`);
  await page.getByRole('button', { name: 'Layout', exact: true }).click();
  const selector = page.getByLabel('Cinematic Invitations', { exact: true });
  await expect(selector.locator('option').nth(1)).toHaveAttribute('value', 'cinematic-wisteria');
  const illustratedGroup = selector.locator('optgroup').last();
  await expect(illustratedGroup).toHaveAttribute('label', 'Illustrated & seasonal invitations');
  await expect(illustratedGroup.locator('option')).toHaveCount(12);
  expect(await illustratedGroup.locator('option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).toEqual(
    CINEMATIC_INVITATIONS.filter(design => design.renderer === 'world').map(design => design.id),
  );
  const openContentEditor = async () => {
    const editor = page.locator('details').filter({ has: page.locator('summary', { hasText: 'Invitation wording and guest details' }) });
    if (!await editor.evaluate(node => (node as HTMLDetailsElement).open)) await editor.locator('summary').click();
    await expect(page.getByLabel('Invitation message', { exact: true })).toBeVisible();
  };
  await selector.selectOption('cinematic-wisteria');
  await openContentEditor();
  await page.getByLabel('Invitation message', { exact: true }).fill('Our own invitation wording, saved by QuickWeds.');
  await page.getByLabel('Guest transport', { exact: true }).fill('Our coach leaves at noon from the town hall.');
  await page.getByRole('button', { name: 'Add course', exact: true }).click();
  await page.getByLabel('Course', { exact: true }).fill('Our first course');
  await page.getByLabel('Dish', { exact: true }).fill('Our seasonal menu');
  const preview = page.frameLocator('iframe').first();
  await expect(preview.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-invitation', 'wisteria');
  await expect(preview.locator('[data-cinematic-invitation]')).toContainText('Our own invitation wording, saved by QuickWeds.');
  await expect(preview.locator('#menu')).toContainText('Our seasonal menu');
  await expect(preview.locator('#travel')).toContainText('Our coach leaves at noon from the town hall.');
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].template_style).toBe('cinematic-wisteria');
  expect(writes[0].template).toBe('classic');
  expect(JSON.stringify(writes[0].faq_items)).toContain('Our seasonal menu');
  expect(writes[0].story).toBe(wedding.story);
  await page.reload();
  await page.getByRole('button', { name: 'Layout', exact: true }).click();
  await expect(selector).toHaveValue('cinematic-wisteria');
  await openContentEditor();
  await expect(page.getByLabel('Invitation message', { exact: true })).toHaveValue('Our own invitation wording, saved by QuickWeds.');
  for (const { id: style, slug, renderer } of CINEMATIC_INVITATIONS.filter(design => design.slug !== 'wisteria')) {
    await selector.selectOption(style);
    if (renderer === 'canva') {
      await expect(preview.locator('[data-canva-wedding]')).toHaveAttribute('data-canva-wedding', style);
    } else {
      await expect(preview.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-invitation', slug);
    }
  }
});
