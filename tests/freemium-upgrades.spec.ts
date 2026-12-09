import { test, expect } from '@playwright/test';
for (const width of [390, 1280]) {
    test(`Pro preview is accessible, dismissible and works after offline transition at ${width}px`, async ({ page, context }) => {
        await page.setViewportSize({ width, height: 844 });
        const userId = '11111111-1111-4111-8111-111111111111';
        const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'preview@example.test', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [{ provider: 'email' }], created_at: '2025-01-01T00:00:00Z' };
        const storageKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0]}-auth-token`;
        await page.addInitScript(({ key, account }) => localStorage.setItem(key, JSON.stringify({ access_token: 'fake-access-token', refresh_token: 'fake-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: account })), { key: storageKey, account: user });
        const events: string[] = [];
        let checkouts = 0;
        await page.route('**/api/**', async route => {
            const url = new URL(route.request().url());
            if (url.pathname === '/api/pricing') return route.fulfill({ json: { currency: 'PHP', amountMinor: 85000, baseAmountMinor: 85000, expiresAt: Date.now() + 900000, token: 'synthetic-quote', fallback: false } });
            if (url.pathname === '/api/auth/check-admin') return route.fulfill({ json: { isAdmin: false } });
            if (url.pathname === '/api/account/profile') return route.fulfill({ json: { profile: { user_id: userId, account_type: 'couple', onboarding_completed: true, is_pro: false }, usageSummary: { is_account_pro: false, active_weddings_count: 0, weddings: [] } } });
            if (url.pathname === '/api/monetization/events') { events.push(route.request().postDataJSON().eventType); return route.fulfill({ json: { success: true } }); }
            if (url.pathname === '/api/stripe/checkout') { checkouts++; return route.fulfill({ status: 400, json: { error: 'Checkout disabled in isolated test.' } }); }
            return route.fulfill({ json: {} });
        });
        await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }));
        await page.route('**/auth/v1/**', route => route.fulfill({ json: user }));
        await page.goto('/profile');
        const open = page.getByRole('button', { name: /Upgrade Account to Pro for/ });
        await open.click();
        const modal = page.getByRole('dialog');
        await expect(modal).toBeVisible();
        await modal.getByRole('button', { name: 'Preview Pro before upgrading' }).click();
        await expect(modal.getByLabel('Pro feature sample')).toBeVisible();
        await expect.poll(() => events.filter(value => value === 'upgrade_impression').length).toBe(1);
        await expect.poll(() => events.includes('premium_preview')).toBe(true);
        expect(checkouts).toBe(0);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        if (width === 390) await page.screenshot({ path: '/tmp/quickweds-pro-preview-mobile.png' });
        await context.setOffline(true);
        await modal.getByRole('button', { name: 'Close sample preview' }).click();
        await expect(modal.getByLabel('Pro feature sample')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(modal).toHaveCount(0);
        await expect(open).toBeFocused();
        await context.setOffline(false);
    });
}
