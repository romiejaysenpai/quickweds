import { expect, test } from '@playwright/test';

const user = {
    id: '11111111-1111-4111-8111-111111111111',
    aud: 'authenticated', role: 'authenticated', email: 'auth-test@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {}, identities: [], created_at: '2025-01-01T00:00:00Z',
};
const storageKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0]}-auth-token`;

const scenarios = [
    { name: 'admin with an existing wedding also lands on dashboard', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: true, admin: true, expected: '/dashboard' },
    { name: 'admin without weddings retains the requested destination', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: false, admin: true, expected: '/builder' },
    { name: 'existing wedding overrides builder next', query: 'next=%2Fbuilder', next: '/builder', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'existing wedding overrides legacy builder returnTo', query: 'returnTo=builder', next: '/builder', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'existing wedding overrides a wedding deep link', query: 'next=%2Fdashboard%2Fwedding-1%2Fplanner', next: '/dashboard/wedding-1/planner', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'legacy wedding owner skips account selection', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: true, expected: '/dashboard' },
    { name: 'first-time user still enters onboarding', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: false, expected: '/onboarding/account-type' },
    { name: 'couple without weddings can continue building', query: 'next=%2Fbuilder', next: '/builder', role: 'couple', weddings: false, expected: '/builder' },
    { name: 'profile failure falls back to dashboard', query: 'next=%2Fbuilder', next: '/builder', role: 'couple', weddings: true, profileError: true, expected: '/dashboard' },
] as const;

for (const flow of ['password', 'oauth callback'] as const) {
    test.describe(`${flow} redirects`, () => {
        for (const scenario of scenarios) {
            test(scenario.name, async ({ page }) => {
                const session = {
                    access_token: 'fake-access-token', refresh_token: 'fake-refresh-token',
                    token_type: 'bearer', expires_in: 3600,
                    expires_at: Math.floor(Date.now() / 1000) + 3600, user,
                };
                await page.route('**/api/**', async route => {
                    const path = new URL(route.request().url()).pathname;
                    if (path === '/api/auth/check-admin') return route.fulfill({ json: { isAdmin: 'admin' in scenario && scenario.admin } });
                    if (path === '/api/account/profile') {
                        if ('profileError' in scenario) return route.fulfill({ status: 500, json: { error: 'Profile unavailable' } });
                        return route.fulfill({ json: { profile: {
                            user_id: user.id, account_type: scenario.role,
                            onboarding_completed: Boolean(scenario.role), has_weddings: scenario.weddings,
                        } } });
                    }
                    if (path === '/api/collaborators/shared') return route.fulfill({ json: { sharedWeddings: [] } });
                    return route.fulfill({ json: {} });
                });
                await page.route('**/auth/v1/**', route => route.fulfill({
                    json: new URL(route.request().url()).pathname.endsWith('/token') ? session : user,
                }));
                await page.route('**/rest/v1/**', route => route.fulfill({ json: scenario.weddings ? [{
                    id: 'wedding-1', user_id: user.id, bride_name: 'Taylor', groom_name: 'Alex',
                    created_at: '2025-01-01T00:00:00Z', rsvps: [],
                }] : [] }));

                if (flow === 'password') {
                    await page.goto(`/login?${scenario.query}`);
                    await page.locator('input[type=email]').fill(user.email);
                    await page.locator('input[type=password]').fill('TestPassword123!');
                    await page.getByRole('button', { name: /^Login/ }).click();
                } else {
                    await page.addInitScript(({ key, value, next }) => {
                        localStorage.setItem(key, JSON.stringify(value));
                        localStorage.setItem('quickweds_auth_next', next);
                    }, { key: storageKey, value: session, next: scenario.next });
                    await page.goto('/auth/callback');
                }

                await expect.poll(() => new URL(page.url()).pathname).toBe(scenario.expected);
                if (scenario.expected === '/dashboard') {
                    await expect(page.getByRole('heading', { name: 'Taylor & Alex', exact: true })).toBeVisible();
                    await expect(page).toHaveURL(/\/dashboard$/);
                }
            });
        }
    });
}
