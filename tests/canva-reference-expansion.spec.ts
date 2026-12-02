import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import type { CanvaScene } from '../src/lib/canva-scene';
import { mockWeddingPage } from './fixtures/wedding-preview';

const ids = new Set(['disco-floral', 'secret-garden-postcards', 'enchanted-garden-blue', 'mocha-mousse', 'heirloom-navy', 'coastal-shell-lace', 'burgundy-silver-tray', 'retro-checkered', 'indian-splendor', 'yellow-floral-envelope', 'vintage-ivory-suite', 'dutch-still-life']);
const references = CANVA_WEDDING_DESIGNS.filter(design => ids.has(design.id));

for (const width of [390, 1440]) test(`12 new suites retain their pages, local artwork and editable content at ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    expect(references).toHaveLength(12);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.route('**/api/**', route => route.fulfill({ json: { entries: [] } }));
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const design of references) await test.step(design.id, async () => {
        const scene: CanvaScene = JSON.parse(readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
        await mockWeddingPage(page, design.templateId, {
            template_style: design.id, font_style: design.fontStyle, motif_color: design.accent,
            bride_name: 'Alexandria-Celestina', groom_name: 'Christopher-Antonio',
            venue_name: 'Our Saved Venue', venue_address: 'Our Saved Address',
            couple_email: 'private-notifications@example.test', contact_person: 'Our public coordinator',
        });
        for (const definition of scene.variants[width < 640 ? 'mobile' : 'desktop']) {
            await page.evaluate(view => { location.hash = view === 'details' ? '#page-details' : view === 'rsvp' ? '#page-rsvp' : `#${view}`; }, definition.view);
            const canvas = page.locator(`[data-canva-page="${definition.view}"]`).first();
            await expect(canvas).toBeVisible();
            await expect(canvas).not.toContainText(/\bNick\b|\bKelly\b|Charlotte|William|Elizabeth|George|Jessica|Michael|\bDavid\b|Chloé|Austin|Rohan|Priya|\bClark\b|\bLois\b|\bSara\b|\bDeen\b|private-notifications@example|Canyon Rose|Solara Canyon|Lake Como|Napa Valley|reallygreatsite/);
            await page.evaluate(() => document.fonts.ready);
            for (const region of await canvas.locator('[data-canva-region="scene"]').all()) {
                await region.scrollIntoViewIfNeeded();
                expect(await region.locator('img').evaluateAll(async images => {
                    await Promise.all(images.map(async image => { (image as HTMLImageElement).loading = 'eager'; await (image as HTMLImageElement).decode(); }));
                    return images.every(image => (image as HTMLImageElement).naturalWidth > 0);
                })).toBe(true);
            }
            const links = await canvas.locator('a[href^="#reference-"]').evaluateAll(links => links.map(link => link.getAttribute('href')!.slice(1)));
            for (const id of new Set(links)) expect(await page.locator(`[id="${id}"]`).count(), `${design.id}: ${id}`).toBe(1);
            for (const name of await canvas.locator('[data-canva-text="brideFirst"], [data-canva-text="groomFirst"], [data-canva-text="firstNames"], [data-canva-text="firstNamesBreak"]').all()) {
                await expect.poll(() => name.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(2);
            }
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
        }
        await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
        await expect(page.locator('[data-canva-page="story"]')).toContainText('We met on a rainy afternoon');
        await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
        await expect(page.locator('#attire')).toBeVisible();
        await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
        await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
    });
    expect(errors).toEqual([]);
});

test('source embed slots use the saved wedding instead of sample forms, counters and maps', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, 'heirloom', { template_style: 'vintage-ivory-suite', font_style: 'Calligraphy', wedding_date: '2030-06-20', venue_address: 'Our actual address' });
    await page.evaluate(() => { location.hash = '#invitation'; });
    await expect(page.locator('[data-reference-countdown]')).toBeVisible();
    await expect(page.locator('[data-canva-page="invitation"] iframe[title="Wedding venue map"]')).toHaveAttribute('src', /Our%20actual%20address/);
    await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
    await expect(page.locator('#rsvp')).toHaveCount(1);
    await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
    await expect(page.locator('iframe[src*="canva.site"], iframe[src*="tickcounter"]')).toHaveCount(0);
    await mockWeddingPage(page, 'heirloom', { template_style: 'vintage-ivory-suite', is_thank_you_mode: true });
    await expect(page.locator('#rsvp')).toHaveCount(0);
    await expect(page.locator('[data-reference-countdown]')).toHaveCount(0);
});

test('garden film pauses for reduced motion, hidden pages and off-screen sections', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, 'garden', { template_style: 'secret-garden-postcards', font_style: 'Calligraphy' });
    const video = page.locator('[data-canva-page="invitation"] video[data-canva-video]').first();
    await expect(video).toHaveAttribute('poster', /reference-artwork\/.+\.webp/);
    await video.scrollIntoViewIfNeeded();
    expect(await video.evaluate(node => (node as HTMLVideoElement).paused)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect.poll(() => video.evaluate(node => !(node as HTMLVideoElement).paused)).toBe(true);
    await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).paused)).toBe(true);
    await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
    await video.scrollIntoViewIfNeeded();
    await expect.poll(() => video.evaluate(node => !(node as HTMLVideoElement).paused)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => video.evaluate(node => (node as HTMLVideoElement).paused)).toBe(true);
});

test('new suites appear before the original QuickWeds stationery collection', async ({ page }) => {
    await page.goto('/templates/canva-style');
    await expect(page.locator('article')).toHaveCount(60);
    const headings = await page.locator('article h2, article h3').allTextContents();
    const original = headings.findIndex(heading => heading.includes('Amalfi Limoni'));
    for (const design of references) expect(headings.findIndex(heading => heading === design.name)).toBeLessThan(original);
    for (const id of ['secret-garden-postcards', 'retro-checkered']) {
        const design = references.find(design => design.id === id)!;
        const card = page.locator('article').filter({ has: page.getByRole('heading', { name: design.name, exact: true }) });
        await expect(card.getByRole('link', { name: 'Envelope', exact: true })).toHaveCount(0);
    }
});

test('embedded forms remain read-only in the public sample preview', async ({ page }) => {
    const writes: string[] = [];
    await page.route('**/api/**', route => {
        if (route.request().method() === 'POST') writes.push(route.request().url());
        return route.fulfill({ json: { entries: [] } });
    });
    await page.goto('/preview/canva/disco-floral#rsvp');
    const form = page.locator('#rsvp form');
    await expect(form).toBeVisible();
    await form.evaluate(node => node.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(writes).toEqual([]);
});

test('new suites animate artwork while keeping their embedded forms usable', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 390, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const design of references) {
        await mockWeddingPage(page, design.templateId, { template_style: design.id, font_style: design.fontStyle });
        await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
        const invitation = page.locator('[data-canva-page="invitation"]');
        await expect(invitation).toBeVisible();
        await expect.poll(() => invitation.evaluate(node => node.getAnimations({ subtree: true }).filter(animation => animation.id === 'invitation-reveal').length), { message: design.id }).toBeGreaterThan(0);
        await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
        const email = page.locator('#rsvp input[type="email"]');
        await email.focus();
        await expect(email).toBeFocused();
        await expect.poll(() => email.evaluate(node => {
            for (let parent: Element | null = node; parent; parent = parent.parentElement) if (Number(getComputedStyle(parent).opacity) < .95) return false;
            return true;
        }), { message: `${design.id}: reply fields settle after entrance` }).toBe(true);
    }
});

test('delayed RSVP navigation preserves a field the guest has already focused', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, 'wildflower', { template_style: 'disco-floral', font_style: 'Calligraphy' });
    await page.evaluate(async () => {
        const reply = document.querySelector<HTMLAnchorElement>('footer a[href="#rsvp"]')!;
        reply.click();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        document.querySelector<HTMLInputElement>('#rsvp input[type="email"]')!.focus();
    });
    const email = page.locator('#rsvp input[type="email"]');
    await expect(email).toBeFocused();
    await page.waitForTimeout(200);
    await expect(email).toBeFocused();
});
