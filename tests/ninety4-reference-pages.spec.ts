import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import type { CanvaScene } from '../src/lib/canva-scene';
import { mockWeddingPage } from './fixtures/wedding-preview';

const references = CANVA_WEDDING_DESIGNS.flatMap(design => {
    if (design.id === 'sofia-sand') return [];
    const scene: CanvaScene = JSON.parse(readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
    return scene.presentation === 'reference' && design.source.includes('ninety4studio.com/products/') ? [{ design, scene }] : [];
});

for (const width of [390, 1440]) test(`all 14 measured references retain artwork, saved content and working pages at ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    expect(references).toHaveLength(14);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/**', route => route.fulfill({ json: { entries: [] } }));
    for (const { design, scene } of references) await test.step(design.id, async () => {
        await mockWeddingPage(page, design.templateId, {
            template_style: design.id, font_style: design.fontStyle, motif_color: design.accent,
            bride_name: 'Alexandria-Celestina', groom_name: 'Christopher-Antonio',
            contact_person: 'Our wedding coordinator', couple_email: 'private-notifications@example.test',
        });
        for (const definition of scene.variants[width < 640 ? 'mobile' : 'desktop']) {
            if (!definition.sections.some(region => region.kind === 'scene')) continue;
            const hash = definition.view === 'details' ? '#page-details' : definition.view === 'rsvp' ? '#page-rsvp' : `#${definition.view}`;
            await page.evaluate(hash => { location.hash = hash; }, hash);
            const canvasPage = page.locator(`[data-canva-page="${definition.view}"]`).filter({ has: page.locator('[data-canva-region="scene"]') });
            await expect(canvasPage).toBeVisible();
            await page.evaluate(() => document.fonts.ready);
            await expect(canvasPage).not.toContainText(/\bNick\b|\bKelly\b|\bJoey\b|\bMickey\b|Amsterdam|private-notifications@example/);
            const regions = canvasPage.locator('[data-canva-region="scene"]');
            expect(await regions.count()).toBe(definition.sections.filter(region => region.kind === 'scene').length);
            if (definition.view === 'invitation') await expect(regions.first()).toContainText('Alexandria-Celestina');
            for (const region of await regions.all()) {
                await region.scrollIntoViewIfNeeded();
                expect(await region.locator('img').evaluateAll(async images => {
                    await Promise.all(images.map(async image => { (image as HTMLImageElement).loading = 'eager'; await (image as HTMLImageElement).decode(); }));
                    return images.every(image => (image as HTMLImageElement).naturalWidth > 0);
                })).toBe(true);
            }
            for (const name of await canvasPage.locator('[data-canva-text="brideFirst"], [data-canva-text="groomFirst"], [data-canva-text="firstNames"]').all()) {
                await name.scrollIntoViewIfNeeded();
                await expect.poll(() => name.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(2);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
        }
        await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
        await expect(page.locator('#attire')).toBeVisible();
        await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
        await expect(page.locator('[data-canva-page="story"]')).toContainText('We met on a rainy afternoon');
        await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
        await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
        expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.id === 'invitation-reveal').length)).toBe(0);
    });
    expect(errors).toEqual([]);
});

test('reference menu supports keyboard navigation and thank-you restrictions', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, 'petal-note', { template_style: 'petal-sage-preppy', font_style: 'Calligraphy' });
    const menu = page.getByRole('button', { name: 'Wedding navigation' });
    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeFocused();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await menu.click();
    await page.getByRole('navigation', { name: 'Primary wedding navigation' }).getByRole('link', { name: 'Details', exact: true }).click();
    await expect(page.locator('[data-canva-page="details"]')).toBeVisible();
    // Both navigation routes expose the saved attire details on this page.
    await expect(page.locator('#attire')).toHaveCount(1);
    await expect(page.locator('#attire')).toBeVisible();
    await menu.click();
    await page.getByRole('navigation', { name: 'Primary wedding navigation' }).getByRole('link', { name: 'RSVP', exact: true }).click();
    await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
    await mockWeddingPage(page, 'petal-note', { template_style: 'petal-sage-preppy', is_thank_you_mode: true, show_photos_in_thank_you_mode: false });
    await expect(page.locator('a[href="#rsvp"], a[href="#page-rsvp"]')).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(0);
});

test('single-page references omit unavailable envelopes and keep old bookmarks usable', async ({ page }) => {
    await page.goto('/templates/canva-style');
    const pearls = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Pearls & Pears · Orchard Romance', exact: true }) });
    await expect(pearls.getByRole('link', { name: 'Envelope', exact: true })).toHaveCount(0);
    await page.goto('/templates');
    await page.getByRole('button', { name: 'Show all 70 Canva-style suites', exact: true }).click();
    const mainPearls = page.locator('article').filter({ has: page.getByRole('heading', { name: 'Pearls & Pears · Orchard Romance', exact: true }) });
    await expect(mainPearls.getByRole('link', { name: 'Envelope', exact: true })).toHaveCount(0);
    await expect(mainPearls.getByText('Envelope Reveal', { exact: true })).toHaveCount(0);
    await mockWeddingPage(page, 'garden', { template_style: 'pearls-and-pears', font_style: 'Calligraphy' });
    await page.evaluate(() => { location.hash = '#envelope'; });
    await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
});

test('masked photo frames keep their reference rotation while animated', async ({ page }) => {
    const { design, scene } = references.find(reference => reference.design.id === 'fine-art-garden')!;
    const photo = scene.variants.desktop.find(definition => definition.view === 'invitation')!.sections.flatMap(region => region.layers).find(layer => layer.maskSrc && layer.clip?.rotate)!;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mockWeddingPage(page, design.templateId, { template_style: design.id, font_style: design.fontStyle, motif_color: design.accent });
    await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
    const frame = page.locator('[data-canva-page="invitation"] [data-canva-layer][style*="mask-image"]').first();
    await frame.scrollIntoViewIfNeeded();
    await expect(frame).toHaveCSS('mask-image', /ninety4-artwork/);
    await expect.poll(() => frame.evaluate(node => {
        const matrix = new DOMMatrix(getComputedStyle(node).transform);
        return Math.atan2(matrix.b, matrix.a) * 180 / Math.PI;
    })).toBeCloseTo(photo.clip!.rotate!, 1);
});
