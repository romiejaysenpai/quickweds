import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import sharp from 'sharp';
import { qrLabels, screenPath, screenPreset, screens, type ScreenDisplay } from '../src/lib/reception-screen';

test('rehearsal previews all screens, rotates selected wishes, times a game and stays local', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', request => {
        if (/\/api\/(public\/(photo-wall|guest-book)|photos\/wall)/.test(request.url())) requests.push(request.url());
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.clock.install();
    await page.goto('/live-photo-wall');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const frame = page.getByLabel('Reception screen', { exact: true });
    await button('Reception screens').click();
    for (const [label, title, message, qr] of Object.values(screens)) {
        await button(label).click();
        await expect(frame.getByRole('heading')).toHaveText(title);
        await expect(frame).toContainText(message);
        await expect(frame.getByRole('img')).toHaveCount(qr === 'none' ? 0 : 1);
        if (qr !== 'none') await expect(frame).toContainText('Demo QR');
    }
    await button('Wishes wall').click();
    await page.getByRole('checkbox', { name: /Lola Rosa/ }).check();
    await page.getByRole('checkbox', { name: /Andrea/ }).check();
    await expect(frame).toContainText('Lola Rosa');
    await page.clock.fastForward(8100);
    await expect(frame).toContainText('Andrea');
    await button('Clear picks').click();
    await expect(frame).not.toContainText('Andrea');
    await button('Table selfie').click();
    await expect(frame.getByRole('timer')).toHaveText('01:00');
    await button('Play screen preview').click();
    await page.clock.fastForward(62000);
    await expect(frame.getByRole('timer')).toHaveText('Time’s up!');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await button('Back to photos').click();
    await expect(frame.getByRole('timer')).toHaveCount(0);
    expect(requests).toEqual([]);
});

test('projector QR codes decode to wedding-specific pages and disappear when unavailable or paused', async ({ page }) => {
    const id = '11111111-2222-4333-8444-555555555555';
    const frame = { title: 'Mia & Nico', paused: false, photos: [], hearts: 7, screen: null as ScreenDisplay | null };
    await page.route('**/api/public/photo-wall**', route => route.fulfill({ json: frame }));
    const refresh = () => page.evaluate(() => window.dispatchEvent(new Event('online')));
    for (const kind of ['welcome', 'seats', 'photos', 'wishes'] as const) {
        const draft = screenPreset(kind);
        const path = screenPath(draft.qr, id, 'TABLE222', 'token-0123456789');
        frame.screen = { ...draft, endsAt: null, path, wishes: kind === 'wishes' ? [{ guest_name: 'Joy', message: 'All our love' }] : [] };
        if (kind === 'welcome') await page.goto('/live-photo-wall/screen');
        else await refresh();
        const qr = page.getByRole('img', { name: qrLabels[draft.qr] + ' QR code' });
        await expect(qr).toBeVisible({ timeout: 7000 });
        if (kind === 'wishes') await expect(page.getByText(/All our love/)).toBeVisible();
        for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
            await page.setViewportSize(viewport);
            const { data, info } = await sharp(await qr.screenshot()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
            expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data)
                .toBe(new URL(path!, page.url()).href);
        }
    }
    frame.screen!.path = null;
    frame.screen!.wishes = [];
    await refresh();
    await expect(page.getByText('QR code unavailable')).toBeVisible({ timeout: 7000 });
    await expect(page.getByText(/All our love/)).toHaveCount(0);
    frame.paused = true;
    await refresh();
    await expect(page.getByText('Thank you for being here')).toBeVisible({ timeout: 7000 });
    await expect(page.getByText('QR code unavailable')).toHaveCount(0);
});

test('guest QR page submits to the existing public guest book and respects closure', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 790 });
    let closed = false;
    const posts: unknown[] = [];
    await page.route('**/api/public/guest-book**', route => {
        if (route.request().method() === 'GET') {
            expect(new URL(route.request().url()).searchParams.get('reception')).toBe('1');
            return route.fulfill({ json: { entries: [], disabled: closed } });
        }
        posts.push(route.request().postDataJSON());
        return route.fulfill({ json: { entry: { id: '1', guest_name: 'Rose', message: 'Cheers!', created_at: new Date().toISOString() } } });
    });
    await page.goto('/w/template-classic/wishes');
    await expect(page.getByRole('heading', { name: /Amelia Rose/ })).toBeVisible();
    await page.getByLabel('Your name').fill('Rose');
    await page.getByLabel('Your message to the couple').fill('Cheers!');
    await page.getByRole('button', { name: 'Sign the Guest Book' }).click();
    await expect(page.getByText('With heartfelt thanks')).toBeVisible();
    expect(posts).toEqual([{ weddingId: 'template-classic', reception: true, guestName: 'Rose', message: 'Cheers!' }]);
    closed = true;
    await page.reload();
    await expect(page.getByText('The guest book is closed.')).toBeVisible();
    await expect(page.getByText(/Be the first to pen a note/)).toHaveCount(0);
    await expect(page.getByLabel('Your name')).toHaveCount(0);
});
