import { expect, test } from '@playwright/test';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { mockWeddingPage } from './fixtures/wedding-preview';

for (const width of [390, 1440]) test(`all 48 designs reveal and navigate with motion at ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    for (const design of CANVA_WEDDING_DESIGNS) await test.step(design.name, async () => {
        await mockWeddingPage(page, design.templateId, { template_style: design.id, font_style: design.fontStyle, motif_color: design.accent, logo_shape: 'minimal' });
        const sand = design.id === 'sofia-sand';
        await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
        await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
        const invitation = page.locator(sand ? '[data-sofia-page="home"]' : '[data-canva-page="invitation"]');
        await expect(invitation).toBeVisible();
        await expect.poll(() => invitation.evaluate(node => node.getAnimations({ subtree: true }).filter(a => a.id === 'invitation-reveal').length), { message: design.id }).toBeGreaterThan(0);
        // A visible name must settle naturally; offscreen scenes remain prepared for scrolling.
        const name = invitation.locator(sand ? 'h1' : '[data-canva-text="names"], [data-canva-text="firstNames"], [data-canva-text="bride"], [data-canva-text="brideFirst"]').first();
        await name.scrollIntoViewIfNeeded();
        await expect.poll(() => name.evaluate(node => {
            let current: Element | null = node;
            while (current) {
                const authored = Number((current as HTMLElement).style.opacity || 1);
                if (Number(getComputedStyle(current).opacity) < authored * .95) return false;
                current = current.parentElement;
            }
            return true;
        })).toBe(true);
        await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
        await expect(invitation).toBeHidden();
        expect(await invitation.evaluate(node => node.getAnimations({ subtree: true }).filter(a => a.id === 'invitation-reveal').length)).toBe(0);
        await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
        await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
        await page.locator('#rsvp input[type="email"]').focus();
        expect(await page.locator('#rsvp').evaluate(node => {
            for (let current: Element | null = node; current; current = current.parentElement) {
                if (Number(getComputedStyle(current).opacity) < .95) return false;
            }
            return true;
        })).toBe(true);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    });
    expect(errors).toEqual([]);
});

for (const designId of ['marisol', 'sofia-sand']) test(`${designId} cancels motion when preference changes and reveals sections through footer`, async ({ page }) => {
    const design = CANVA_WEDDING_DESIGNS.find(d => d.id === designId)!;
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mockWeddingPage(page, design.templateId, { template_style: design.id, font_style: design.fontStyle });
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.id === 'invitation-reveal').length)).toBeGreaterThan(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.id === 'invitation-reveal').length)).toBe(0);
    await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
    await expect(page.locator('#attire')).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().filter(a => a.id === 'invitation-reveal').length)).toBe(0);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
    await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
    await page.locator('#attire').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('#attire').evaluate(node => {
        for (let current: Element | null = node; current; current = current.parentElement) {
            if (current.getAnimations().some(a => a.id === 'invitation-reveal' && a.playState === 'running')) return true;
        }
        return false;
    })).toBe(true);
    await page.locator('footer').scrollIntoViewIfNeeded();
    await expect(page.locator('footer')).toHaveCSS('opacity', '1');
    await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
    await page.locator('#rsvp input[type="email"]').focus();
    await expect(page.locator('#rsvp input[type="email"]')).toBeFocused();
});

test('envelope transition can be interrupted without a delayed navigation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mockWeddingPage(page, 'riviera', { template_style: 'marisol' });
    await page.locator('[data-canva-open-envelope]').click();
    await expect(page.locator('[data-canva-opening="true"]')).toBeVisible();
    await page.locator('[data-canva-topbar]').getByRole('link', { name: 'Our story', exact: true }).click();
    await expect(page.locator('[data-canva-page="story"]')).toBeVisible();
    // The envelope timer must remain cancelled after its original deadline.
    await expect(page.locator('[data-canva-page="story"]')).toBeVisible({ timeout: 1000 });
    await page.waitForTimeout(400);
    await expect(page.locator('[data-canva-page="story"]')).toBeVisible();
    await page.locator('[data-canva-topbar]').getByRole('link', { name: 'Envelope', exact: true }).click();
    await page.locator('[data-canva-open-envelope]').click();
    await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
});
