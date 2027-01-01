import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });

test('builder previews, saves, restores and removes independent ceremony/reception content', async ({ page }) => {
  test.setTimeout(180_000);
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  await page.addInitScript(({ user }) => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), { user });
  let wedding = weddingForTemplate('royal', { id, user_id: user.id, template_style: 'cinematic-emerald-lace', venue_name: '', venue_address: '', maps_link: '', reception_venue_name: '', reception_venue_address: '', reception_maps_link: '', reception_venue_photos: [], faq_items: [] });
  const writes: Record<string, unknown>[] = [], uploads: string[] = [];
  // Every API/storage mutation is fulfilled locally; no real wedding or media is written.
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/builder/can-publish', route => route.fulfill({ json: { allowed: true } }));
  await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
  await page.route('https://*.supabase.co/**', route => {
    const request = route.request(), url = request.url();
    if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (url.includes('/rest/v1/weddings') && request.method() === 'PATCH') {
      const data = request.postDataJSON(); writes.push(data); wedding = { ...wedding, ...data };
      return route.fulfill({ status: 204 });
    }
    if (url.includes('/storage/v1/object/quickweds/') && request.method() === 'POST') { uploads.push(url); return route.fulfill({ json: { Key: url.split('/object/')[1] } }); }
    if (url.includes('/storage/v1/object/public/')) return route.fulfill({ path: 'public/templates/elements/attire/attire-filipiniana-base-v1.webp', contentType: 'image/webp' });
    if (url.includes('user_app_profiles')) return route.fulfill({ json: { is_pro: true } });
    return route.fulfill({ json: [], headers: { 'content-range': '0-0/1' } });
  });
  page.on('dialog', dialog => dialog.accept());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/builder?edit=${id}`);
  const preview = page.frameLocator('iframe').first();
  await expect(preview.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-invitation', 'emerald-lace');
  await expect(preview.locator('[data-wedding-venue]')).toHaveCount(0);
  await expect(preview.getByText('The Grand Conservatory', { exact: true })).toHaveCount(0);
  await page.getByLabel('Ceremony Location Name', { exact: true }).fill('Our actual chapel');
  await page.locator('[name="venueAddress"]').fill('Our chapel address');
  await page.getByLabel('Ceremony photos', { exact: true }).setInputFiles('public/templates/elements/attire/attire-filipiniana-base-v1.webp');
  await expect(preview.locator('[data-wedding-venue="ceremony"]')).toContainText('Our actual chapel');
  await expect(preview.locator('[data-wedding-venue="ceremony"] .es-arch img')).toHaveAttribute('src', /^blob:/);
  await page.getByRole('button', { name: 'Reception / Venue Details', exact: true }).click();
  await page.getByLabel('Reception Venue Name', { exact: true }).fill('Our actual reception hall');
  await page.locator('[name="receptionVenueAddress"]').fill('Our reception address');
  await page.getByLabel('Reception time (Optional)', { exact: true }).fill('7:15 PM');
  await page.getByLabel('Reception photos', { exact: true }).setInputFiles('public/templates/elements/attire/attire-filipiniana-base-v1.webp');
  await expect(preview.locator('[data-wedding-venue="reception"]')).toContainText('Our actual reception hall');
  await expect(preview.locator('[data-wedding-venue="reception"]')).toContainText('7:15 PM');
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(uploads).toHaveLength(2);
  expect(uploads.some(url => url.includes('/ceremony-venue-'))).toBe(true);
  expect(uploads.some(url => url.includes('/reception-venue-'))).toBe(true);
  expect(JSON.stringify(writes[0])).not.toContain('blob:');
  expect(JSON.stringify(writes[0].faq_items)).toContain('ceremony-venue-');
  expect(JSON.stringify(writes[0].reception_venue_photos)).toContain('reception-venue-');
  await page.reload();
  await expect(page.getByLabel('Ceremony Location Name', { exact: true })).toHaveValue('Our actual chapel');
  await expect(preview.locator('[data-wedding-venue="ceremony"] .es-arch img')).toHaveAttribute('src', /\/ceremony-venue-/);
  await expect(preview.locator('[data-wedding-venue="reception"] .es-arch img')).toHaveAttribute('src', /\/reception-venue-/);
  await page.getByRole('button', { name: 'FAQs', exact: true }).click();
  await expect(page.getByPlaceholder('Question', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add Suggested FAQs', exact: true }).click();
  await expect(page.getByPlaceholder('Question', { exact: true })).toHaveCount(3);
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  await page.getByRole('button', { name: 'Reception / Venue Details', exact: true }).click();
  await expect(page.getByLabel('Reception time (Optional)', { exact: true })).toHaveValue('7:15 PM');
  await page.getByLabel('Ceremony Location Name', { exact: true }).fill('');
  await page.locator('[name="venueAddress"]').fill('');
  await page.getByRole('button', { name: 'Remove ceremony photo 1', exact: true }).click();
  await page.getByLabel('Reception Venue Name', { exact: true }).fill('');
  await page.locator('[name="receptionVenueAddress"]').fill('');
  await page.getByRole('button', { name: 'Remove reception photo 1', exact: true }).click();
  await expect(preview.locator('[data-wedding-venue]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect.poll(() => writes.length).toBe(2);
  expect(writes[1].reception_venue_photos).toEqual([]);
  expect(JSON.stringify(writes[1].faq_items)).not.toContain('ceremony-venue-');
  await page.reload();
  await expect(preview.locator('[data-wedding-venue]')).toHaveCount(0);
});
