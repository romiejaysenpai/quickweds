import { expect, test } from '@playwright/test';

test('only the public rehearsal and guide are advertised in the sitemap', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname);
    expect(paths.filter(path => path.includes('live-photo-wall')).sort()).toEqual(['/live-photo-wall', '/user-guide/live-photo-wall']);
});

for (const width of [375, 1366]) {
    test(`homepage previews real designs and links to rehearsal and setup at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 850 });
        const errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        const privateCalls: string[] = [];
        page.on('request', request => {
            if (/\/api\/(photos\/wall|public\/photo-wall|wedding-day\/settings)/.test(request.url())) privateCalls.push(request.url());
        });
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const section = page.locator('#live-photo-wall');
        await section.scrollIntoViewIfNeeded();
        await expect(section.getByRole('heading', { name: 'Live Photo Wall' })).toBeVisible();
        await expect(section).toContainText('Planner Pro');
        await expect(section.locator('[data-theme-wall="rose"]')).toBeVisible();
        await expect.poll(() => section.locator('img').evaluateAll(images =>
            images.length > 0 && images.every(image => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
        for (const [name, layout] of [['Ocean vows', 'arch'], ['In bloom', 'heart'], ['Rose prints', 'scrapbook']]) {
            const button = section.getByRole('button', { name });
            await button.click();
            await expect(button).toHaveAttribute('aria-pressed', 'true');
            await expect(section.locator(`[data-layout="${layout}"]`)).toBeVisible();
        }
        await expect(section.getByRole('link', { name: 'Try the free rehearsal' })).toHaveAttribute('href', '/live-photo-wall');
        await expect(page.locator('#pricing')).toContainText('Live Photo Wall');
        expect(await section.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
        await section.getByRole('link', { name: 'Read the setup guide' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Live Photo Wall Guide' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Open pairing page' })).toHaveAttribute('href', '/live-photo-wall/screen');
        for (const instruction of ['Present on this laptop', 'Share with coordinator', 'Swipe the preview up', 'Approve for gallery', 'Show on screen', 'End wall']) {
            await expect(page.getByRole('listitem').filter({ hasText: instruction }).first()).toBeVisible();
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        await page.getByRole('link', { name: 'Free rehearsal' }).click();
        await expect(page.getByRole('button', { name: 'Guest & host' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Read the setup guide' })).toHaveAttribute('href', '/user-guide/live-photo-wall');
        expect(privateCalls).toEqual([]);
        expect(errors).toEqual([]);
    });
}

test('the guide is searchable and connected to the photo, wedding day and QR guides', async ({ page }) => {
    await page.goto('/tips');
    await page.getByRole('searchbox').fill('live photo wall');
    const guide = page.locator('main a[href="/user-guide/live-photo-wall"]');
    await expect(guide).toBeVisible();
    await guide.click();
    await expect(page.getByRole('navigation', { name: 'Reception setup' })).toBeVisible();
    await page.goto('/user-guide');
    await expect(guide).toHaveCount(2);
    for (const slug of ['photo-sharing', 'event-qr-kit', 'wedding-day-mode', 'qr-codes-sharing']) {
        await page.goto('/user-guide/' + slug);
        await expect(guide).toBeVisible();
    }
});
