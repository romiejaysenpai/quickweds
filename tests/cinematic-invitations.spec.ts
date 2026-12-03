import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';

const designs = [
  { slug: 'wisteria', title: 'Wisteria', template: 'classic', names: ['Olivia', 'James'] },
  { slug: 'amalfi', title: 'Amalfi', template: 'riviera', names: ['Sofia', 'Marco'] },
  { slug: 'emerald-lace', title: 'Emerald Lace', template: 'royal', names: ['Valeria', 'Alexander'] },
];

for (const width of [390, 1440]) for (const design of designs) {
  test(`${design.slug} opens with reduced motion and preserves guest sections at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`/preview/cinematic/${design.slug}`);
    const invitation = page.locator('[data-cinematic-invitation]');
    await expect(invitation).toHaveAttribute('data-cinematic-phase', 'closed');
    const trigger = invitation.locator('[data-cinematic-open]').first();
    await trigger.focus(); await page.keyboard.press('Enter');
    await expect(invitation).toHaveAttribute('data-cinematic-phase', 'open');
    for (const name of design.names) await expect(invitation.locator('h1').first()).toContainText(name);
    if (design.slug === 'amalfi') {
      await expect(invitation.locator('.am-hero-date')).toHaveCSS('opacity', '1');
      await expect(invitation.locator('.am-hero-place')).toHaveCSS('opacity', '1');
    }
    for (const id of ['venue', 'timeline', 'attire', 'gift', 'rsvp', 'closing']) await expect(invitation.locator(`#${id}`)).toHaveCount(1);
    await invitation.locator('#rsvp').scrollIntoViewIfNeeded();
    await expect(invitation.getByText('Sample invitation · replies are not sent.')).toBeVisible();
    await expect(invitation.getByRole('button', { name: 'Submit RSVP', exact: true })).toHaveCSS('color', 'rgb(255, 250, 240)');
    if (design.slug !== 'amalfi') expect((await invitation.locator('[data-cinematic-calendar]').boundingBox())?.width).toBeGreaterThan(Math.min(300, width * .7));
    await invitation.locator('img').evaluateAll(images => images.forEach(image => { (image as HTMLImageElement).loading = 'eager'; }));
    await expect.poll(() => invitation.locator('img').evaluateAll(images => images.every(image => { const img = image as HTMLImageElement; return img.complete && img.naturalWidth > 0; }))).toBe(true);
    expect(await invitation.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
    await expect(invitation.locator('audio')).toHaveCount(0);
    if (design.slug === 'amalfi') expect(await invitation.locator('video').evaluate(video => (video as HTMLVideoElement).paused)).toBe(true);
  });
}

for (const design of designs) test(`${design.slug} uses saved wedding data and handles missing media`, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, design.template, {
    template_style: `cinematic-${design.slug}`, bride_name: 'Alexandria Isabella Rose', groom_name: 'Christopher Alexander James',
    wedding_date: '2028-02-17', wedding_time: '11:00 AM', venue_name: 'Our Actual Venue', venue_address: 'Our Actual Address',
    hero_image: '', couple_photo: '', gallery_images: '[]', gift_account_number: '', gift_bank: '', gift_qr_image: '',
    gift_registry_links: '', cash_funds: '', payment_links: '', program_timeline: '', dress_code: '',
    faq_items: JSON.stringify([{ question: 'Our guest question?', answer: 'Our actual answer.' }]),
  });
  const invitation = page.locator('[data-cinematic-invitation]');
  await invitation.locator('[data-cinematic-open]').first().click();
  await expect(invitation).toHaveAttribute('data-cinematic-phase', 'open');
  await expect(invitation.locator('h1').first()).toContainText('Alexandria Isabella Rose');
  await expect(invitation.locator('h1').first()).toContainText('Christopher Alexander James');
  await expect(invitation).toContainText('Our Actual Venue');
  await expect(invitation).not.toContainText(/Olivia|James Wedding|Sofia|Marco|Valeria|Alexander Wedding|IT60|IT00/);
  for (const id of ['timeline', 'gallery', 'gift', 'attire']) await expect(invitation.locator(`#${id}`)).toHaveCount(0);
  if (design.slug !== 'amalfi') await expect(invitation.locator('[data-calendar-day="17"]')).toHaveAttribute('href', /20280217T110000/);
  await invitation.locator('#faq').scrollIntoViewIfNeeded();
  await invitation.getByRole('button', { name: 'Our guest question?', exact: true }).click();
  await expect(invitation.getByText('Our actual answer.', { exact: true })).toBeVisible();
  expect(await invitation.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(2);
});

test('Emerald Lace develops photos, changes attire colours, opens FAQs and toasts', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/preview/cinematic/emerald-lace');
  await page.locator('[data-cinematic-open]').first().click();
  const photo = page.getByRole('button', { name: 'Develop photo 1', exact: true });
  await photo.scrollIntoViewIfNeeded(); await photo.click();
  await expect(photo).toHaveAttribute('aria-pressed', 'true');
  await expect(photo).toHaveClass(/dev/);
  const sage = page.getByRole('button', { name: 'Sage', exact: true });
  await sage.scrollIntoViewIfNeeded(); await sage.click();
  await expect(sage).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.es-chipname')).toHaveText('Sage');
  expect(await page.locator('.es-look-ph').first().evaluate(el => getComputedStyle(el).getPropertyValue('--sel').trim())).toBe('#A4B49A');
  await page.getByRole('button', { name: 'When should I arrive?', exact: true }).click();
  await expect(page.getByText('Please arrive thirty minutes before the ceremony.')).toBeVisible();
  await page.getByRole('button', { name: 'Tap the glasses for a toast', exact: true }).click();
  await expect(page.locator('.es-cheers')).toHaveClass(/on/);
});

test('Amalfi plays the original opening video only after opening', async ({ page }) => {
  await page.goto('/preview/cinematic/amalfi');
  const video = page.locator('[data-cinematic-invitation] video');
  await expect(video).toBeAttached();
  expect(await video.evaluate(element => (element as HTMLVideoElement).paused)).toBe(true);
  await page.locator('[data-cinematic-open]').first().click();
  await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'opening');
  await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'open', { timeout: 10_000 });
});

test('a real cinematic wedding keeps the existing RSVP API and thank-you behavior', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-wisteria', rsvp_search_guest_list: false });
  await page.locator('[data-cinematic-open]').first().click();
  let body: Record<string, unknown> | undefined;
  await page.route('**/api/public/rsvp', route => { body = route.request().postDataJSON(); return route.fulfill({ json: { success: true } }); });
  await page.route('**/api/analytics/track', route => route.fulfill({ json: { ok: true } }));
  const form = page.locator('#rsvp');
  await form.scrollIntoViewIfNeeded();
  await form.getByPlaceholder('Enter your full name').fill('Cinematic Guest');
  await form.locator('input[type=email]').fill('guest@example.com');
  await form.getByRole('button', { name: 'Submit RSVP', exact: true }).click();
  await expect(form.getByRole('heading', { name: 'Thank You!' })).toBeVisible();
  expect(body?.guestName).toBe('Cinematic Guest');
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-wisteria', is_thank_you_mode: true, show_photos_in_thank_you_mode: false, thank_you_message: 'Our own thank-you message.' });
  await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'open');
  for (const id of ['rsvp', 'timeline', 'countdown', 'gallery']) await expect(page.locator(`#${id}`)).toHaveCount(0);
  await expect(page.locator('[data-cinematic-invitation]')).toContainText('Our own thank-you message.');
});

test('cinematic designs appear in the public catalog', async ({ page }) => {
  await page.goto('/templates');
  const collection = page.getByRole('region', { name: 'An invitation that opens into your day' });
  for (const design of designs) await expect(collection.getByRole('link', { name: `Preview ${design.title} cinematic invitation` })).toHaveAttribute('href', `/preview/cinematic/${design.slug}`);
});
