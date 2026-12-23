import { test, expect } from '@playwright/test';

const image = {
    name: 'memory.png',
    mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lz8nYQAAAABJRU5ErkJggg==', 'base64'),
};

test.use({ viewport: { width: 390, height: 844 } });

for (const allow of [true, false]) {
    test(`guest chooses ${allow ? 'host review' : 'gallery only'} after the screen opens`, async ({ page }) => {
        let submitted = '';
        await page.route('**/api/public/photos/**', async route => {
            const request = route.request();
            const url = new URL(request.url());
            if (url.pathname.endsWith('/validate-code')) {
                return route.fulfill({ json: { remainingUploads: 3, currentUploads: 0, maxUploads: 3 } });
            }
            if (url.pathname.endsWith('/upload')) {
                submitted = request.postDataBuffer()?.toString('latin1') || '';
                return route.fulfill({ json: { success: true, wallConsentSaved: allow } });
            }
            if (url.searchParams.has('wall')) {
                return route.fulfill({ json: { wallActive: true, wallVersion: 'active-version' } });
            }
            return route.fulfill({ json: {
                wedding: { id: 'test-wedding', bride_name: 'Ava', groom_name: 'Noah' },
                photos: [], wallActive: false, galleryHidden: false, settings: { allow_anonymous_uploads: true },
            } });
        });
        await page.goto('/w/test-wedding/photos?code=TABLE');
        const file = page.locator('input[type="file"]');
        await file.setInputFiles(image);
        const consent = page.getByRole('checkbox', { name: /allow this photo on the reception screen/i });
        await expect(consent).toBeVisible();
        await expect(consent).not.toBeChecked();
        await expect(page.getByText(/anyone with the wedding link/i)).toBeVisible();
        await consent.check();
        await file.setInputFiles({ ...image, name: 'second.png' });
        await expect(consent).not.toBeChecked();
        if (allow) await consent.check();
        await page.getByRole('button', { name: 'Send to Couple' }).click();
        await expect(page.getByRole('heading', { name: 'Beautiful shot!' })).toBeVisible();
        expect(submitted.includes('name="wallConsent"')).toBe(allow);
        expect(submitted.includes('active-version')).toBe(allow);
        if (allow) await expect(page.getByText(/host will review/i)).toBeVisible();
    });
}

test('guests can send an anonymous heart, and a paused challenge leaves uploads available', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const wallVersion = 'a'.repeat(64);
    const hearts: unknown[] = [];
    let paused = true;
    await page.route('**/api/public/photos/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.pathname.endsWith('/validate-code')) {
            return route.fulfill({ json: { remainingUploads: 3, currentUploads: 0, maxUploads: 3 } });
        }
        if (url.pathname.endsWith('/heart')) {
            hearts.push(request.postDataJSON());
            return route.fulfill({ json: { success: true } });
        }
        if (url.searchParams.has('wall')) {
            return route.fulfill({ json: { wallActive: true, wallVersion, wallPaused: paused, prompt: paused ? 'none' : 'table' } });
        }
        return route.fulfill({ json: {
            wedding: { id: 'test-wedding', bride_name: 'Ava', groom_name: 'Noah' },
            photos: [], wallActive: true, wallVersion, wallPaused: false, prompt: 'dance',
            galleryHidden: false, settings: { allow_anonymous_uploads: true },
        } });
    });
    await page.goto('/w/test-wedding/photos?code=TABLE');
    await expect(page.getByText('Show us your best dance moves')).toBeVisible();
    await page.getByRole('button', { name: 'Send a heart' }).click();
    await expect(page.getByRole('button', { name: 'Heart sent!' })).toBeDisabled();
    expect(hearts).toEqual([{ code: 'TABLE', weddingId: 'test-wedding', wallVersion }]);
    await page.locator('input[type="file"]').setInputFiles(image);
    await expect(page.getByRole('region', { name: 'Live photo wall' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Send to Couple' })).toBeEnabled();
    await expect(page.getByRole('checkbox', { name: /allow this photo/i })).not.toBeChecked();
    paused = false;
    await page.getByRole('button', { name: 'Check for a new challenge' }).click();
    await expect(page.getByText('Gather your table for a selfie')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /allow this photo/i })).not.toBeChecked();
});
