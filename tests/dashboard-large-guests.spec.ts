import { expect, test } from '@playwright/test';

test('large wedding loads every guest, pages bounded rows and searches later batches', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  await page.addInitScript(user => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), user);
  const wedding = { id, user_id: user.id, bride_name: 'Synthetic', groom_name: 'Couple', currency: 'USD', is_premium: true, rsvp_events: [] };
  const guests = Array.from({ length: 2501 }, (_, index) => ({ id: `guest-${index}`, wedding_id: id, guest_name: `Synthetic guest ${String(index).padStart(4, '0')}`, guest_email: '', attendance: 'Pending', rsvp_status: 'pending', num_guests: 1 }));
  const offsets: number[] = [];
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
  await page.route('https://*.supabase.co/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (url.pathname.endsWith('/rsvps')) {
      const offset = Number(url.searchParams.get('offset') || '0');
      offsets.push(offset);
      expect(url.searchParams.get('wedding_id')).toBe(`eq.${id}`);
      return route.fulfill({ json: guests.slice(offset, offset + Number(url.searchParams.get('limit') || '1000')) });
    }
    return route.fulfill({ json: [] });
  });
  await page.goto(`/dashboard/${id}?tab=guests`);
  const pages = page.getByRole('navigation', { name: 'Guest list pages' });
  await expect(pages).toContainText('1–50 of 2501 invitations');
  expect(offsets).toEqual([0, 1000, 2000]);
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await pages.getByRole('button', { name: 'Next' }).click();
  await expect(pages).toContainText('51–100 of 2501 invitations');
  await page.getByPlaceholder('Search guests...').fill('2500');
  await expect(pages).toContainText('1–1 of 1 invitations');
  await expect(page.locator('tbody')).toContainText('Synthetic guest 2500');
  await expect(page.locator('tbody tr')).toHaveCount(1);
});
