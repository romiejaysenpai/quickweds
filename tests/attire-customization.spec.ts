import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';
import { serializeDressCodeValue } from '../src/lib/dress-code';

const colors = ['#657A54', '#A65572', '#6B8EAA', '#C86D51', '#B57EDC', '#D8C5A6'];
for (const width of [320, 1440]) for (const [template, style] of [['classic', 'default'], ['royal', 'royal_v3'], ['envelope-wax-seal', 'reference-01']]) for (const artworkStyle of ['formal', 'filipino', 'modest'] as const) {
    test(`custom attire ${template}/${style}/${artworkStyle} at ${width}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const preference = { attire: 'Our coordinated outfits', color: colors[0], suitColor: '#1D2330', colors, artwork: { style: artworkStyle, dressColors: colors, suitColors: colors, referenceImage: '/templates/elements/attire/attire-filipiniana-base-v1.webp', referenceCaption: 'Our fabric and outfit reference' } };
        await mockWeddingPage(page, template, { template_style: style, dress_code: serializeDressCodeValue({ guests: preference, sponsors: preference, bridesmaids: preference, groomsmen: preference }) });
        const section = page.locator('#attire');
        await section.scrollIntoViewIfNeeded();
        const bridesmaids = section.locator('[data-attire-illustration="bridesmaids"]');
        await bridesmaids.scrollIntoViewIfNeeded();
        await expect(bridesmaids.locator('[data-attire-person]')).toHaveCount(6);
        await expect(bridesmaids.locator('[data-attire-person="2"]')).toHaveCSS('background-color', 'rgb(166, 85, 114)');
        await expect(bridesmaids.locator('[data-attire-person="3"]')).toHaveCSS('background-color', 'rgb(107, 142, 170)');
        await expect(section.locator('[data-attire-reference]')).toHaveCount(4);
        for (const variant of ['sponsors', 'guests', 'bridesmaids', 'groomsmen']) {
            const illustration = section.locator(`[data-attire-illustration="${variant}"]`);
            await illustration.scrollIntoViewIfNeeded();
            await expect.poll(() => illustration.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
            const layers = await illustration.locator('[data-attire-tint]').evaluateAll(async elements => Promise.all(elements.map(async element => {
                const src = getComputedStyle(element).maskImage.match(/url\(["']?(.*?)["']?\)/)?.[1];
                if (!src) return false;
                const image = new Image(); image.src = src;
                try { await image.decode(); return image.naturalWidth > 0; } catch { return false; }
            })));
            expect(layers.every(Boolean)).toBe(true);
            const bounds = await illustration.boundingBox();
            expect(Math.abs(bounds!.width / bounds!.height - 2)).toBeLessThan(.02);
            expect(bounds!.x).toBeGreaterThanOrEqual(-1);
            expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
        if (template === 'classic' && width === 1440) {
            await bridesmaids.scrollIntoViewIfNeeded();
            await expect.poll(() => bridesmaids.evaluate(element => { for (let e: HTMLElement | null = element as HTMLElement; e; e = e.parentElement) if (e.style.opacity && Number(e.style.opacity) < .99) return false; return true; })).toBe(true);
            await bridesmaids.screenshot({ path: `/tmp/qw-custom-${artworkStyle}.png` });
        }
    });
}

test('decoration controls reach shared sections and preserve corner uniqueness', async ({ page }) => {
    await mockWeddingPage(page, 'classic', { accent_style: JSON.stringify({ v: 1, accent: 'olive', size: 130, opacity: 35, placement: 'both-corners' }) });
    const details = page.locator('#details');
    for (const corner of ['corner-top-right', 'corner-bottom-left']) {
        const visible = details.locator(`[data-section-ornament="${corner}"]:visible`);
        await expect(visible).toHaveCount(1);
        await expect(visible).toHaveCSS('scale', '1.3');
        await expect(visible).toHaveCSS('filter', 'opacity(0.35)');
    }
    await mockWeddingPage(page, 'classic', { accent_style: JSON.stringify({ accent: 'olive', size: 100, opacity: 0, placement: 'template' }) });
    await expect(page.locator('#details [data-section-ornament]')).toHaveCount(0);
});
