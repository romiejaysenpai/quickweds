import { expect, test, type Page } from '@playwright/test';

async function mockSession(page: Page, admin = true) {
  const project = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0];
  await page.addInitScript(({ storageKey }) => {
    const now = new Date().toISOString();
    window.localStorage.setItem(storageKey, JSON.stringify({
      access_token: 'fake-access-token', refresh_token: 'fake-refresh-token', token_type: 'bearer',
      expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: '11111111-1111-4111-8111-111111111111', aud: 'authenticated', role: 'authenticated', email: 'admin@example.com', email_confirmed_at: now, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], created_at: now, updated_at: now },
    }));
  }, { storageKey: `sb-${project}-auth-token` });
  await page.route('**/api/auth/check-admin', (route) => route.fulfill({ json: { isAdmin: admin } }));
  await page.route('**/api/account/profile*', (route) => route.fulfill({ json: { profile: { account_type: 'couple', onboarding_completed: true } } }));
  await page.route('**/api/collaborators/shared', (route) => route.fulfill({ json: { sharedWeddings: [] } }));
  await page.route('**/rest/v1/weddings**', (route) => route.fulfill({ json: [] }));
}

test('report shows self-reported countries, unknown coverage, and monthly counts on mobile', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSession(page);
  const periods: string[] = [];
  await page.route('**/api/admin/signup-locations?*', async (route) => {
    const months = new URL(route.request().url()).searchParams.get('months') || '12';
    periods.push(months);
    expect(route.request().headers().authorization).toBe('Bearer fake-access-token');
    await route.fulfill({ json: { months: Number(months), source: 'self_reported', monthTimezone: 'UTC', rows: [
      { signup_month: '2026-12', country_code: 'PH', signup_count: 8 },
      { signup_month: '2026-12', country_code: null, signup_count: 3 },
      { signup_month: '2026-11', country_code: 'JP', signup_count: 2 },
    ] } });
  });
  await page.goto('/admin/signup-locations');
  await expect(page.getByRole('heading', { name: 'Signup locations', exact: true })).toBeVisible();
  const countries = page.getByRole('table', { name: 'Signup totals by current residence country for the selected period' });
  await expect(countries.getByRole('row', { name: 'Philippines 8' })).toBeVisible();
  await expect(countries.getByRole('row', { name: 'Japan 2' })).toBeVisible();
  await expect(countries.getByRole('row', { name: 'Unknown 3' })).toBeVisible();
  await expect(page.getByText(/not wedding location/)).toBeVisible();
  await expect(page.getByRole('table', { name: 'Monthly signup counts by current residence country in UTC' }).getByRole('row', { name: 'Dec 2026 Philippines 8' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Signup period' }).selectOption('3');
  await expect.poll(() => periods.at(-1)).toBe('3');
  await expect(countries).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('signup-country-report-mobile.png'), fullPage: true });
});

test('report distinguishes a failed request from an empty period and supports retry', async ({ page }) => {
  await mockSession(page);
  let attempts = 0;
  await page.route('**/api/admin/signup-locations?*', async (route) => {
    attempts += 1;
    await route.fulfill(attempts === 1
      ? { status: 500, json: { error: 'Signup reporting is unavailable.' } }
      : { json: { months: 12, source: 'self_reported', monthTimezone: 'UTC', rows: [] } });
  });
  await page.goto('/admin/signup-locations');
  await expect(page.locator('main').getByRole('alert')).toContainText('Signup reporting is unavailable.');
  await expect(page.getByText('No signups were found in this period.')).toBeHidden();
  await page.getByRole('button', { name: 'Refresh report' }).click();
  await expect(page.getByText('No signups were found in this period.')).toBeVisible();
  await expect(page.locator('main').getByRole('alert')).toBeHidden();
});

test('a non-admin cannot open the report or trigger its request', async ({ page }) => {
  await mockSession(page, false);
  let reportRequests = 0;
  await page.route('**/api/admin/signup-locations?*', async (route) => {
    reportRequests += 1;
    await route.fulfill({ status: 403, json: { error: 'Forbidden' } });
  });
  await page.goto('/admin/signup-locations');
  await expect(page).toHaveURL(/\/dashboard/);
  expect(reportRequests).toBe(0);
});

test('signup aggregate API rejects unauthenticated requests without caching', async ({ request }) => {
  const response = await request.get('/api/admin/signup-locations');
  expect(response.status()).toBe(401);
  expect(response.headers()['cache-control']).toContain('no-store');
});
