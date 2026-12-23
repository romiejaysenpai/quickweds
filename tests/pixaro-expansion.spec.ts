import { test, expect } from '@playwright/test';
import framer from '../src/lib/pixaro-framer-designs.json';
import canva from '../src/lib/pixaro-canva-designs.json';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { mockWeddingPage } from './fixtures/wedding-preview';

for (const width of [390, 1440]) for (const design of [...framer, ...canva]) {
  test(`${design.slug} opens and renders at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/api/public/guest-book**', route => route.fulfill({ json: { entries: [] } }));
    await page.goto(`/preview/cinematic/${design.slug}`);
    const invitation = page.locator('[data-cinematic-invitation]');
    await expect(invitation).toBeVisible();
    if (design.renderer === 'expanded') {
      await expect(invitation.locator('[data-cinematic-open]').first()).toBeVisible();
      await invitation.locator('[data-cinematic-open]').first().focus();
      await page.keyboard.press('Enter');
      await expect(invitation).toHaveAttribute('data-cinematic-phase', 'open');
      if (design.format === 'invitation') {
        await expect(invitation.locator('#rsvp')).toHaveCount(1);
        await expect(invitation.locator('[data-cinematic-attire]').first()).toBeAttached();
        const artwork = invitation.locator('[data-attire-illustration]').first();
        await expect(artwork).toBeVisible();
        expect((await artwork.boundingBox())!.width).toBeGreaterThan(40);
        let sends = 0;
        await page.route('**/api/public/rsvp', route => { sends++; return route.fulfill({ json: { success: true } }); });
        const reply = invitation.locator('#rsvp');
        await reply.getByPlaceholder('Enter your full name').fill('Sample Guest');
        await reply.locator('input[type=email]').fill('sample@example.com');
        await reply.getByRole('button', { name: 'Submit RSVP', exact: true }).click();
        expect(sends).toBe(0);
      }
    } else {
      await expect(invitation.locator('[data-canva-text]').first()).toBeAttached();
      await invitation.locator('[data-canva-open-envelope]').last().click();
      await expect(page).toHaveURL(/#invitation$/);
    }
    await page.locator('footer, [data-cinematic-section="closing"], .qw-pixaro-announcement-actions').last().scrollIntoViewIfNeeded().catch(() => {});
    await invitation.locator('img').evaluateAll(images => images.forEach(image => { (image as HTMLImageElement).loading = 'eager'; }));
    await expect.poll(() => invitation.locator('img').evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0)), { timeout: 15000 }).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
    await page.evaluate(() => scrollTo(0,0));
    await page.screenshot({ path: `/tmp/qw-pixaro-local/${design.slug}-${width}.png` });
  });
}

for (const design of framer.filter(item => item.format === 'invitation')) {
  test(`${design.slug} binds saved content and submits replies safely`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await mockWeddingPage(page, design.templateId, { template_style: design.id, bride_name: 'Alexandra', groom_name: 'Raphael', wedding_date: '2028-02-17', venue_name: 'Our saved venue', venue_address: 'Our saved address', gift_bank: 'Our saved bank', gift_account_number: 'OUR-ACCOUNT-42', rsvp_search_guest_list: false });
    const root = page.locator('[data-cinematic-invitation]');
    await root.locator('[data-cinematic-open]').first().click();
    await expect(root).toHaveAttribute('data-cinematic-phase', 'open');
    await expect(root).toContainText('Alexandra'); await expect(root).toContainText('Raphael');
    await expect(root).toContainText('Our saved venue');
    await expect(root).not.toContainText(/FR76|IT60|BNPAFRPP|DE89/);
    const reply = root.locator('#rsvp');
    await reply.scrollIntoViewIfNeeded();
    await reply.getByPlaceholder('Enter your full name').fill('QA Guest');
    await reply.locator('input[type=email]').fill('qa@example.com');
    let payload: Record<string, unknown> | undefined;
    if (design.family === 'painted-sky' || design.family === 'ivory-seal') await reply.getByRole('button', { name: 'Wine', exact: true }).click();
    let calls = 0;
    await page.route('**/api/public/rsvp', route => { calls++; payload = route.request().postDataJSON(); return route.fulfill(calls === 1 ? { status: 503, json: { error: 'Please retry' } } : { json: { success: true } }); });
    await reply.getByRole('button', { name: 'Submit RSVP', exact: true }).click();
    await expect(reply).toContainText('Please retry');
    expect(payload?.weddingId).toBe(`template-${design.templateId}`);
    await expect(reply.getByPlaceholder('Enter your full name')).toHaveValue('QA Guest');
    await reply.getByRole('button', { name: 'Submit RSVP', exact: true }).click();
    await expect(reply.getByRole('heading', { name: 'Thank You!' })).toBeVisible();
    expect(calls).toBe(2);
    if (design.family === 'painted-sky' || design.family === 'ivory-seal') expect(payload?.message).toContain('Drink preference: Wine');
  });
}

for (const [slug, trigger, target, state] of [
  ['something-blue', '[class~="px-something-blue--sb-trad-c"]', '[class~="px-something-blue--sb-trad-c"]', 'on'],
  ['painted-sky', '[class~="px-painted-sky--ps-card-in"]', '[class~="px-painted-sky--ps-card"]', 'on'],
  ['ivory-chateau', '[class~="px-ivory-chateau--ic-gift-env"]', '[class~="px-ivory-chateau--ic-gift"]', 'open'],
  ['ivory-seal', '[class~="px-ivory-seal--is-shot"]', '[class~="px-ivory-seal--is-shot"]', 'on'],
  ['pearl-lace', '[class~="px-pearl-lace--pl-cp"]', '[class~="px-pearl-lace--pl-cp"]', 'clink'],
]) test(`${slug} retains its interactive presentation`, async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/preview/cinematic/${slug}`);
  await page.locator('[data-cinematic-open]').first().click();
  await page.locator(trigger).first().click();
  await expect(page.locator(target).first()).toHaveClass(new RegExp(`px-${slug}--${state}`));
});

test('Bordeaux uses its opening film before revealing the invitation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/preview/cinematic/bordeaux-jewel');
  const root = page.locator('[data-cinematic-invitation]');
  await root.locator('[data-cinematic-open]').first().click();
  await expect(root).toHaveAttribute('data-cinematic-phase', 'opening');
  await expect.poll(() => root.locator('video').evaluate(v => (v as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
  await expect(root).toHaveAttribute('data-cinematic-phase', 'open', { timeout: 10000 });
});

test('Velvet offers keyboard access to scratching the saved date', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/preview/cinematic/velvet');
  await page.locator('[data-cinematic-open]').first().click();
  await expect(page.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-phase', 'open', { timeout: 10000 });
  const button = page.getByRole('button', { name: 'Reveal date', exact: true }).first();
  await button.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('[data-scratch-revealed=true]').first()).toBeAttached();
});

test('Rose Gate venue tabs display the saved reception', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-rose-gate', reception_venue_name: 'Our evening venue', reception_venue_address: 'Our evening address' });
  await page.locator('[data-cinematic-open]').first().click();
  await page.locator('#venue').getByRole('button', { name: 'Celebration', exact: true }).click();
  await expect(page.locator('#venue')).toContainText('Our evening venue');
  await expect(page.locator('#venue')).toContainText('Our evening address');
});

test('catalog separates invitations and both announcement formats', async ({ page }) => {
  await page.goto('/templates/cinematic');
  await expect(page.locator('article')).toHaveCount(CINEMATIC_INVITATIONS.length);
  const invitations = CINEMATIC_INVITATIONS.filter(design => !design.format || design.format === 'invitation');
  const announcements = CINEMATIC_INVITATIONS.filter(design => design.format === 'save-the-date' && design.renderer !== 'canva');
  const stationery = CINEMATIC_INVITATIONS.filter(design => design.renderer === 'canva' && design.format === 'save-the-date');
  for(const [label,designs] of [['Wedding invitations',invitations],['Cinematic save the dates',announcements],['Stationery save the dates',stationery]] as const){
    await page.getByRole('button',{name:label,exact:true}).click();
    await expect(page.locator('article')).toHaveCount(designs.length);
    for (const design of designs) await expect(page.getByRole('link', { name: `Preview ${design.name} cinematic invitation`, exact: true })).toHaveAttribute('href', `/preview/cinematic/${design.slug}`);
  }
});

test('a failed wish stays editable and celebrates only after persistence', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockWeddingPage(page, 'classic', { template_style: 'cinematic-painted-sky' });
  await page.locator('[data-cinematic-open]').first().click();
  const wishes = page.locator('#wishes');
  await wishes.getByPlaceholder('Your name', { exact: true }).fill('Wish Guest');
  await wishes.getByPlaceholder('Write your wishes for the couple...').fill('A lifetime of joy.');
  let calls=0;let body:Record<string,unknown>|undefined;
  await page.route('**/api/public/guest-book', route=>{if(route.request().method()!=='POST')return route.fulfill({json:{entries:[]}});calls++;body=route.request().postDataJSON();return route.fulfill(calls===1?{status:503,json:{error:'Please retry your wish'}}:{json:{entry:{id:'synthetic-wish',guest_name:'Wish Guest',message:'A lifetime of joy.',created_at:'2026-12-03T00:00:00Z'}}});});
  await wishes.getByRole('button',{name:/Sign the Guest Book/i}).click();
  await expect(wishes).toContainText('Please retry your wish');
  await expect(wishes.locator('.qw-pixaro-wish-sent')).toHaveCount(0);
  await expect(wishes.getByPlaceholder('Your name',{exact:true})).toHaveValue('Wish Guest');
  await wishes.getByRole('button',{name:/Sign the Guest Book/i}).click();
  await expect(wishes.locator('.qw-pixaro-wish-sent')).toHaveCount(1);
  expect(body).toMatchObject({weddingId:'template-classic',guestName:'Wish Guest',message:'A lifetime of joy.'});
});

for(const design of framer.filter(item=>item.format==='invitation')) test(`${design.slug} handles long names and absent optional content at 320`,async({page})=>{
  await page.setViewportSize({width:320,height:800});await page.emulateMedia({reducedMotion:'reduce'});
  await mockWeddingPage(page,design.templateId,{template_style:design.id,bride_name:'Alexandria Isabella Rose',groom_name:'Christopher Alexander James',wedding_date:'2028-02-17',dress_code:'',program_timeline:'',story:'',hero_image:'',couple_photo:'',gallery_images:'[]',gift_bank:'',gift_account_number:'',gift_registry_links:'',gift_qr_image:'',payment_links:'',cash_funds:'',faq_items:'[]'});
  const root=page.locator('[data-cinematic-invitation]');await root.locator('[data-cinematic-open]').first().focus();await page.keyboard.press(' ');await expect(root).toHaveAttribute('data-cinematic-phase','open');
  await expect(root).toContainText('Alexandria Isabella Rose');await expect(root).toContainText('Christopher Alexander James');
  for(const section of ['attire','timeline','gift','menu','stay','faq'])await expect(root.locator(`#${section}`)).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
});
