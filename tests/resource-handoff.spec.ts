import { test, expect, type Page } from '@playwright/test';

const user = {
  id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test',
  aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {},
};
const wedding = {
  id: '11111111-1111-4111-8111-111111111111', user_id: user.id,
  bride_name: 'Synthetic', groom_name: 'Couple', currency: 'PHP', is_premium: false, rsvp_events: [],
};
const storageKey = 'quickweds.pending-tool';
const plannerPath = '/dashboard/' + wedding.id + '/planner';

async function mockWorkspace(page: Page) {
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/rest/v1/weddings?**', route => route.fulfill({ json: [wedding] }));
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
  await page.route('**/api/account/profile**', route => route.fulfill({ json: { profile: { account_type: 'couple', is_pro: false } } }));
  await page.addInitScript(({ user }) => {
    localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({
      access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token',
      expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user,
    }));
  }, { user });
}

test('a signed-out visitor can bring a result to signup without putting any details in the URL', async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  await page.goto('/tools/wedding-budget-calculator');
  await page.getByLabel('Budget in pesos (PHP)').fill('314159');
  await page.getByRole('button', { name: 'Save to QuickWeds' }).click();
  await expect(page).toHaveURL(/\/signup\?next=%2Fplanner/i);
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toContain('314,159');
});

test('planner save is explicit, names the destination and preserves a draft on incomplete saves', async ({ page }) => {
  await mockWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  const tasks: Record<string, string>[] = [];
  await page.route('**/api/planner/load?**', route => route.fulfill({
    json: { wedding, accessRole: 'owner', accountProfile: { is_pro: false }, tasks },
  }));
  let attempts = 0;
  await page.route('**/api/planner/items', route => {
    const request = route.request();
    expect(request.headers().authorization).toBe('Bearer synthetic-access-token');
    const body = request.postDataJSON();
    expect(body).toMatchObject({ action: 'create', weddingId: wedding.id, type: 'task' });
    expect(body.values.notes).toContain('314,159');
    attempts++;
    if (attempts === 1) return route.fulfill({ json: { item: { id: 'incomplete' } } });
    const item = { id: 'test-note', ...body.values };
    tasks.push(item);
    return route.fulfill({ json: { item } });
  });
  await page.goto('/tools/wedding-budget-calculator');
  await page.getByLabel('Budget in pesos (PHP)').fill('314159');
  await page.getByRole('button', { name: 'Save to QuickWeds' }).click();
  await expect(page).toHaveURL(/\/planner$/);
  await page.locator(`a[href="${plannerPath}"]`).click();
  await expect(page.getByText(/Add this note to the checklist/)).toContainText('Synthetic & Couple');
  expect(attempts).toBe(0);
  const save = page.getByRole('button', { name: 'Save to checklist' });
  await save.click();
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to confirm' })).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toContain('314,159');
  await save.click();
  await expect(page.getByText('Saved to General in your planner checklist.')).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  expect(tasks).toHaveLength(1);
  await expect(page.getByText(/314,159/).first()).toBeVisible();
});

for (const failure of ['expired', 'different account']) {
  test('planner does not expose tool draft for ' + failure, async ({ page }) => {
    await mockWorkspace(page);
    await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner' } }));
    await page.addInitScript(({ key, expired, id }) => {
      sessionStorage.setItem(key, JSON.stringify({
        userId: expired ? id : 'other-user', expiresAt: Date.now() + (expired ? -1 : 60000),
        tool: 'wedding-countdown', title: 'Test', result: 'Hidden synthetic result',
      }));
    }, { key: storageKey, expired: failure === 'expired', id: user.id });
    await page.goto(plannerPath);
    await expect(page.getByText('Planner Checklist', { exact: true })).toBeVisible();
    await expect(page.getByText('Hidden synthetic result')).toHaveCount(0);
    await expect.poll(() => page.evaluate(key => sessionStorage.getItem(key), storageKey)).toBeNull();
  });
}
