import { expect, test } from '@playwright/test';

const user = {
    id: '11111111-1111-4111-8111-111111111111',
    aud: 'authenticated', role: 'authenticated', email: 'auth-test@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {}, identities: [], created_at: '2025-01-01T00:00:00Z',
};
const storageKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0]}-auth-token`;

const explicitTemplateNext = '/builder?template=classic&style=cinematic-wisteria&intent=use-template';
const invalidTemplateNext = '/builder?template=missing-template&intent=use-template';

const scenarios = [
    { name: 'admin with an existing wedding also lands on dashboard', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: true, admin: true, expected: '/dashboard' },
    { name: 'admin without weddings retains the requested destination', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: false, admin: true, expected: '/builder' },
    { name: 'existing wedding overrides builder next', query: 'next=%2Fbuilder', next: '/builder', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'existing wedding overrides legacy builder returnTo', query: 'returnTo=builder', next: '/builder', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'existing wedding overrides a wedding deep link', query: 'next=%2Fdashboard%2Fwedding-1%2Fplanner', next: '/dashboard/wedding-1/planner', role: 'couple', weddings: true, expected: '/dashboard' },
    { name: 'legacy wedding owner skips account selection', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: true, expected: '/dashboard' },
    { name: 'first-time user still enters onboarding', query: 'next=%2Fbuilder', next: '/builder', role: null, weddings: false, expected: '/onboarding/account-type' },
    { name: 'couple without weddings can continue building', query: 'next=%2Fbuilder', next: '/builder', role: 'couple', weddings: false, expected: '/builder' },
    { name: 'explicit template selection opens a new builder for returning couples', query: `next=${encodeURIComponent(explicitTemplateNext)}`, next: explicitTemplateNext, role: 'couple', weddings: true, expected: '/builder' },
    { name: 'explicit template selection preserves legacy wedding owner behavior', query: `next=${encodeURIComponent(explicitTemplateNext)}`, next: explicitTemplateNext, role: null, weddings: true, expected: '/builder' },
    { name: 'explicit template selection stays with new users through onboarding', query: `next=${encodeURIComponent(explicitTemplateNext)}`, next: explicitTemplateNext, role: null, weddings: false, expected: '/onboarding/account-type' },
    { name: 'explicit template selection respects supplier role', query: `next=${encodeURIComponent(explicitTemplateNext)}`, next: explicitTemplateNext, role: 'supplier', weddings: false, expected: '/supplier/dashboard' },
    { name: 'invalid explicit selection returns to the gallery', query: `next=${encodeURIComponent(invalidTemplateNext)}`, next: invalidTemplateNext, role: 'couple', weddings: true, expected: '/templates' },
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
                if (scenario.next === explicitTemplateNext && scenario.expected === '/builder') {
                    expect(new URL(page.url()).search).toBe(new URL(explicitTemplateNext, 'https://test.invalid').search);
                }
                if (scenario.next === explicitTemplateNext && scenario.expected === '/onboarding/account-type') {
                    expect(new URL(page.url()).searchParams.get('next')).toBe(explicitTemplateNext);
                }
                if (scenario.next === invalidTemplateNext) {
                    expect(new URL(page.url()).searchParams.get('unavailable')).toBe('1');
                }
                if (scenario.expected === '/dashboard') {
                    await expect(page.getByRole('heading', { name: 'Taylor & Alex', exact: true })).toBeVisible();
                    await expect(page).toHaveURL(/\/dashboard$/);
                }
            });
        }
    });
}

test('auth pages preserve the selected design in sign-up/sign-in links without showing the banner on login', async ({ page }) => {
    await page.goto(`/login?next=${encodeURIComponent(explicitTemplateNext)}`);
    await expect(page.getByLabel('Selected wedding design')).toHaveCount(0);
    const signupLink = page.getByRole('link', { name: 'Sign Up', exact: true });
    await expect(signupLink).toHaveAttribute('href', `/signup?next=${encodeURIComponent(explicitTemplateNext)}`);
    await signupLink.click();
    await expect(page.getByLabel('Selected wedding design')).toContainText('Wisteria');
    await expect(page.getByRole('link', { name: 'Log In', exact: true })).toHaveAttribute('href', `/login?next=${encodeURIComponent(explicitTemplateNext)}`);
});

for (const scenario of [
    { name: 'returning couple', role: 'couple', weddings: true, expected: '/builder' },
    { name: 'legacy wedding owner', role: null, weddings: true, expected: '/builder' },
    { name: 'supplier', role: 'supplier', weddings: false, expected: '/supplier/dashboard' },
    { name: 'new account', role: null, weddings: false, expected: '/onboarding/account-type' },
] as const) {
    test(`signed-in ${scenario.name} resumes an explicit selection from a native login link`, async ({ page }) => {
        const session = {
            access_token: 'fake-access-token', refresh_token: 'fake-refresh-token',
            token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user,
        };
        await page.addInitScript(({ key, value }) => {
            localStorage.setItem(key, JSON.stringify(value));
        }, { key: storageKey, value: session });
        await page.route('**/auth/v1/**', route => route.fulfill({ json: user }));
        await page.route('**/api/**', route => {
            const endpoint = new URL(route.request().url()).pathname;
            if (endpoint === '/api/auth/check-admin') return route.fulfill({ json: { isAdmin: false } });
            if (endpoint === '/api/account/profile') return route.fulfill({ json: { profile: {
                user_id: user.id, account_type: scenario.role, onboarding_completed: Boolean(scenario.role), has_weddings: scenario.weddings,
            } } });
            return route.fulfill({ json: {} });
        });
        await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
        await page.goto(`/login?next=${encodeURIComponent(explicitTemplateNext)}`);
        await expect.poll(() => new URL(page.url()).pathname).toBe(scenario.expected);
        if (scenario.expected === '/builder') {
            expect(new URL(page.url()).search).toBe(new URL(explicitTemplateNext, 'https://test.invalid').search);
        }
        if (scenario.expected === '/onboarding/account-type') {
            expect(new URL(page.url()).searchParams.get('next')).toBe(explicitTemplateNext);
        }
    });
}

for (const valid of [true, false]) {
    test(`OAuth code exchange ${valid ? 'creates a fresh session' : 'rejects a stale session after failure'}`, async ({ page }) => {
        const session = { access_token: 'synthetic-fresh', refresh_token: 'synthetic-refresh', expires_in: 3600,
            expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user };
        await page.addInitScript(({ key, valid, session }) => {
            if (location.pathname !== '/auth/callback') return;
            localStorage.setItem(key + '-code-verifier', JSON.stringify('synthetic-verifier'));
            if (!valid) localStorage.setItem(key, JSON.stringify({ ...session, access_token: 'synthetic-old' }));
        }, { key: storageKey, valid, session });
        const exchanges: string[] = [];
        const profiles: string[] = [];
        await page.route('**/auth/v1/**', async route => {
            const req = route.request();
            if (new URL(req.url()).pathname.endsWith('/token')) {
                exchanges.push(req.postDataJSON().auth_code);
                return valid ? route.fulfill({ json: session }) : route.fulfill({ status: 400, json: { message: 'Expired auth code' } });
            }
            return route.fulfill({ json: user });
        });
        await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
        await page.route('**/api/**', route => {
            if (route.request().url().includes('/api/account/profile')) profiles.push(route.request().headers().authorization);
            return route.fulfill({ json: { profile: { user_id: user.id, account_type: 'couple', onboarding_completed: true }, isAdmin: false } });
        });
        await page.goto('/auth/callback?code=synthetic-authorization');
        if (valid) {
            await expect(page).toHaveURL(/\/dashboard$/);
            expect(profiles).toContain('Bearer synthetic-fresh');
        } else {
            await expect(page).toHaveURL(/\/login\?error=oauth-session-missing/);
            expect(profiles).not.toContain('Bearer synthetic-old');
        }
        expect(exchanges).toEqual(['synthetic-authorization']);
    });
}
