import { expect, test } from '@playwright/test';
import { TEMPLATE_REVIEW_DESIGNS, makeTemplateReviewWedding } from '../src/lib/template-review';
import { TEMPLATE_DESIGN_FAMILIES, getTemplateDesignFamily } from '../src/lib/template-design';
import { TEMPLATES } from '../src/lib/template-catalog';
import { mockWeddingPage } from './fixtures/wedding-preview';

// Exercise the actual preview renderer, including the FAQ/footer siblings, with
// synthetic content. Review mode resolves entrance/scroll animation immediately.
for (const width of [375, 1440]) {
    test(`section design remains usable across the full catalog at ${width}`, async ({ page }, testInfo) => {
        test.setTimeout(300_000);
        expect(Object.keys(TEMPLATE_DESIGN_FAMILIES).sort()).toEqual(TEMPLATES.map(template => template.id).sort());
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.route('**/api/public/guest-book**', route => route.fulfill({ json: { entries: [] } }));
        await page.route('**/www.google.com/maps**', route => route.fulfill({ body: '', contentType: 'text/html' }));
        await page.goto('/preview?preview=section-design&review=1');
        const first = TEMPLATE_REVIEW_DESIGNS[0];
        await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:section-design', JSON.stringify({
            type: 'UPDATE_PREVIEW', wedding, gallery: wedding.gallery_images, previewRevision: 0,
        })), makeTemplateReviewWedding(first.template, first.style, { photos: true }));
        await page.reload();
        await expect(page.locator('.wedding-template')).toHaveAttribute('data-template', first.template);
        const results = [];
        let revision = 0;
        for (const design of TEMPLATE_REVIEW_DESIGNS) {
            const wedding = {
                ...makeTemplateReviewWedding(design.template, design.style, { photos: true }),
                couple_photo: '/feature-heroes/checklist-couple-hero.png',
                teaser_video: 'http://localhost:3000/demo/quickweds-app-demo.mp4',
                gift_bank: 'Sample bank', gift_account_name: 'Sample couple', gift_account_number: 'Sample account',
                gift_registry_links: JSON.stringify([{ title: 'Sample registry', url: 'https://example.com/registry' }]),
            };
            await page.evaluate(payload => window.postMessage(payload, location.origin), {
                type: 'UPDATE_PREVIEW', wedding, gallery: wedding.gallery_images, previewRevision: ++revision,
            });
            await expect(page.locator('.wedding-template')).toHaveAttribute('data-template', design.template);
            await expect(page.locator('.wedding-template')).toHaveAttribute('data-template-style', design.style);
            await expect(page.locator('#details h2')).toHaveCount(1);
            await expect(page.locator('#rsvp input[type="email"]')).toHaveCount(1);
            await page.evaluate(async () => { await document.fonts.ready; await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))); });
            const measurements = await page.evaluate(() => {
                const root = document.querySelector<HTMLElement>('.wedding-page')!;
                const footer = root.querySelector<HTMLElement>('footer')!;
                return {
                    family: root.dataset.designFamily,
                    overflow: document.documentElement.scrollWidth - innerWidth,
                    footerHeight: Math.round(footer.getBoundingClientRect().height),
                    sections: [...root.querySelectorAll<HTMLElement>('[data-wedding-section]')].map(section => ({
                        id: section.id, width: section.getBoundingClientRect().width,
                        overflow: section.scrollWidth - section.clientWidth,
                    })),
                };
            });
            expect(measurements.family, design.key).toBe(getTemplateDesignFamily(design.template));
            expect(measurements.overflow, design.key).toBeLessThanOrEqual(2);
            expect(measurements.footerHeight, `${design.key}: compact ending`).toBeLessThan(700);
            for (const section of measurements.sections) {
                expect(section.width, `${design.key}/${section.id}`).toBeGreaterThan(0);
                // Corner artwork intentionally extends beyond its clipped section.
                // Check usable section width rather than counting decorative pixels.
                expect(section.width, `${design.key}/${section.id}`).toBeLessThanOrEqual(width + 2);
            }
            await expect(page.locator('#details [data-wedding-divider], #gallery [data-wedding-divider], #gift [data-wedding-divider], #faq [data-wedding-divider]')).toHaveCount(0);
            results.push({ ...design, width, ...measurements });
        }
        await testInfo.attach(`section-design-${width}.json`, { body: JSON.stringify(results, null, 2), contentType: 'application/json' });
    });
}

test('quiet frames preserve explicit card and decoration choices', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 900 });
    await mockWeddingPage(page, 'minimal');
    await expect(page.locator('#details [data-section-ornament="corner-top-right"]')).toBeHidden();
    await expect(page.locator('#details [data-wedding-card]').first()).toHaveCSS('border-radius', '2px');
    await mockWeddingPage(page, 'minimal', { card_style: '' });
    await expect(page.locator('#details [data-wedding-card]').first()).toHaveCSS('border-radius', '2px');
    await mockWeddingPage(page, 'minimal', {
        card_style: 'arch_panel', accent_style: JSON.stringify({ accent: 'olive', placement: 'both-corners', size: 125, opacity: 40 }),
    });
    await expect(page.locator('#details [data-wedding-card]').first()).toHaveCSS('border-radius', '40px 40px 8px 8px');
    for (const corner of ['corner-top-right', 'corner-bottom-left']) {
        const ornament = page.locator(`#details [data-section-ornament="${corner}"]:visible`);
        await expect(ornament).toHaveCount(1);
        await expect(ornament).toHaveCSS('scale', '1.25');
        await expect(ornament).toHaveCSS('filter', 'opacity(0.4)');
    }
});

test('venue grouping keeps both destinations and FAQ/footer actions work', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, 'classic', { reception_venue_name: 'Reception House', reception_venue_address: '456 Reception Road' });
    const qr = page.locator('[data-gift-qr]');
    await expect(qr).toHaveCSS('background-color', 'rgb(255, 255, 255)');
    await expect(qr).toHaveCSS('padding', '16px');
    const ceremony = await page.locator('#venue').boundingBox();
    const reception = await page.locator('#reception-venue').boundingBox();
    expect(Math.abs(ceremony!.y - reception!.y)).toBeLessThan(2);
    expect(reception!.x).toBeGreaterThan(ceremony!.x + ceremony!.width - 2);
    const question = page.locator('#faq details').first();
    await question.locator('summary').click();
    await expect(question).toHaveAttribute('open', '');
    await expect(question.locator('p')).toBeVisible();
    const footer = page.locator('footer');
    await expect(footer.locator('nav button')).toHaveCount(3);
    await footer.getByRole('button', { name: 'Details', exact: true }).click();
    await expect.poll(() => page.locator('#details').evaluate(element => Math.round(element.getBoundingClientRect().top))).toBe(88);
    await page.setViewportSize({ width: 375, height: 900 });
    await expect.poll(() => page.evaluate(() => {
        const ceremony = document.getElementById('venue')!.getBoundingClientRect();
        const reception = document.getElementById('reception-venue')!.getBoundingClientRect();
        return reception.top - ceremony.bottom;
    })).toBeGreaterThanOrEqual(-2);
});
