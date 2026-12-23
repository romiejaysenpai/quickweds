import { expect, test, type Locator, type Page } from '@playwright/test';

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

// Use the browser's gesture recognizer so native scrolling can cancel a pointer.
async function touch(page: Page, target: Locator) {
    const client = await page.context().newCDPSession(page);
    await target.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    // A cancelled pull springs back. Wait for the grip to settle before measuring it.
    await target.click({ trial: true });
    const box = (await target.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const send = (type: 'touchStart' | 'touchMove' | 'touchCancel' | 'touchEnd', up = 0, right = 0) =>
        client.send('Input.dispatchTouchEvent', {
            type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : [{ x: x + right, y: y - up }],
        });
    await send('touchStart');
    return {
        move: (up: number, right = 0) => send('touchMove', up, right),
        end: async (cancel = false) => {
            await send(cancel ? 'touchCancel' : 'touchEnd');
            await client.detach();
        },
    };
}

async function portal(page: Page, options: { roll?: boolean; limit?: number; failFirst?: boolean; hold?: Promise<void> } = {}) {
    const uploads: string[] = [];
    const wall = { wallActive: true, wallVersion: 'active-wall' };
    await page.route('**/api/public/photos/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname.endsWith('/validate-code')) {
            return route.fulfill({ json: { remainingUploads: options.limit ?? 3, currentUploads: 0, maxUploads: 3 } });
        }
        if (url.pathname.endsWith('/upload')) {
            const body = request.postDataBuffer()!.toString('latin1');
            uploads.push(body);
            await options.hold;
            if (options.failFirst && uploads.length === 1) return route.fulfill({ status: 503, json: { error: 'Try again' } });
            return route.fulfill({ json: { success: true, wallConsentSaved: body.includes('name="wallConsent"') } });
        }
        if (url.searchParams.has('wall')) return route.fulfill({ json: wall });
        return route.fulfill({ json: {
            wedding: { id: 'test-wedding', bride_name: 'Mia', groom_name: 'Nico' },
            photos: [], ...wall, galleryHidden: !!options.roll,
            settings: { guest_name_required: !!options.roll, disposable_camera_enabled: !!options.roll, allow_anonymous_uploads: !options.roll },
        } });
    });
    await page.goto('/w/test-wedding/photos?code=TABLE');
    await page.locator('input[type=file]').setInputFiles('public/templates/canva-pages/previews/couple-reception.webp');
    return uploads;
}

test('a swipe sends one opted-in photo on release and shares the button safeguards', async ({ page }) => {
    let finish!: () => void;
    const hold = new Promise<void>(resolve => { finish = resolve; });
    const uploads = await portal(page, { hold });
    await page.getByRole('checkbox').check();
    await page.getByPlaceholder(/Write a little note/).fill('From table 5');
    const grip = page.getByText('Swipe up to send');
    await expect(grip).toBeVisible();
    const drag = await touch(page, grip);
    await drag.move(110);
    await expect(page.getByText('Release to send')).toBeVisible();
    expect(uploads).toHaveLength(0);
    await drag.end();
    await expect(page.getByRole('status').filter({ hasText: 'Sending photo' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Remove selected photo' })).toBeDisabled();
    await page.evaluate(() => document.forms[0].requestSubmit());
    finish();
    await expect(page.getByText(/host will review/i)).toBeVisible();
    expect(uploads).toHaveLength(1);
    expect(uploads[0]).toContain('name="wallConsent"');
    expect(uploads[0]).toContain('active-wall');
    expect(uploads[0]).toContain('From table 5');
});

test('a changed sharing code or replacement photo cannot reuse a pending swipe', async ({ page }) => {
    const uploads = await portal(page);
    const grip = page.getByText('Swipe up to send');
    await expect(grip).toBeVisible();
    await page.getByPlaceholder('e.g. A1B2C').fill('X');
    await expect(page.getByText('Enter a valid sharing code below')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send to Couple' })).toBeDisabled();
    await page.getByPlaceholder('e.g. A1B2C').fill('TABLE');
    await page.getByRole('checkbox').check();
    const drag = await touch(page, grip);
    await drag.move(100);
    await expect(page.getByText('Release to send')).toBeVisible();
    await page.locator('input[type=file]').setInputFiles('public/templates/canva-pages/previews/couple-city.webp');
    await drag.end();
    await expect(page.getByRole('checkbox')).not.toBeChecked();
    await expect(grip).toBeVisible();
    expect(uploads).toEqual([]);
});

test('scrolling, sideways movement, short pulls, reversal and touch cancellation never send', async ({ page }) => {
    const uploads = await portal(page);
    const grip = page.getByText('Swipe up to send');
    await expect(grip).toBeInViewport({ ratio: 1 });
    for (const kind of ['short', 'down', 'sideways', 'reverse', 'cancel']) {
        const drag = await touch(page, grip);
        if (kind === 'short') await drag.move(30);
        else if (kind === 'down') await drag.move(-90);
        else if (kind === 'sideways') await drag.move(100, 100);
        else {
            await drag.move(110);
            await expect(page.getByText('Release to send')).toBeVisible();
            if (kind === 'reverse') await drag.move(12);
        }
        await drag.end(kind === 'cancel');
        await expect(grip).toBeVisible();
    }
    // Run native scrolling last so kinetic scrolling can't move the next touch target.
    const scroll = await touch(page, page.getByAltText('Preview', { exact: true }));
    const before = await page.evaluate(() => window.scrollY);
    await scroll.move(100);
    await scroll.end();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
    expect(uploads).toEqual([]);
});

test('a gallery-only swipe keeps the photo after an error and retries the same upload', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const uploads = await portal(page, { failFirst: true });
    page.once('dialog', dialog => dialog.accept());
    for (let i = 1; i <= 2; i++) {
        const grip = page.getByText('Swipe up to send');
        await expect(grip).toBeVisible();
        const drag = await touch(page, grip);
        await drag.move(100);
        await expect(page.getByText('Release to send')).toBeVisible();
        await drag.end();
        await expect.poll(() => uploads.length).toBe(i);
    }
    await expect(page.getByText('Beautiful shot!')).toBeVisible();
    const ids = uploads.map(body => body.match(/name="uploadRequestId"\r\n\r\n([\w-]+)/)?.[1]);
    expect(ids[0]).toBeTruthy();
    expect(ids[0]).toEqual(ids[1]);
    expect(uploads.join('')).not.toContain('name="wallConsent"');
});

test('required name, hidden reveal, edited roll and exhausted codes apply to swipes', async ({ page }) => {
    const uploads = await portal(page, { roll: true });
    await expect(page.getByText('Add your name below to send')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add to Roll' })).toBeDisabled();
    await page.getByPlaceholder('Who are you?').fill('Taylor');
    await page.getByRole('button', { name: 'Soft Film' }).click();
    const drag = await touch(page, page.getByText('Swipe up to add to roll'));
    await drag.move(95);
    await expect(page.getByText('Release to send')).toBeVisible();
    await drag.end();
    await expect(page.getByText('Memory added to the roll!')).toBeVisible();
    expect(uploads[0]).toContain('soft-film');
    expect(uploads[0]).not.toContain('name="wallConsent"');
    await portal(page, { limit: 0 });
    await expect(page.getByText('Photo limit reached')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send to Couple' })).toBeDisabled();
    await expect(page.getByText('Swipe up to send')).toHaveCount(0);
});

test('the guest and host rehearsal accepts a sample swipe without uploading', async ({ page }) => {
    const requests: string[] = [];
    page.on('request', req => { if (req.url().includes('/api/public/photo')) requests.push(req.url()); });
    await page.goto('/live-photo-wall');
    await page.getByRole('button', { name: 'Guest & host' }).click();
    await page.getByRole('checkbox').check();
    const drag = await touch(page, page.getByText('Swipe up to send'));
    await drag.move(105);
    await expect(page.getByText('Release to send')).toBeVisible();
    await drag.end();
    await expect(page.getByRole('button', { name: 'Show on screen' })).toBeEnabled();
    expect(requests).toEqual([]);
});
