import { test, expect } from '@playwright/test';

for (const width of [390, 1280]) {
    test(`localized landing price, currency preference and unavailable-rate fallback at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        const selections: string[] = [];
        await page.route('**/api/pricing**', async route => {
            const currency = new URL(route.request().url()).searchParams.get('currency') || 'JPY';
            selections.push(currency);
            const fallback = currency === 'USD';
            await route.fulfill({ json: {
                currency: fallback ? 'PHP' : currency, amountMinor: currency === 'JPY' ? 2210 : 85000,
                baseAmountMinor: 85000, expiresAt: Date.now() + 900000, token: 'synthetic-quote', fallback,
            } });
        });
        await page.goto('/');
        const selector = page.getByRole('combobox', { name: 'Pro pricing currency' });
        await expect(selector).toHaveValue('JPY');
        await expect(page.getByText('￥2,210', { exact: true })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Rates by ExchangeRate-API' })).toBeVisible();
        await selector.selectOption('PHP');
        await expect(page.getByText('₱850', { exact: true })).toBeVisible();
        await expect.poll(() => page.evaluate(() => localStorage.getItem('quickweds-pro-currency'))).toBe('PHP');
        await page.reload();
        await expect(selector).toHaveValue('PHP');
        await selector.selectOption('USD');
        await expect(page.getByRole('status').filter({ hasText: 'Checkout will charge PHP' })).toBeVisible();
        await expect(selector).toHaveValue('PHP');
        expect(selections).toContain('JPY'); expect(selections).toContain('PHP'); expect(selections).toContain('USD');
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
}

test('modal refreshes expired quote before checkout, submits the selected quote, and blocks unavailable prices', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    let browserNow = Date.now();
    await page.clock.setFixedTime(new Date(browserNow));
    const userId = '11111111-1111-4111-8111-111111111111';
    const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'pricing-test@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [{ provider: 'email' }], created_at: '2025-01-01T00:00:00Z' };
    const storageKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0]}-auth-token`;
    await page.addInitScript(({ key, account }) => {
        localStorage.setItem(key, JSON.stringify({ access_token: 'fake-access-token', refresh_token: 'fake-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: account }));
    }, { key: storageKey, account: user });
    let priceRequests = 0;
    let failPrice = false;
    const checkoutBodies: Record<string, unknown>[] = [];
    const alerts: string[] = [];
    page.on('dialog', async dialog => { alerts.push(dialog.message()); await dialog.dismiss(); });
    await page.route('**/api/**', async route => {
        const url = new URL(route.request().url());
        if (url.pathname === '/api/pricing') {
            priceRequests++;
            if (failPrice) return route.fulfill({ status: 503, json: { error: 'Unavailable' } });
            const currency = url.searchParams.get('currency') || 'JPY';
            return route.fulfill({ json: {
                currency, amountMinor: currency === 'USD' ? 1450 : priceRequests === 1 ? 2210 : 2220,
                baseAmountMinor: 85000, expiresAt: browserNow + 900000,
                token: currency === 'USD' ? 'selected-usd-token' : 'refreshed-jpy-token', fallback: false,
            } });
        }
        if (url.pathname === '/api/stripe/checkout') {
            checkoutBodies.push(route.request().postDataJSON());
            return route.fulfill({ status: 400, json: { error: 'Checkout captured safely for test.' } });
        }
        if (url.pathname === '/api/auth/check-admin') return route.fulfill({ json: { isAdmin: false } });
        if (url.pathname === '/api/account/profile') return route.fulfill({ json: {
            profile: { user_id: userId, account_type: 'couple', onboarding_completed: true, is_pro: false },
            usageSummary: { is_account_pro: false, active_weddings_count: 0, weddings: [] },
        } });
        return route.fulfill({ json: {} });
    });
    await page.route('**/rest/v1/**', route => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/weddings') ? [{ id: 'synthetic-wedding' }] : [] }));
    await page.route('**/auth/v1/**', route => route.fulfill({ json: user }));
    await page.goto('/profile');
    await page.getByRole('button', { name: /Upgrade Account to Pro for/ }).click();
    const modal = page.getByRole('dialog');
    const upgrade = modal.getByRole('button', { name: /Unlock Account Pro for/ });
    await expect(upgrade).toBeEnabled();
    await expect(upgrade).toContainText('￥2,210');
    // Expire an already displayed quote after all modal consumers have mounted.
    // An initially expired response would be refreshed by mounting useProPricing.
    browserNow += 901000;
    await page.clock.setFixedTime(new Date(browserNow));
    failPrice = true;
    await upgrade.click();
    await expect.poll(() => alerts.some(message => message.includes('Unable to refresh the price'))).toBe(true);
    expect(checkoutBodies).toHaveLength(0);
    expect(alerts.some(message => message.includes('price has been refreshed'))).toBe(false);
    await expect(upgrade).toBeDisabled();
    failPrice = false;
    await modal.getByRole('button', { name: 'Retry' }).click();
    await expect(upgrade).toBeEnabled();
    browserNow += 901000;
    await page.clock.setFixedTime(new Date(browserNow));
    await upgrade.click();
    await expect.poll(() => alerts.some(message => message.includes('price has been refreshed'))).toBe(true);
    expect(alerts.find(message => message.includes('price has been refreshed'))).toContain('￥2,220 JPY');
    expect(checkoutBodies).toHaveLength(0);
    await expect(upgrade).toContainText('￥2,220');
    await modal.getByRole('combobox', { name: 'Pro pricing currency' }).selectOption('USD');
    await expect(upgrade).toContainText('$14.5');
    await upgrade.click();
    await expect.poll(() => checkoutBodies.length).toBe(1);
    expect(checkoutBodies[0]).toEqual({ plan: 'account_pro', scope: 'account', priceQuote: 'selected-usd-token', feature: 'pro', source: 'upgrade-modal' });
    failPrice = true;
    await modal.getByRole('combobox', { name: 'Pro pricing currency' }).selectOption('JPY');
    await expect(modal.getByRole('alert')).toBeVisible();
    await expect(upgrade).toBeDisabled();
    await expect(modal.getByRole('button', { name: 'Retry' })).toBeVisible();
    expect(checkoutBodies).toHaveLength(1);
    await page.goto('/');
    const standaloneUpgrade = page.getByRole('button', { name: 'Unlock Planner Pro', exact: true });
    await expect(standaloneUpgrade).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Retry price' })).toBeVisible();
    failPrice = false;
    await page.getByRole('button', { name: 'Retry price' }).click();
    await expect(standaloneUpgrade).toBeEnabled();
});
