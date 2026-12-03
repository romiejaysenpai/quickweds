import { expect, test } from '@playwright/test';
import { mockWeddingPage, weddingForTemplate } from './fixtures/wedding-preview';

const designs = [
  { slug: 'wisteria', template: 'classic', frame: '.ti-glow' },
  { slug: 'amalfi', template: 'riviera', frame: '.am-wrap' },
  { slug: 'emerald-lace', template: 'royal', frame: '.es-paper.es-dress' },
];
const dressColors = ['#B16580', '#717F54', '#D7AF79', '#9960A0', '#C67348', '#507E98'];
const suitColors = ['#354350', '#5A3F47', '#555E38', '#725842', '#3D4F72', '#302D35'];
const preference = (style: string) => ({
  attire: 'Our saved attire', color: '#B16580', dressColor: '#B16580', suitColor: '#354350',
  artwork: { style, dressColors, suitColors, referenceImage: '/templates/cinematic/previews/wisteria.webp', referenceCaption: 'Our outfit inspiration' },
});
const dressCode = JSON.stringify({ v: 3, guests: preference('filipino'), sponsors: preference('formal'), bridesmaids: preference('modest'), groomsmen: preference('filipino') });

for (const design of designs) for (const width of [390, 1440]) {
  test(`${design.slug} retains its attire frames with saved QuickWeds artwork at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const wedding = weddingForTemplate(design.template, { template_style: `cinematic-${design.slug}`, dress_code: dressCode });
    await mockWeddingPage(page, design.template, wedding);
    await page.locator('[data-cinematic-open]').first().click();
    const attire = page.locator('#attire');
    await attire.scrollIntoViewIfNeeded();
    await expect(attire.locator(design.frame)).toHaveCount(1);
    const emerald = design.slug === 'emerald-lace';
    const variants = emerald ? ['bridesmaids', 'groomsmen'] : ['guests'];
    for (const variant of variants) {
      const slot = attire.locator(`[data-cinematic-attire=${variant}]`);
      await expect(slot.locator(`[data-attire-illustration=${variant}]`)).toBeVisible();
      await expect(slot.locator('[data-attire-reference]')).toHaveCount(1);
      await expect(slot.getByText('Our outfit inspiration')).toBeVisible();
      await expect(slot.locator('[data-attire-artwork-style]')).toHaveAttribute('data-attire-artwork-style', variant === 'bridesmaids' ? 'modest' : 'filipino');
      const kind = variant === 'groomsmen' ? 'suit' : 'dress';
      const colors = kind === 'suit' ? suitColors : dressColors;
      for (let i = 1; i <= (variant === 'guests' ? 3 : 6); i++) await expect(slot.locator(`[data-attire-tint=${kind}][data-attire-person="${i}"]`).first()).toHaveCSS('background-color', `rgb(${colors[i - 1].slice(1).match(/../g)!.map(value => parseInt(value, 16)).join(', ')})`);
    }
    if (emerald) {
      await expect(attire.locator('.es-look-ph')).toHaveCount(2);
      await expect(attire.locator('[data-attire-layout=portrait]')).toHaveCount(2);
      await expect(attire.locator('.es-lace')).not.toHaveCount(0);
    }
    await expect(attire.locator('img[src*="/templates/cinematic/assets/"]')).toHaveCount(0);
    // Wisteria's original blurred backdrop intentionally extends beyond the section.
    for (const art of await attire.locator('[data-cinematic-attire]').all()) {
      const box = await art.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 2);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    // Builder updates must recolour the same framed artwork without a page reload.
    const updated = JSON.parse(dressCode);
    for (const group of ['guests', 'bridesmaids', 'groomsmen']) {
      updated[group].artwork.dressColors[0] = '#123456';
      updated[group].artwork.suitColors[0] = '#123456';
    }
    await page.evaluate(wedding => window.postMessage({ type: 'UPDATE_PREVIEW', wedding, gallery: JSON.parse(wedding.gallery_images), previewRevision: 2 }, location.origin), { ...wedding, dress_code: JSON.stringify(updated) });
    for (const variant of variants) await expect(attire.locator(`[data-cinematic-attire=${variant}] [data-attire-person="1"]`).first()).toHaveCSS('background-color', 'rgb(18, 52, 86)');
    await attire.locator('img').evaluateAll(images => images.forEach(image => { (image as HTMLImageElement).loading = 'eager'; }));
    await expect.poll(() => attire.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
  });
}

for (const design of designs) {
  test(`${design.slug} submits the correct wedding RSVP and recovers from API errors`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, design.template, { template_style: `cinematic-${design.slug}`, rsvp_search_guest_list: false });
    await page.locator('[data-cinematic-open]').first().click();
    const requests: Record<string, unknown>[] = [];
    await page.route('**/api/public/rsvp', route => {
      requests.push(route.request().postDataJSON());
      return route.fulfill(requests.length === 1 ? { status: 503, json: { error: 'Please try again shortly.' } } : { json: { success: true } });
    });
    await page.route('**/api/analytics/track', route => route.fulfill({ json: { ok: true } }));
    const form = page.locator('#rsvp');
    await form.scrollIntoViewIfNeeded();
    await form.getByPlaceholder('Enter your full name').fill('Cinematic Guest');
    await form.locator('input[type=email]').fill('guest@example.com');
    const submit = form.getByRole('button', { name: 'Submit RSVP', exact: true });
    await submit.click();
    await expect(form.getByText('Please try again shortly.')).toBeVisible();
    await expect(form.getByPlaceholder('Enter your full name')).toHaveValue('Cinematic Guest');
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(form.getByRole('heading', { name: 'Thank You!' })).toBeVisible();
    expect(requests).toHaveLength(2);
    for (const body of requests) expect(body).toMatchObject({ weddingId: `template-${design.template}`, guestName: 'Cinematic Guest', guestEmail: 'guest@example.com', attendance: 'Yes', numGuests: 1 });
  });

  test(`${design.slug} sample RSVP never submits a real response`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    let requests = 0;
    await page.route('**/api/public/rsvp', route => { requests++; return route.fulfill({ json: { success: true } }); });
    await page.goto(`/preview/cinematic/${design.slug}`);
    await page.locator('[data-cinematic-open]').first().click();
    const form = page.locator('#rsvp');
    await form.getByPlaceholder('Enter your full name').fill('Sample Guest');
    await form.locator('input[type=email]').fill('sample@example.com');
    await form.getByRole('button', { name: 'Submit RSVP', exact: true }).click();
    await expect(form.getByText('Sample invitation · replies are not sent.')).toBeVisible();
    await expect(form.getByPlaceholder('Enter your full name')).toHaveValue('Sample Guest');
    expect(requests).toBe(0);
  });
}
