import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';

const defaults = { template_style: 'sofia-sand', font_style: 'Calligraphy', motif_color: '#8c6e56', logo_shape: 'minimal', logo_initials: 'AM', venue_address: 'Kyoto, Japan', reception_venue_name: 'Reception Garden', reception_venue_address: 'Osaka, Japan' };

for (const width of [320, 390, 1440]) test(`Sofia Sand artwork and page navigation at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await mockWeddingPage(page, 'elopement', defaults);
    const home = page.locator('[data-sofia-page="home"]');
    await expect(home).toBeVisible();
    await expect(page.locator('[data-sofia-page="details"]')).toBeHidden();
    await expect(page.locator('h1')).toHaveCSS('font-family', /Sofia Script/);
    await expect(home).toContainText('Japan');
    await expect(home).not.toContainText('Italy');
    for (const image of await home.locator('[data-sofia-artwork]').all()) {
        await image.evaluate(async node => { const img = node as HTMLImageElement; await img.decode(); });
        expect(await image.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    }
    await home.getByRole('link', { name: 'Read our story', exact: true }).click();
    await expect(page.locator('[data-sofia-page="story"]')).toBeVisible();
    await expect(home).toBeHidden();
    await expect(page.locator('#bio')).toContainText('We met on a rainy afternoon');
    await page.locator('[data-sofia-page="story"]').getByRole('link', { name: /Back to invitation/i }).first().click();
    await expect(home).toBeVisible();
    await page.goBack();
    await expect(page.locator('[data-sofia-page="story"]')).toBeVisible();
    await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
    await expect(page.locator('[data-sofia-page="details"]')).toBeVisible();
    await expect(page.locator('#details')).toContainText('Reception Garden');
    await expect(page.locator('#attire [data-attire-illustration]')).toHaveCount(2);
    await expect(page.locator('footer')).toHaveCount(1);
    await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
    await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
    await expect.poll(() => page.locator('#rsvp').evaluate(node => Math.abs(node.getBoundingClientRect().top - parseFloat(getComputedStyle(node).scrollMarginTop)))) .toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
});

test('saved styles, custom copy and thank-you visibility survive live preview updates', async ({ page }) => {
    await mockWeddingPage(page, 'elopement', { ...defaults, background_style: 'white', font_style: 'Modern', section_title_font_style: 'modern-sans', section_title_color_style: 'rose-gold', card_style: 'arch_panel', bride_name: 'Alexandra Maria Celeste', groom_name: 'Christopher Antonio James' });
    await expect(page.locator('h1')).toHaveCSS('font-family', /montserrat/i);
    await expect(page.locator('#details [data-wedding-card]').first()).toHaveCSS('border-radius', '40px 40px 8px 8px');
    await expect(page.locator('#bio h2')).toHaveCSS('font-family', /montserrat/i);
    await expect(page.locator('#bio h2')).toHaveCSS('color', 'rgba(0, 0, 0, 0)');
    await expect(page.locator('footer')).toContainText('Alexandra Maria Celeste');
    await mockWeddingPage(page, 'elopement', { ...defaults, is_thank_you_mode: true, show_photos_in_thank_you_mode: false, show_guestbook_in_thank_you_mode: false });
    await expect(page.locator('#gallery')).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(0);
    await expect(page.locator('#guestbook')).toHaveCount(0);
    await expect(page.locator('footer a[href="#rsvp"]')).toHaveCount(0);
});

test('dedicated sample preview navigates while preventing RSVP submissions', async ({ page }) => {
    const writes: string[] = [];
    await page.route('**/api/**', route => { if (route.request().method() === 'POST') writes.push(route.request().url()); return route.fulfill({ json: { entries: [] } }); });
    await page.goto('/preview/sofia-sand#rsvp');
    const form = page.locator('#rsvp form');
    await expect(form).toBeVisible();
    await form.evaluate(node => node.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(writes).toEqual([]);
    await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
    await expect(page.locator('#travel')).toContainText('Sample travel note:');
    await expect(page.locator('#faq')).not.toContainText('Sample travel note:');
    await expect(page.getByText('Forms are for preview only', { exact: false })).toBeVisible();
});
