import { expect, test } from '@playwright/test';
import jsQR from 'jsqr';
import sharp from 'sharp';

test('Pair a screen opens from rehearsal without rendering a script on client navigation', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', message => {
        if (message.type() === 'error' && /script tag while rendering/i.test(message.text())) errors.push(message.text());
    });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/public/photo-wall', route => route.fulfill({ status: 401, json: {} }));
    await page.goto('/live-photo-wall');
    await page.getByRole('button', { name: 'Guest & host' }).click();
    await expect(page.getByRole('button', { name: 'Guest & host' })).toHaveAttribute('aria-pressed', 'true');
    const navigations: string[] = [];
    page.on('request', request => {
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations.push(request.url());
    });
    await page.getByRole('link', { name: 'Pair a screen' }).click();
    await expect(page.getByLabel('Pairing code')).toBeVisible();
    expect(navigations).toEqual([]);
    expect(errors).toEqual([]);
});

test('a pairing link stays out of GET requests, waits for visibility and pairs only once', async ({ page }) => {
    const requests: string[] = [];
    const posts: string[] = [];
    page.on('request', request => { if (request.method() === 'GET') requests.push(request.url()); });
    await page.addInitScript(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    });
    await page.route('**/api/public/photo-wall', route => {
        if (route.request().method() === 'POST') {
            posts.push(route.request().postDataJSON().code);
            return route.fulfill({ json: { success: true } });
        }
        return posts.length ? route.fulfill({ json: { title: 'Alex & Sam', photos: [] } })
            : route.fulfill({ status: 401, json: {} });
    });
    await page.goto('/live-photo-wall/screen?source=venue#pair=WALL2345');
    await expect(page).toHaveURL('/live-photo-wall/screen?source=venue');
    await expect.poll(() => page.evaluate(() => '__quickwedsScreenPair' in window)).toBe(false);
    expect(posts).toEqual([]);
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: false });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByLabel('Reception screen')).toContainText('Alex & Sam');
    expect(posts).toEqual(['WALL2345']);
    expect(requests.join('')).not.toContain('WALL2345');
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('WALL2345');
});

test('an invalid or expired pairing link leaves manual pairing available', async ({ page }) => {
    const posts: string[] = [];
    await page.route('**/api/public/photo-wall', route => {
        if (route.request().method() === 'POST') {
            posts.push(route.request().postDataJSON().code);
            return route.fulfill({ status: 403, json: { error: 'Expired code. Ask for a new code.' } });
        }
        return route.fulfill({ status: 401, json: {} });
    });
    await page.goto('/live-photo-wall/screen#pair=bad');
    await expect(page.locator('form').getByRole('alert')).toContainText('full pairing link');
    expect(posts).toEqual([]);
    await page.evaluate(() => { location.hash = 'pair=WALL2345'; });
    await expect(page.locator('form').getByRole('alert')).toContainText('Expired code');
    await expect(page.getByLabel('Pairing code')).toHaveValue('');
    await expect(page).toHaveURL('/live-photo-wall/screen');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Connect screen' })).toBeVisible();
    expect(posts).toEqual(['WALL2345']);
});

test('a pairing link never automatically takes over a browser with an active display', async ({ page }) => {
    const posts: string[] = [];
    await page.route('**/api/public/photo-wall', route => {
        if (route.request().method() === 'POST') posts.push(route.request().postDataJSON().code);
        return route.fulfill({ json: { title: 'Existing wedding', photos: [] } });
    });
    await page.goto('/live-photo-wall/screen#pair=WALL2345');
    await expect(page.getByText('This browser is already paired')).toBeVisible();
    await expect(page.getByLabel('Reception screen')).toHaveCount(0);
    await page.getByRole('button', { name: 'Return to current screen' }).click();
    await expect(page.getByLabel('Reception screen')).toContainText('Existing wedding');
    expect(posts).toEqual([]);
});

test('rehearsal changes styles, layouts, challenges and applause without sending real photos', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const wallCalls: string[] = [];
    page.on('request', req => { if (req.url().includes('/api/public/photo')) wallCalls.push(req.url()); });
    await page.goto('/live-photo-wall');
    const screen = page.getByLabel('Reception screen');
    await expect(screen.getByRole('heading')).toHaveText('Mia & Nico');
    for (const [label, value] of [['Pearl', 'pearl'], ['35mm film', 'film'], ['Starlight', 'midnight'], ['Confetti', 'pop'], ['Botanical', 'garden'], ['Dusty rose', 'rose']]) {
        await page.getByRole('button', { name: label, exact: true }).click();
        await expect(screen).toHaveAttribute('data-theme-wall', value);
    }
    await page.getByRole('button', { name: 'Heart mosaic' }).click();
    await expect(page.getByRole('img', { name: 'Heart mosaic of guest photos' })).toBeVisible();
    await page.getByRole('combobox').selectOption('toast');
    await expect(screen.getByText('Raise a glass to the couple')).toBeVisible();
    await page.getByRole('button', { name: 'Send a heart' }).click();
    await expect(screen.getByLabel('1 heart')).toBeVisible();
    await page.getByRole('button', { name: 'Guest & host' }).click();
    await page.getByRole('button', { name: 'Send sample' }).click();
    await expect(page.getByRole('button', { name: 'Show on screen' })).toBeDisabled();
    await page.getByRole('button', { name: 'Reset' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Send sample' }).click();
    await page.getByRole('button', { name: 'Show on screen' }).click();
    await page.getByRole('button', { name: 'Feature photo' }).click();
    await expect(screen.getByText('Couple’s pick')).toBeVisible();
    await page.getByRole('button', { name: 'Remove from wall' }).click();
    await expect(screen.locator('img')).toHaveCount(0);
    expect(wallCalls).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a venue pairs once, rotates slides and clears them on pause, outage or revocation', async ({ page }) => {
    test.setTimeout(45000);
    let paired = false;
    const frame = {
        title: 'Sofia & Mateo', paused: false, hearts: 8, expiresAt: new Date(Date.now() + 3600000).toISOString(),
        invite: null as string | null,
        photos: [{ id: 'one', featured: false }, { id: 'two', featured: false }],
        design: { layout: 'spotlight', theme: 'rose', prompt: 'none', seconds: 5 },
    };
    await page.route('**/api/public/photo-wall**', route => {
        const request = route.request();
        if (request.method() === 'POST') {
            paired = request.postDataJSON().code === 'ABCDEFGH';
            return route.fulfill({ status: paired ? 200 : 403, json: paired ? { success: true } : { error: 'Invalid code' } });
        }
        if (!paired) return route.fulfill({ status: 401, json: {} });
        if (request.url().includes('?photo=')) return route.fulfill({ path: 'public/templates/canva-pages/previews/couple-reception.webp' });
        return route.fulfill({ json: frame });
    });
    await page.goto('/live-photo-wall/screen');
    const pair = page.getByRole('button', { name: 'Connect screen' });
    await page.getByLabel('Pairing code').fill('ZZZZZZZZ');
    await pair.click();
    await expect(page.locator('form').getByRole('alert')).toHaveText('Invalid code');
    await page.getByLabel('Pairing code').fill('abcd efgh');
    await pair.click();
    const slide = page.getByLabel('Reception screen').locator('img');
    await expect(slide).toHaveAttribute('src', /photo=one/);
    await expect(slide).toHaveAttribute('src', /photo=two/, { timeout: 9000 });
    frame.photos[0].featured = true;
    await expect(page.getByText('Couple’s pick')).toBeVisible({ timeout: 7000 });
    await expect(slide).toHaveAttribute('src', /photo=one/);
    frame.invite = '/w/sample/photos?code=TABLE';
    const qr = page.getByRole('img', { name: 'Guest photo upload QR code' });
    await expect(qr).toBeVisible({ timeout: 7000 });
    await expect(slide).toHaveCount(0);
    for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        const { data, info } = await sharp(await qr.screenshot()).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
        expect(jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data)
            .toBe(new URL(frame.invite, page.url()).href);
    }
    frame.paused = true;
    await expect(qr).toHaveCount(0, { timeout: 7000 });
    frame.invite = null;
    frame.paused = false;
    frame.photos = [{ id: 'two', featured: false }];
    await expect(slide).toHaveAttribute('src', /photo=two/, { timeout: 7000 });
    await page.context().setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(slide).toHaveCount(0);
    paired = false;
    await page.context().setOffline(false);
    await expect(page.getByRole('button', { name: 'Pair another screen' })).toBeVisible({ timeout: 7000 });
    await expect(slide).toHaveCount(0);
});


test('continuous motion follows every direction, with staggered paper prints and a reduced-motion fallback', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/live-photo-wall');
    const screen = page.getByLabel('Reception screen');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    await button('Instagram print').click();
    await expect(button('Continuous')).toHaveAttribute('aria-pressed', 'true');
    await expect(screen.locator('[data-paper="social"]')).toHaveCount(8);
    await expect(screen.locator('[data-paper="social"] strong').first()).toHaveText('Mia & Nico');
    await button('New photo').click();
    await expect(screen.getByText('Just added')).toBeVisible();
    await button('Pause').click();
    await button('Resume').click();
    for (const [direction, axis, sign] of [
        ['left', 'x', -1], ['right', 'x', 1], ['up', 'y', -1], ['down', 'y', 1],
    ] as const) {
        await button('Scroll ' + direction).click();
        const track = screen.locator('[data-flow="2"]');
        await expect(track).toHaveAttribute('data-scroll', direction);
        const card = track.locator('[data-paper]').nth(1);
        const initial = await card.boundingBox();
        await expect.poll(async () => {
            const moved = await card.boundingBox();
            return ((moved?.[axis] ?? 0) - initial![axis]) * sign;
        }).toBeGreaterThan(2);
        const sizes = await track.locator('[data-paper]').evaluateAll(items => items.map(item => item.clientWidth));
        expect(new Set(sizes).size).toBeGreaterThan(2);
    }
    await button('Pause').click();
    await expect(screen.locator('img')).toHaveCount(0);
    await button('Resume').click();
    await expect(screen.locator('[data-scroll="down"]')).toBeVisible();
    await button('12 sec').click();
    await expect(screen.locator('[data-flow]')).toHaveCount(0);
    await button('Fade').click();
    await expect(screen.locator('[data-scroll]')).toHaveCount(0);
    await button('Continuous').click();
    await expect(screen.locator('[data-scroll="left"]')).toBeVisible();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(screen.locator('[data-scroll]')).toHaveCount(0);
    await expect(screen.locator('img').first()).toBeVisible();
});

test('screen designs and website colors stay inside the preview on small screens', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 845 });
    await page.goto('/live-photo-wall');
    const screen = page.getByLabel('Reception screen');
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    for (const [name, layout] of [['Ocean vows', 'arch'], ['Gilded pair', 'duet'], ['After party', 'grid'], ['The cover', 'cover']]) {
        await button(name).click();
        await expect(screen).toHaveAttribute('data-layout', layout);
    }
    await button('More designs').click();
    await button('Golden hour').click();
    await expect(screen).toHaveAttribute('data-theme-wall', 'sunset');
    await page.getByRole('button', { name: /Try a sample website design/ }).click();
    await expect(screen).toHaveAttribute('data-theme-wall', 'website');
    expect(await screen.evaluate(el => el.style.getPropertyValue('--motif'))).toBe('#54683e');
    await expect(screen.getByRole('heading')).toHaveCSS('font-family', /Vibes|Pinyon/i);
    for (const [name, frame] of [['Taped paper', 'taped'], ['Instant print', 'instant'], ['Original', 'original']]) {
        await button(name).click();
        await expect(screen).toHaveAttribute('data-frame', frame);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('a new selection gets one entrance, removal and a featured moment take priority', async ({ page }) => {
    test.setTimeout(42000);
    const feed = {
        title: 'Ari & Lia', paused: false, hearts: 0,
        photos: [{ id: 'existing', featured: false }],
        design: { theme: 'neon', layout: 'scrapbook', frame: 'social', prompt: 'none', seconds: 5, motion: 'down', continuous: true },
    };
    await page.route('**/api/public/photo-wall**', route => route.request().url().includes('?photo=')
        ? route.fulfill({ path: 'public/templates/canva-pages/previews/couple-city.webp' })
        : route.fulfill({ json: feed }));
    await page.goto('/live-photo-wall/screen');
    const screen = page.getByLabel('Reception screen');
    const entrance = screen.getByAltText('Newest guest photo');
    await expect(screen.locator('img')).toHaveCount(1);
    await expect(entrance).toHaveCount(0);
    feed.photos.unshift({ id: 'recent', featured: false });
    await expect(entrance).toHaveAttribute('src', /photo=recent/, { timeout: 7000 });
    await expect(screen.getByText('Just added')).toBeVisible();
    await expect(entrance).toHaveCount(0, { timeout: 6500 });
    await expect(screen.locator('[data-scroll="down"]')).toBeVisible();
    feed.photos.shift();
    await expect(screen.locator('img')).toHaveCount(1, { timeout: 7000 });
    await expect(entrance).toHaveCount(0);
    feed.photos[0].featured = true;
    feed.photos.unshift({ id: 'held', featured: false });
    await expect(screen.getByText('Couple’s pick')).toBeVisible({ timeout: 7000 });
    await expect(screen.locator('img')).toHaveAttribute('src', /photo=existing/);
    feed.photos[1].featured = false;
    await expect(entrance).toHaveAttribute('src', /photo=held/, { timeout: 7000 });
    feed.paused = true;
    await expect(screen.locator('img')).toHaveCount(0, { timeout: 7000 });
});
