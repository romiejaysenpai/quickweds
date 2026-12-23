import { expect, test, type Page } from '@playwright/test';
import { defaultWallDesign } from '../src/lib/photo-wall';
import type { SavedScreen } from '../src/lib/reception-screen';
import { layoutWeddingId, mockPlannerLayout } from './fixtures/planner-layout';

const hostPath = `/dashboard/${layoutWeddingId}/live-photo-wall`;
const id = '33333333-3333-4333-8333-333333333333';
const photoId = '44444444-4444-4444-8444-444444444444';

async function mockWall(page: Page) {
    await mockPlannerLayout(page);
    const state = {
        hasPro: true, plannerOnly: false, galleryHidden: false, uploadsEnabled: true,
        website: { name: 'Garden', motif: '#1a4327', accent: '#1a4327', ink: '#110300', paper: '#fff8f4',
            font: 'Traditional', titleFont: 'var(--font-serif)' },
        title: 'Alex & Sam', uploadCode: 'TABLE123', running: false, forbidden: false, failDesign: false,
        seatToken: 'seats', wishesEnabled: true,
        wall: { id, screen: null as SavedScreen | null, paused: false, inviting: false, featuredId: null as string | null, paired: false, pairingExpiresAt: null as string | null, expiresAt: '2028-12-01T20:00:00Z', design: { ...defaultWallDesign }, hearts: 4 },
        photo: {
            id: photoId, status: 'pending', selected: false, url: '/templates/canva-pages/previews/couple-reception.webp',
            caption: 'Our favorite moment', uploader_name: 'Guest',
        },
    };
    const calls: string[] = [];
    await page.route('**/api/photos/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (!['/api/photos/moderate', '/api/photos/wall'].includes(url.pathname)) return route.fallback();
        if (!request.headers().authorization) return route.fulfill({ status: 401, json: { error: 'Sign in required' } });
        if (state.forbidden) return route.fulfill({ status: 403, json: { error: 'Manager access required' } });
        if (request.method() === 'GET') {
            expect(url.searchParams.get('weddingId')).toBe(layoutWeddingId);
            return route.fulfill({ json: { ...state, wall: state.running ? state.wall : null, photos: state.running ? [state.photo] : [] } });
        }
        const body = request.postDataJSON();
        const moderate = body.action === 'approve' || body.action === 'reject';
        expect(url.pathname).toBe(moderate ? '/api/photos/moderate' : '/api/photos/wall');
        expect(body.weddingId).toBe(layoutWeddingId);
        if (!moderate && body.action !== 'start') expect(body.wallId).toBe(id);
        if (['approve', 'show', 'feature', 'remove'].includes(body.action)) expect(body.photoId).toBe(photoId);
        calls.push(body.action);
        switch (body.action) {
            case 'start': state.running = true; break;
            case 'screen':
                expect(body.uploadCode).toBe(body.screen.qr === 'photos' ? state.uploadCode : undefined);
                state.wall.screen = { ...body.screen,
                    endsAt: body.screen.seconds ? new Date(Date.now() + body.screen.seconds * 1000).toISOString() : null };
                break;
            case 'slideshow': state.wall.screen = null; break;
            case 'invite':
                expect(body.uploadCode).toBe(state.uploadCode);
                state.wall.inviting = true;
                break;
            case 'hideQr': state.wall.inviting = false; break;
            case 'design':
                if (state.failDesign) return route.fulfill({ status: 503, json: { error: 'Design could not be saved.' } });
                state.wall.design = body.design;
                break;
            case 'approve': state.photo.status = 'approved'; break;
            case 'show': state.photo.selected = true; break;
            case 'feature': state.wall.featuredId = photoId; break;
            case 'unfeature': state.wall.featuredId = null; break;
            case 'remove': state.photo.selected = false; break;
            case 'pause': state.wall.paused = true; break;
            case 'resume': state.wall.paused = false; break;
            case 'end': state.running = false; break;
        }
        if (body.action === 'start' || body.action === 'pair') {
            state.wall.paired = false;
            state.wall.pairingExpiresAt = new Date(Date.now() + 300000).toISOString();
            return route.fulfill({ json: { success: true, pairingCode: body.action === 'start' ? 'WALL2345' : 'STAG6789',
                pairingExpiresAt: state.wall.pairingExpiresAt } });
        }
        return route.fulfill({ json: { success: true } });
    });
    return { state, calls };
}

test('host previews a game, curates guest book entries and returns to photos on a phone', async ({ page }) => {
    const { state, calls } = await mockWall(page);
    state.running = state.wall.paired = true;
    await page.setViewportSize({ width: 390, height: 844 });
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const open = page.getByRole('button', { name: /Reception screens/ });
    const controls = page.getByRole('region', { name: 'Screen controls' });
    const preview = page.getByLabel('Reception screen', { exact: true });
    const entry = { id: '66666666-6666-4666-8666-666666666666', guest_name: 'Tita Anna', message: 'Always keep laughing' };
    await page.route('**/api/public/guest-book**', route => route.fulfill({
        json: { entries: [{ ...entry, message: entry.message + '💗'.repeat(160 - entry.message.length) + 'hidden ending' }] },
    }));
    await page.goto(hostPath);
    await open.click();
    await button('Table selfie').click();
    await page.getByLabel('Screen title').fill('Best group shot');
    await page.getByLabel('Message or game instructions').fill('Make us laugh!');
    await page.getByRole('combobox', { name: 'Countdown' }).selectOption('120');
    await expect(preview).toContainText('Best group shot');
    await expect(preview.getByRole('timer')).toHaveText('02:00');
    await expect(preview.getByRole('img', { name: 'Share a photo QR code' })).toBeVisible();
    expect(calls).toEqual([]);
    await button('Display reception screen').click();
    await expect(controls).toContainText('Table selfie');
    await expect(controls.getByRole('timer')).toHaveText(/02:00|01:5\d/);
    expect(state.wall.screen).toMatchObject({ title: 'Best group shot', seconds: 120, message: 'Make us laugh!' });
    await open.click();
    await button('Wishes wall').click();
    await button('Refresh wishes').click();
    const wish = page.getByRole('checkbox', { name: /Tita Anna/ });
    await expect(wish).not.toBeChecked();
    await expect(preview).not.toContainText(entry.message);
    await wish.check();
    await expect(preview).toContainText(entry.message);
    await expect(preview).not.toContainText('hidden ending');
    await expect(preview).toContainText('💗'.repeat(160 - entry.message.length));
    await button('Display reception screen').click();
    await expect(controls).toContainText('Wishes wall');
    expect(state.wall.screen?.wishIds).toEqual([entry.id]);
    await open.click();
    await expect(wish).toBeChecked();
    await expect(preview).toContainText(entry.message);
    await open.click();
    await button('Back to photos').click();
    await expect(controls).toContainText('Waiting for photos');
    state.uploadsEnabled = false;
    await button('Refresh').click();
    await open.click();
    await button('Photo hunt').click();
    await expect(button('Display reception screen')).toBeDisabled();
    await page.getByRole('combobox', { name: 'Guest QR' }).selectOption('none');
    await expect(button('Display reception screen')).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(calls).toEqual(['screen', 'screen', 'slideshow']);
});

test('coordinator sharing separates the plain URL, one-time link, code and guest QR', async ({ page }) => {
    const { state, calls } = await mockWall(page);
    await page.setViewportSize({ width: 320, height: 800 });
    const clipboard: string[] = [];
    await page.exposeFunction('copySample', (value: string) => clipboard.push(value));
    await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: Reflect.get(window, 'copySample') } });
        Object.defineProperty(navigator, 'share', { value: undefined });
    });
    await page.goto(hostPath);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const plain = new URL('/live-photo-wall/screen', page.url()).href;
    await button('Copy screen link').click();
    await expect(page.getByText(/Screen link copied/)).toBeVisible();
    await button('Start wall').click();
    await button('Copy pairing code').click();
    await button('Share with coordinator').click();
    await button('Copy pairing link').click();
    await button('Copy message').click();
    await expect(page.getByText(/Message copied/)).toBeVisible();
    expect(clipboard.slice(0, 3)).toEqual([plain, 'WALL2345', plain + '#pair=WALL2345']);
    expect(clipboard[3]).toContain(clipboard[2]);
    expect(clipboard.join('')).not.toContain('TABLE123');
    expect(clipboard.join('')).not.toContain(layoutWeddingId);
    await expect(page.getByRole('link', { name: 'Messenger' })).toHaveAttribute('href', 'https://www.messenger.com/');
    await expect(page.getByRole('link', { name: 'WhatsApp' })).toHaveAttribute('href', 'https://web.whatsapp.com/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(calls).toEqual(['start']);
    state.wall.pairingExpiresAt = new Date(Date.now() + 120000).toISOString();
    await button('Refresh').click();
    await expect(button('Copy pairing link')).toHaveCount(0);
    await button('New pairing code').click();
    await expect(page.getByText('STAG6789')).toBeVisible();
    state.wall.paired = true;
    await button('Refresh').click();
    await expect(page.getByText('Screen paired')).toBeVisible();
    await expect(button('Share with coordinator')).toHaveCount(0);
});

test('native coordinator share opens the chooser only on request and expires with the code', async ({ page }) => {
    await mockWall(page);
    const shares: ShareData[] = [];
    await page.exposeFunction('shareSample', (data: ShareData) => shares.push(data));
    await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: Reflect.get(window, 'shareSample') }));
    await page.clock.install();
    await page.goto(hostPath);
    await page.getByRole('button', { name: 'Start wall' }).click();
    await page.getByRole('button', { name: 'Share with coordinator' }).click();
    expect(shares).toEqual([]);
    await page.getByRole('button', { name: /Share via Messenger/ }).click();
    await expect.poll(() => shares.length).toBe(1);
    expect(shares[0].url).toBe(new URL('/live-photo-wall/screen#pair=WALL2345', page.url()).href);
    expect(shares[0].text).toContain('venue laptop');
    await page.clock.fastForward(301000);
    await expect(page.getByText('WALL2345')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'New pairing code' })).toBeEnabled();
});

test('presenting on this laptop opens a separate paired tab and keeps the dashboard private', async ({ page, context }) => {
    const { state } = await mockWall(page);
    const posts: string[] = [];
    await context.route('**/api/public/photo-wall', route => {
        if (route.request().method() === 'POST') {
            posts.push(route.request().postDataJSON().code);
            state.wall.paired = true;
            return route.fulfill({ json: { success: true } });
        }
        return state.wall.paired ? route.fulfill({ json: { title: state.title, photos: [], hearts: 0, design: defaultWallDesign } })
            : route.fulfill({ status: 401, json: {} });
    });
    await page.goto(hostPath);
    await page.getByRole('button', { name: 'Start wall' }).click();
    const opened = context.waitForEvent('page');
    await page.getByRole('button', { name: 'Present on this laptop' }).click();
    const venue = await opened;
    await expect(venue.getByLabel('Reception screen')).toContainText('Alex & Sam', { timeout: 15000 });
    expect(venue.url()).toBe(new URL('/live-photo-wall/screen', page.url()).href);
    expect(await venue.evaluate(() => window.opener === null)).toBe(true);
    expect(posts).toEqual(['WALL2345']);
    await expect(page).toHaveURL(hostPath);
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.getByText('Screen paired')).toBeVisible();
});

for (const width of [320, 1280]) {
    test(`host reviews gallery approval and projection separately at ${width}px`, async ({ page }) => {
        const { state, calls } = await mockWall(page);
        await page.setViewportSize({ width, height: 880 });
        await page.goto(hostPath);
        const button = (name: string) => page.getByRole('button', { name, exact: true });
        await expect(page.getByRole('link', { name: 'Try rehearsal' })).toHaveAttribute('href', '/live-photo-wall');
        await button('Start wall').click();
        await expect(page.getByText('WALL2345')).toBeVisible();
        await expect(page.getByText(/Our favorite moment/)).toBeVisible();
        await expect(button('Show on screen')).toHaveCount(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
        state.wall.paired = true;
        // WebKit defers the thumbnail until the host scrolls to the review queue.
        await button('Enlarge guest photo').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        await button('Enlarge guest photo').click();
        await expect(page.getByRole('dialog', { name: 'Full photo preview' })).toBeVisible();
        await page.keyboard.press('Escape');
        await button('Approve for gallery').click();
        await expect(button('Show on screen')).toBeEnabled();
        await expect(page.getByText('WALL2345')).toHaveCount(0);
        expect(calls).toEqual(['start', 'approve']);
        await button('Show on screen').click();
        await button('Show guest QR on screen for 1 min').click();
        await button('Hide guest QR').click();
        await button('Feature photo').click();
        await expect(page.getByRole('region', { name: 'Screen controls' })).toContainText('Couple’s pick');
        await button('Pause wall').click();
        await button('Resume wall').click();
        await expect(button('Pause wall')).toBeVisible();
        await button('Return to slideshow').click();
        await expect(button('Feature photo')).toBeVisible();
        await button('Remove from wall').click();
        await expect(button('Show on screen')).toBeVisible();
        page.once('dialog', dialog => dialog.accept());
        await button('End wall').click();
        await expect(button('Start wall')).toBeVisible();
        expect(calls).toEqual(['start', 'approve', 'show', 'invite', 'hideQr', 'feature', 'pause', 'resume', 'unfeature', 'remove', 'end']);
        expect(state.photo.status).toBe('approved');
    });
}

test('the wedding dashboard links to the wall and QR Kit uses the active guest link', async ({ page }) => {
    await mockPlannerLayout(page);
    await page.goto(`/dashboard/${layoutWeddingId}/wedding-day`);
    await expect(page.getByRole('link', { name: /Live Photo Wall/ })).toHaveAttribute('href', hostPath);
    const wedding = { id: layoutWeddingId, wallUploadCode: 'TABLE123', photo_upload_enabled: true, public_seat_finder_token: 'SEAT123' };
    await page.route('**/api/wedding-day/settings?**', route => route.fulfill({ json: { wedding } }));
    await page.goto(`/dashboard/${layoutWeddingId}/qr-kit`);
    await expect(page.getByText(`/w/${layoutWeddingId}/photos?code=TABLE123`)).toBeVisible();
    await expect(page.getByText('Live wall guest upload. This QR includes the sharing code.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open Live Photo Wall' })).toHaveAttribute('href', hostPath);
    await expect(page.getByText(/seat-finder\?token=SEAT123/)).toBeVisible();
    wedding.photo_upload_enabled = false;
    wedding.public_seat_finder_token = '';
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(page.getByText('Photo uploads are off.', { exact: false })).toBeVisible();
    await expect(page.getByText(/TABLE123|SEAT123/)).toHaveCount(0);
    await expect(page.locator('article').filter({ hasText: /Photo Upload|Seat Finder/ })).toHaveCount(0);
    wedding.photo_upload_enabled = true;
    wedding.wallUploadCode = 'TABLE456';
    await page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByText(`/w/${layoutWeddingId}/photos?code=TABLE456`)).toBeVisible();
});

test('failed Wedding Day changes leave the saved upload setting visible', async ({ page }) => {
    await mockPlannerLayout(page);
    await page.route('**/api/wedding-day/settings', route => route.fulfill({ status: 503, json: { error: 'Could not save uploads.' } }));
    await page.goto(`/dashboard/${layoutWeddingId}/wedding-day`);
    const uploads = page.getByRole('switch', { name: 'Photo Uploads' });
    await expect(uploads).toBeChecked();
    await uploads.click();
    await expect(page.getByText('Could not save uploads.')).toBeVisible();
    await expect(uploads).toBeChecked();
});

test('host permissions, scheduled reveal and manager revocation restrict projection', async ({ page }) => {
    const { state, calls } = await mockWall(page);
    state.hasPro = false;
    await page.goto(hostPath);
    const refresh = () => page.getByRole('button', { name: 'Refresh', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Unlock with Planner Pro' })).toBeVisible();
    state.running = true;
    state.photo.status = 'approved';
    state.galleryHidden = true;
    await refresh();
    await expect(page.getByRole('button', { name: 'Show on screen' })).toBeDisabled();
    await expect(page.getByRole('button', { name: /Wall studio/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Pause wall' }).click();
    await expect(page.getByRole('button', { name: 'Resume wall' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'End wall' })).toBeEnabled();
    state.forbidden = true;
    await refresh();
    await expect(page.getByText('Manager access required')).toBeVisible();
    await expect(page.getByText(/Our favorite moment/)).toHaveCount(0);
    expect(calls).toEqual(['pause']);
});

test('host previews a design, retains edits across refresh and can pause after a failed save', async ({ page }) => {
    const { state, calls } = await mockWall(page);
    state.running = true;
    state.wall.paired = true;
    await page.setViewportSize({ width: 320, height: 880 });
    await page.goto(hostPath);
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await expect(page.getByRole('region', { name: 'Screen controls' })).toContainText('4 hearts');
    const studio = page.getByRole('button', { name: /Wall studio/ });
    await expect(studio).toHaveAttribute('aria-expanded', 'false');
    await studio.click();
    await expect(page.getByText(/Sample photos never appear/)).toBeVisible();
    await button('Botanical').click();
    await button('Heart mosaic').click();
    // Keep the duration controls clear of the sticky toolbar in narrow browsers.
    await button('12 sec').evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await button('12 sec').click();
    await expect(button('12 sec')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('combobox', { name: 'Photo challenge' }).selectOption('dance');
    const preview = page.getByLabel('Reception screen');
    await expect(preview).toHaveAttribute('data-theme-wall', 'garden');
    await expect(preview).toHaveAttribute('data-layout', 'heart');
    await expect(preview).toContainText('Show us your best dance moves');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(calls).toEqual([]);

    state.wall.hearts = 5;
    await button('Refresh').click();
    await expect(page.getByRole('region', { name: 'Screen controls' })).toContainText('5 hearts');
    await expect(button('12 sec')).toHaveAttribute('aria-pressed', 'true');
    state.failDesign = true;
    await button('Apply to screen').click();
    await expect(page.getByRole('region', { name: 'Screen controls' }).getByRole('alert')).toContainText('Design could not be saved.');
    await button('Pause wall').click();
    await expect(button('Resume wall')).toBeEnabled();
    state.failDesign = false;
    await button('Apply to screen').click();
    await expect(button('Discard edits')).toHaveCount(0);
    expect(state.wall.design).toEqual({ ...defaultWallDesign, theme: 'garden', layout: 'heart', seconds: 12, prompt: 'dance' });
    expect(calls).toEqual(['design', 'pause', 'design']);

    await button('Starlight').click();
    state.wall.design.theme = 'pearl';
    await button('Refresh').click();
    await expect(button('Replace design')).toBeVisible();
    await expect(preview).toHaveAttribute('data-theme-wall', 'midnight');
    await button('Discard edits').click();
    await expect(preview).toHaveAttribute('data-theme-wall', 'pearl');
});

test('the host can match a saved website and project a continuously flowing photo frame', async ({ page }) => {
    const { state, calls } = await mockWall(page);
    state.running = true;
    state.wall.paired = true;
    await page.goto(hostPath);
    await page.getByRole('button', { name: /Wall studio/ }).click();
    await page.getByRole('button', { name: /Match wedding website/ }).click();
    await page.getByRole('button', { name: 'Scroll down' }).click();
    await page.getByRole('button', { name: 'Continuous' }).click();
    await page.getByRole('button', { name: 'Instagram print' }).click();
    const preview = page.getByLabel('Reception screen');
    await expect(preview).toHaveAttribute('data-theme-wall', 'website');
    await expect(preview).toHaveAttribute('data-frame', 'social');
    expect(calls).toEqual([]);
    await page.getByRole('button', { name: 'Apply to screen' }).click();
    await expect(page.getByRole('button', { name: 'Discard edits' })).toHaveCount(0);
    expect(state.wall.design).toMatchObject({ theme: 'website', motion: 'down', continuous: true, frame: 'social' });
    await page.reload();
    await expect(page.getByRole('button', { name: /Wall studio/ })).toContainText('Scroll down · Continuous');
});
