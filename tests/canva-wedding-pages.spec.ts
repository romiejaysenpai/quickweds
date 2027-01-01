import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { mockWeddingPage, weddingForTemplate } from './fixtures/wedding-preview';

for (const width of [320, 1440]) test(`every Canva-style wedding design navigates and renders at ${width}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(`Canva runtime at ${width}: ${error.stack}`); });
    for (const design of CANVA_WEDDING_DESIGNS.filter(d => d.id !== 'sofia-sand')) {
        await test.step(design.name, async () => {
            await mockWeddingPage(page, design.templateId, { template_style: design.id, font_style: design.fontStyle, motif_color: design.accent, logo_initials: '', venue_address: 'Kyoto, Japan', faq_items: [{ question: 'Flights', answer: 'Our own flight note.' }, { question: 'Can I bring a guest?', answer: 'Use the invitation guest list.' }] });
            await expect(page.locator(`[data-canva-wedding="${design.id}"]`)).toBeVisible();
            await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
            await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
            await expect(page.locator('[data-canva-page="invitation"]')).not.toContainText(/Amanda|Robert|Villa Aurelia|Italy/);
            const artwork = await page.locator('[data-canva-page="invitation"] img[data-canva-artwork]').evaluateAll(async images => {
                await Promise.all(images.map(image => { (image as HTMLImageElement).loading = 'eager'; return (image as HTMLImageElement).decode(); }));
                return images.every(image => (image as HTMLImageElement).naturalWidth > 0);
            });
            expect(artwork).toBe(true);
            await page.locator('footer').getByRole('link', { name: 'Our story', exact: true }).click();
            await expect(page.locator('[data-canva-page="story"]')).toBeVisible();
            await expect(page.locator('[data-canva-page="story"]')).toContainText('We met on a rainy afternoon');
            await page.locator('footer').getByRole('link', { name: 'Finer details', exact: true }).click();
            await expect(page.locator('#details')).toBeVisible();
            await expect(page.locator('#attire')).toBeVisible();
            await expect(page.locator('#travel')).toContainText('Our own flight note.');
            await expect(page.locator('#faq')).not.toContainText('Our own flight note.');
            await page.locator('footer').getByRole('link', { name: 'RSVP', exact: true }).click();
            await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
            await expect(page.locator('footer')).toHaveCount(1);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), design.id).toBeLessThanOrEqual(2);
        });
    }
    expect(errors).toEqual([]);
});

test('saved custom styling and thank-you restrictions apply to the artwork renderer', async ({ page }) => {
    await mockWeddingPage(page, 'garden', { template_style: 'azzurra', font_style: 'Modern', motif_color: '#123456', background_style: 'white', section_title_font_style: 'modern-sans', bride_name: 'Alexandra Maria Celeste', groom_name: 'Christopher Antonio James' });
    await page.locator('footer').getByRole('link', { name: 'Invitation', exact: true }).click();
    await expect(page.locator('[data-canva-text="bride"]').first()).toHaveCSS('font-family', /montserrat/i);
    await expect(page.locator('[data-canva-text="bride"]').first()).toHaveCSS('color', 'rgb(18, 52, 86)');
    await expect(page.locator('footer')).toContainText('Alexandra Maria Celeste');
    await mockWeddingPage(page, 'garden', { template_style: 'azzurra', font_style: 'Calligraphy', is_thank_you_mode: true, show_photos_in_thank_you_mode: false, show_guestbook_in_thank_you_mode: false });
    await expect(page.locator('#gallery')).toHaveCount(0);
    await expect(page.locator('#rsvp')).toHaveCount(0);
    await expect(page.locator('#guestbook')).toHaveCount(0);
    await expect(page.locator('footer a[href="#rsvp"]')).toHaveCount(0);
});

test('sample collection has 70 previews and blocks RSVP writes', async ({ page }) => {
    const writes: string[] = [];
    await page.route('**/api/**', route => { if (route.request().method() === 'POST') writes.push(route.request().url()); return route.fulfill({ json: { entries: [] } }); });
    await page.goto('/templates/canva-style');
    await expect(page.getByRole('heading', { name: 'Canva-style Wedding Pages', exact: true })).toBeVisible();
    await expect(page.locator('article')).toHaveCount(70);
    await page.goto('/preview/canva/azzurra#rsvp');
    const form = page.locator('#rsvp form');
    await expect(form).toBeVisible();
    await form.evaluate(node => node.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(writes).toEqual([]);
});

test('envelope opens invitation and artwork hotspots navigate QuickWeds sections', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const marisol = CANVA_WEDDING_DESIGNS.find(d => d.id === 'marisol')!;
    await mockWeddingPage(page, marisol.templateId, { template_style: marisol.id, font_style: marisol.fontStyle, motif_color: marisol.accent });
    await expect(page.locator('[data-canva-page="envelope"]')).toBeVisible();
    await page.locator('[data-canva-open-envelope]').click();
    await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
    await page.locator('[data-canva-page="invitation"] a[data-canva-hotspot="story"]').last().click();
    await expect(page.locator('[data-canva-page="story"]')).toBeVisible();
    await page.locator('[data-canva-topbar]').getByRole('link', { name: 'Invitation', exact: true }).click();
    await expect(page.locator('[data-canva-page="invitation"]')).toBeVisible();
    await page.locator('[data-canva-page="invitation"] a[data-canva-hotspot="page-details"]').last().click();
    await expect(page.locator('#details')).toBeVisible();
    await page.locator('[data-canva-topbar]').getByRole('link', { name: 'RSVP', exact: true }).click();
    await expect(page.locator('#rsvp input[type="email"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
});

test('dark velvet contrast, QuickWeds calendar/save-the-date/scans/details nav, and catalog filters work', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const velvet = CANVA_WEDDING_DESIGNS.find(d => d.id === 'midnight-velvet')!;
    await mockWeddingPage(page, velvet.templateId, {
        template_style: velvet.id,
        font_style: velvet.fontStyle,
        motif_color: velvet.accent,
        is_save_the_date: true,
        hashtag: '#StarlightVows',
        invitation_image: 'https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=800&q=80',
    });
    await expect(page.locator('[data-canva-save-the-date]')).toBeVisible();
    await page.locator('[data-canva-topbar]').getByRole('link', { name: 'Finer details', exact: true }).click();
    await expect(page.locator('[data-canva-details-nav]')).toBeVisible();
    await expect(page.locator('[data-canva-calendar] a').first()).toHaveAttribute('href', /calendar\.google\.com/);
    await expect(page.locator('[data-canva-invitation-scans] img')).toBeVisible();
    await expect(page.locator('[data-wedding-card]').first()).toHaveCSS('color', 'rgb(245, 241, 232)');
    await expect(page.locator('[data-canva-page="details"] [data-canva-page-actions]')).toBeVisible();
    await expect(page.locator('[data-canva-hashtag]')).toContainText('#StarlightVows');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);

    await page.goto('/templates/canva-style');
    await expect(page.locator('article')).toHaveCount(70);
    await page.getByRole('tab', { name: /New designs/ }).click();
    await expect(page.locator('article')).toHaveCount(10);
    for (const design of celebrationDesigns) {
        const card = page.locator('article').filter({ has: page.getByRole('heading', { name: design.name, exact: true }) });
        await expect(card.getByRole('link', { name: 'Preview invitation →' })).toHaveAttribute('href', `/preview/canva/${design.id}#invitation`);
    }
    await page.getByRole('tab', { name: /Luxury & Evening/ }).click();
    const luxuryCount = await page.locator('article').count();
    expect(luxuryCount).toBeGreaterThan(0);
    expect(luxuryCount).toBeLessThan(70);
    await page.getByRole('tab', { name: /All designs/ }).click();
    await expect(page.locator('article')).toHaveCount(70);
});

const celebrationDesigns = CANVA_WEDDING_DESIGNS.filter(design => 'collection' in design && design.collection === 'celebration');

for (const designId of ['azzurra', 'coastal-shell-lace', 'burgundy-silver-tray', 'secret-garden-postcards', ...celebrationDesigns.map(design => design.id)]) test(`builder selects, saves and reloads ${designId} without losing custom settings`, async ({ page }) => {
    const design = CANVA_WEDDING_DESIGNS.find(design => design.id === designId)!;
    test.setTimeout(90_000);
    const id = '11111111-1111-4111-8111-111111111111';
    const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
    await page.addInitScript(({ user }) => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), { user });
    let wedding = weddingForTemplate('classic', { id, user_id: user.id, font_style: 'Modern', motif_color: '#123456', section_title_font_style: 'modern-sans' });
    const writes: Record<string, unknown>[] = [];
    await page.route('**/api/**', route => route.fulfill({ json: {} }));
    await page.route('**/api/builder/can-publish', route => route.fulfill({ json: { allowed: true } }));
    await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
    await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
    await page.route('https://*.supabase.co/**', async route => {
        const request = route.request(), url = request.url();
        if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
        if (url.includes('/rest/v1/weddings') && request.method() === 'PATCH') { const data = request.postDataJSON(); writes.push(data); wedding = { ...wedding, ...data }; return route.fulfill({ status: 204 }); }
        if (url.includes('user_app_profiles')) return route.fulfill({ json: { is_pro: true } });
        return route.fulfill({ json: [], headers: { 'content-range': '0-0/1' } });
    });
    page.on('dialog', dialog => dialog.accept());
    await page.goto(`/builder?edit=${id}`);
    await page.getByRole('button', { name: 'Layout', exact: true }).click();
    await page.getByLabel('Canva-style Wedding Pages', { exact: true }).selectOption(design.id);
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0]).toMatchObject({ template: design.templateId, template_style: design.id, font_style: 'Modern', motif_color: '#123456', section_title_font_style: 'modern-sans', bride_name: wedding.bride_name });
    await page.reload();
    await page.getByRole('button', { name: 'Layout', exact: true }).click();
    await expect(page.getByLabel('Canva-style Wedding Pages', { exact: true })).toHaveValue(design.id);
    await page.getByRole('button', { name: `Use original ${design.name} palette & fonts`, exact: true }).click();
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect.poll(() => writes.length).toBe(2);
    expect(writes[1]).toMatchObject({ motif_color: design.accent, font_style: design.fontStyle, section_title_font_style: design.titleFontStyle, bride_name: wedding.bride_name, story: wedding.story });
});

for (const design of celebrationDesigns) {
    test(`${design.id} keeps long names readable without photos and hides replies in announcement mode`, async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 844 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
        const wedding = weddingForTemplate(design.templateId, {
            template_style: design.id, font_style: design.fontStyle, motif_color: design.accent,
            bride_name: 'Isabella Maria Alexandra', groom_name: 'Julian Antonio Christopher',
            hero_image: '', couple_photo: '', gallery_images: '[]', is_save_the_date: true,
        });
        await page.goto('/preview?preview=announcement');
        await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:announcement', JSON.stringify({
            type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: 1,
        })), wedding);
        await page.reload();
        const root = page.locator(`[data-canva-wedding="${design.id}"]`);
        await expect(root).toBeVisible();
        await expect(root.locator('[data-canva-photo], #rsvp form, a[href="#rsvp"]')).toHaveCount(0);
        if (await root.locator('[data-canva-open-envelope]').count()) await root.locator('[data-canva-open-envelope]').click();
        const invite = root.locator('[data-canva-page="invitation"]');
        await expect(invite).toBeVisible();
        await expect(root.locator('a[href="#story"], a[href="#page-details"], a[href="#rsvp"]')).toHaveCount(0);
        await expect(invite).toContainText(wedding.bride_name);
        await expect(invite).toContainText(wedding.groom_name);
        const { variants } = JSON.parse(readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
        for (const width of [320, 768, 1440]) {
            await page.setViewportSize({ width, height: 900 });
            const region = invite.locator('[data-canva-region="scene"]').first();
            const pages = variants[width < 640 ? 'mobile' : 'desktop'];
            const artboard = pages.find((p: { view: string }) => p.view === 'invitation').sections[0];
            await expect.poll(() => region.evaluate(el => el.firstElementChild?.clientWidth)).toBe(Math.round(artboard.width));
            await expect.poll(() => region.locator('[data-canva-text]').evaluateAll(nodes =>
                nodes.filter(el => el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 3)
                    .map(el => el.getAttribute('data-canva-text'))
            )).toEqual([]);
            expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
        }
    });
}
