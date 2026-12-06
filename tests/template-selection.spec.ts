import { expect, test, type Page } from '@playwright/test';

const userId = '11111111-1111-4111-8111-111111111111';
const user = { id: userId, aud: 'authenticated', role: 'authenticated', email: 'template-test@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [{ provider: 'email' }], created_at: '2025-01-01T00:00:00Z' };
const storageKey = `sb-${new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://jioouyzzitvtlpzqqbkz.supabase.co').hostname.split('.')[0]}-auth-token`;
const samplePaths = [
    { path: '/preview/template/classic', template: 'classic', style: null },
    { path: '/preview/cinematic/wisteria', template: 'classic', style: 'cinematic-wisteria' },
    { path: '/preview/canva/azzurra', template: 'garden', style: 'azzurra' },
    { path: '/preview/sofia-sand', template: 'elopement', style: 'sofia-sand' },
];

async function seedSession(page: Page) {
    await page.addInitScript(({ key, account }) => {
        localStorage.setItem(key, JSON.stringify({ access_token: 'fake-access-token', refresh_token: 'fake-refresh-token', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: account }));
    }, { key: storageKey, account: user });
}

async function mockAccount(page: Page) {
    await page.route('**/api/**', async (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path === '/api/auth/check-admin') return route.fulfill({ json: { isAdmin: false } });
        if (path === '/api/account/profile') return route.fulfill({ json: { profile: { user_id: userId, account_type: 'couple', onboarding_completed: true, has_weddings: true } } });
        if (path === '/api/collaborators/shared') return route.fulfill({ json: { sharedWeddings: [] } });
        return route.fulfill({ json: {} });
    });
    await page.route('**/rest/v1/**', (route) => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/user_app_profiles') ? { is_pro: false, payment_status: null } : [] }));
    await page.route('**/auth/v1/**', (route) => route.fulfill({ json: user }));
}

for (const width of [390, 1280]) {
    test(`hero Templates action opens the catalog at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const hero = page.locator('section').filter({ has: page.getByRole('heading', { level: 1 }) }).first();
        const link = hero.getByRole('link', { name: 'Templates', exact: true }).filter({ visible: true });
        await expect(link).toHaveAttribute('href', '/templates');
        await link.click();
        await expect(page).toHaveURL(/\/templates$/);
    });
}

for (const sample of samplePaths) {
    test(`public sample ${sample.path} retains the exact design through login and signup`, async ({ page }, testInfo) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const writes: string[] = [];
        await page.route('**/api/public/**', async (route) => {
            if (route.request().method() !== 'GET') writes.push(route.request().url());
            await route.fulfill({ json: {} });
        });
        await page.goto(sample.path, { waitUntil: 'domcontentloaded' });
        await expect(page.getByRole('banner', { name: 'Sample preview' })).toBeVisible();
        const actions = page.getByRole('complementary', { name: 'Template preview actions' });
        await expect(actions).toBeInViewport();
        await actions.screenshot({ path: testInfo.outputPath('template-preview-actions-mobile.png') });
        const useTemplate = page.getByRole('region', { name: 'Use this template' }).getByRole('link', { name: 'Use Template', exact: true });
        await expect(useTemplate).toHaveAttribute('href', /^\/login\?next=/);
        const next = new URL((await useTemplate.getAttribute('href'))!, 'https://quickweds.test').searchParams.get('next')!;
        const selection = new URL(next, 'https://quickweds.test');
        expect(selection.pathname).toBe('/builder');
        expect(selection.searchParams.get('template')).toBe(sample.template);
        expect(selection.searchParams.get('style')).toBe(sample.style);
        expect(selection.searchParams.get('intent')).toBe('use-template');
        // Exercise the capture boundary without firing any synthetic child's submit handler.
        await expect.poll(() => page.locator('[data-public-template-preview]').evaluate((root) => {
            const form = document.createElement('form');
            root.appendChild(form);
            const event = new Event('submit', { bubbles: true, cancelable: true });
            const prevented = !form.dispatchEvent(event);
            form.remove();
            return prevented;
        })).toBe(true);
        expect(writes).toEqual([]);
        await actions.getByRole('link', { name: 'Use Template', exact: true }).click();
        await expect(page).toHaveURL(/\/login\?next=/);
        const signup = page.getByRole('link', { name: /sign up|create.*account/i }).last();
        await expect.poll(async () => new URL((await signup.getAttribute('href'))!, 'https://quickweds.test').searchParams.get('next')).toBe(next);
        await signup.click();
        await expect(page).toHaveURL(/\/signup\?next=/);
        const login = page.getByRole('link', { name: /log in|login|sign in/i }).last();
        await expect.poll(async () => new URL((await login.getAttribute('href'))!, 'https://quickweds.test').searchParams.get('next')).toBe(next);
    });
}

test('a signed-in couple can use a template without replacing another local draft', async ({ page }) => {
    await seedSession(page);
    await mockAccount(page);
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async (id) => {
        await new Promise<void>((resolve, reject) => {
            const request = indexedDB.open('quickweds-builder-drafts', 1);
            request.onupgradeneeded = () => request.result.createObjectStore('drafts');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                const db = request.result;
                const tx = db.transaction('drafts', 'readwrite');
                tx.objectStore('drafts').put({ formData: { brideName: 'Keep This Draft', template: 'minimal' }, currentStep: 0, updatedAt: new Date().toISOString(), mediaFiles: {}, previews: {} }, `v1:${id}:new`);
                tx.oncomplete = () => { db.close(); resolve(); };
                tx.onerror = () => reject(tx.error);
            };
        });
        sessionStorage.setItem('pending_wedding_data', JSON.stringify({ brideName: 'Unrelated pending data' }));
    }, userId);
    await page.goto('/preview/template/classic', { waitUntil: 'domcontentloaded' });
    const useTemplate = page.getByRole('region', { name: 'Use this template' }).getByRole('link', { name: 'Use Template', exact: true });
    await expect(useTemplate).toHaveAttribute('href', /^\/login\?next=/);
    await useTemplate.click();
    await expect(page).toHaveURL(/\/builder\?.*intent=use-template/);
    await expect(page.locator('#brideName')).toHaveValue('');
    await page.locator('#brideName').fill('New Template Wedding');
    await expect(page.getByRole('status').filter({ hasText: 'Draft saved on this device.' })).toBeVisible();
    const drafts = await page.evaluate(async (id) => new Promise<{ original: string; selected: string }>((resolve, reject) => {
        const request = indexedDB.open('quickweds-builder-drafts', 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('drafts', 'readonly');
            const original = tx.objectStore('drafts').get(`v1:${id}:new`);
            const selected = tx.objectStore('drafts').get(`v1:${id}:selection:classic:default`);
            tx.oncomplete = () => { db.close(); resolve({ original: original.result?.formData.brideName, selected: selected.result?.formData.brideName }); };
        };
    }), userId);
    expect(drafts).toEqual({ original: 'Keep This Draft', selected: 'New Template Wedding' });
});

test('invalid template selections return to the gallery with an explanation', async ({ page }) => {
    await seedSession(page);
    await mockAccount(page);
    await page.goto('/builder?template=not-a-template&intent=use-template', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/templates\?unavailable=1/);
    await expect(page.getByRole('alert').filter({ hasText: 'That template selection' })).toContainText(/unavailable|available/i);
});

test('public preview supplies an account link before JavaScript runs', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    try {
        const page = await context.newPage();
        const response = await page.goto('/preview/template/classic', { waitUntil: 'domcontentloaded' });
        expect(response?.status()).toBe(200);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
        await expect(page.getByRole('region', { name: 'Use this template' }).getByRole('link', { name: 'Use Template' })).toHaveAttribute('href', /^\/login\?next=/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    } finally {
        await context.close();
    }
});

test('email signup confirmation keeps the chosen design in its callback', async ({ page }) => {
    const next = '/builder?template=garden&style=azzurra&intent=use-template';
    let callback = '';
    await page.route('**/api/auth/rate-limit', (route) => route.fulfill({ json: { success: true } }));
    await page.route('**/api/admin/notify-signup', (route) => route.fulfill({ json: { success: true } }));
    await page.route('**/auth/v1/signup**', async (route) => {
        callback = new URL(route.request().url()).searchParams.get('redirect_to') || '';
        await route.fulfill({ json: { ...user, created_at: new Date().toISOString(), email_confirmed_at: undefined, confirmed_at: undefined } });
    });
    await page.goto(`/signup?next=${encodeURIComponent(next)}`);
    await page.locator('#signup-name').fill('Template Test');
    await page.locator('#signup-email').fill(user.email);
    await page.locator('#signup-password').fill('TestPassword123!');
    await page.getByRole('button', { name: /^Sign Up$/ }).click();
    await expect(page.getByText(/Please check your email inbox to confirm/i)).toBeVisible();
    expect(new URL(callback).pathname).toBe('/auth/callback');
    expect(new URL(callback).searchParams.get('next')).toBe(next);
});
