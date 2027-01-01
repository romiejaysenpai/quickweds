import { expect, test, type Page } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });

test('The layout link never covers Skip opening in either direction at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  for (const slug of ['istudio-verona-save-the-date', 'istudio-verona']) {
    await page.goto('/preview/cinematic/' + slug);
    await expect(page.locator('[data-layout-switch]')).toBeVisible();
    await page.locator('[data-cinematic-open]').click();
    await expect(page.locator('[data-layout-switch]')).toBeHidden();
    await page.getByRole('button', { name: 'Skip opening' }).click();
    await expect(page.locator('[data-cinematic-phase="open"]')).toBeVisible();
    await expect(page.locator('[data-layout-switch]')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/preview/cinematic/' + slug);
  }
});

test('A full sample can open silently at the wedding sections while announcements retain their cover', async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  for (const path of ['istudio-noisette', 'istudio-rideau-save-the-date?layout=full']) {
    await page.goto('/preview/cinematic/' + path + '#sections');
    await expect(page.locator('[data-cinematic-phase="open"]')).toBeVisible();
    await expect(page.locator('[data-cinematic-open]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
    expect(await page.evaluate(() => window.scrollY / window.innerHeight)).toBeLessThan(1.6);
    expect(await page.locator('audio').evaluateAll(nodes => nodes.every(node => (node as HTMLAudioElement).paused))).toBe(true);
  }
  await page.goto('/preview/cinematic/istudio-noisette-save-the-date#sections');
  await expect(page.locator('[data-cinematic-open]')).toBeVisible();
});

test('An ordinary short selection clears an abandoned full selection before sign-in', async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.goto('/preview/cinematic/istudio-rideau-save-the-date?layout=full');
  await page.getByRole('link', { name: 'Use Template' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  const pending = () => page.evaluate(() => sessionStorage.getItem('quickweds-signature-full-selection'));
  expect(await pending()).toContain('cinematic-istudio-rideau-save-the-date');
  await page.goto('/templates/cinematic?collection=signature');
  await page.getByRole('article').filter({ hasText: 'Velvet Overture' }).getByRole('link', { name: 'Use Template' }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  expect(await pending()).toBeNull();
});

async function editSample(page: Page, slug: string, legacy = false) {
  const design = CINEMATIC_INVITATIONS.find(item => item.slug === slug)!;
  const id = '11111111-1111-4111-8111-111111111111';
  const user = { id: '22222222-2222-4222-8222-222222222222', email: 'synthetic@example.test', aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {} };
  await page.addInitScript(({ user }) => localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token', JSON.stringify({ access_token: 'synthetic-access-token', refresh_token: 'synthetic-refresh-token', expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer', user })), { user });
  let wedding = weddingForTemplate(design.templateId, { id, user_id: user.id, template_style: design.id, is_save_the_date: legacy, hero_image: '', couple_photo: '', gallery_images: '[]', invitation_image: '', gift_qr_image: '' });
  const writes: Record<string, unknown>[] = [];
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.route('**/api/auth/check-admin', route => route.fulfill({ json: { isAdmin: false } }));
  await page.route('**/api/account/profile?**', route => route.fulfill({ json: { profile: { account_type: 'couple', has_weddings: true } } }));
  await page.route('**/api/builder/can-publish', route => route.fulfill({ json: { allowed: true } }));
  await page.route('**/api/planner/load?**', route => route.fulfill({ json: { wedding, accessRole: 'owner', accountProfile: { is_pro: true } } }));
  // All database/auth calls are fulfilled locally. This test never writes a real wedding.
  await page.route('https://*.supabase.co/**', route => {
    const request = route.request(), url = request.url();
    if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (url.includes('/rest/v1/weddings') && request.method() === 'PATCH') {
      const data = request.postDataJSON(); writes.push(data); wedding = { ...wedding, ...data };
      return route.fulfill({ status: 204 });
    }
    if (url.includes('user_app_profiles')) return route.fulfill({ json: { is_pro: true } });
    if (url.includes('/storage/v1/object/public/')) return route.fulfill({ path: 'public/templates/elements/attire/attire-filipiniana-base-v1.webp', contentType: 'image/webp' });
    return route.fulfill({ json: [], headers: { 'content-range': '0-0/1' } });
  });
  page.on('dialog', dialog => dialog.accept());
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/builder?edit=' + id);
  if (page.viewportSize()!.width < 1024) await page.getByLabel('Jump to builder step').selectOption('1');
  else await page.getByRole('button', { name: 'Layout', exact: true }).click();
  const selector = page.getByLabel('Cinematic Invitations', { exact: true });
  await expect(selector).toHaveValue(design.id);
  return { selector, writes, wedding };
}

test('Mobile invitation opens through the footer without sandbox stylesheet callbacks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Reproduce WebKit's script-free frame behavior on the Chromium test runner.
  // The parent frame load still fires, but links added afterwards cannot notify JS.
  await page.addInitScript(() => {
    function intercept(event: Event) {
      const frame = event.target as HTMLIFrameElement;
      if (frame?.tagName !== 'IFRAME') return;
      // Chromium can initialize the Live Preview on its initial about:blank,
      // before navigation replaces its document and attached listeners.
      if (frame.title === 'Live Preview') {
        frame.contentDocument?.addEventListener('load', intercept, true);
        return;
      }
      if (!frame.matches('[data-studio-main],[data-studio-closing]') || frame.dataset.testIntercepted) return;
      frame.dataset.testIntercepted = 'true';
      frame.contentDocument?.addEventListener('load', load => {
        if ((load.target as Element)?.tagName === 'LINK') load.stopImmediatePropagation();
      }, true);
    }
    document.addEventListener('load', intercept, true);
  });
  const { writes } = await editSample(page, 'istudio-lago');
  await page.getByRole('button', { name: 'Open mobile preview' }).click();
  const live = page.frameLocator('iframe[title="Live Preview"]');
  const main = live.locator('iframe[data-studio-main]');
  await expect(main).toHaveAttribute('sandbox', 'allow-same-origin');
  await expect(main).toHaveAttribute('data-test-intercepted', 'true');
  await expect(live.locator('[data-cinematic-open]')).toBeVisible();
  await expect(live.getByText(/Preparing your invitation/)).toHaveCount(0);
  const poster = main.contentFrame().locator('img[src$="/posters/lago.webp"]').first();
  await expect.poll(() => poster.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await expect(main.contentFrame().locator('video')).toHaveCount(0);
  await live.locator('[data-cinematic-open]').click();
  await expect(main.contentFrame().locator('img[src$="/posters/lake.webp"]').first()).toBeAttached();
  await expect(main.contentFrame().locator('[data-chapter="venue"]')).toBeAttached();
  await expect(live.locator('#rsvp form')).toHaveCount(1);
  const closing = live.locator('iframe[data-studio-closing]');
  await expect(closing).toHaveAttribute('sandbox', 'allow-same-origin');
  await expect(closing).toHaveAttribute('data-test-intercepted', 'true');
  await expect(closing.contentFrame().locator('[data-chapter="footer"]')).toBeAttached();
  expect(writes).toHaveLength(0);
});

test('An empty Peony override loads while a missing required stylesheet exits preparation', async ({ page }) => {
  await page.route(/^https:\/\//, route => route.abort());
  await page.route('**/api/**', route => route.fulfill({ json: {} }));
  await page.goto('/preview/cinematic/istudio-peony');
  await expect(page.locator('[data-cinematic-open]')).toBeVisible();
  await page.route('**/templates/cinematic/istudio/common.css*', route =>
    route.fulfill({ status: 404, contentType: 'text/html', body: 'Missing' }));
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'opening artwork is unavailable' })).toBeVisible();
  await expect(page.getByText(/Preparing your invitation/)).toHaveCount(0);
  await expect(page.locator('[data-cinematic-open]')).toHaveCount(0);
});

test('Builder keeps the whole phone visible with only Desktop View above it', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1024, height: 600 });
  const { selector, writes } = await editSample(page, 'istudio-noisette-save-the-date');
  const panel = page.locator('[data-preview-panel]');
  const live = panel.frameLocator('iframe[title="Live Preview"]');
  const desktop = panel.getByRole('link', { name: 'Desktop View' });
  await expect(desktop).toHaveAttribute('href', /\/preview\?preview=desktop-/);
  await expect(panel.locator('button, [data-signature-layout]')).toHaveCount(0);
  await expect(page.locator('[data-signature-layout]')).toHaveCount(1);
  await expect(live.locator('[data-cinematic-open]')).toBeVisible();
  async function checkFit(width: number, height: number) {
    await page.setViewportSize({ width, height });
    for (const fraction of [0, .5, 1]) {
      await page.evaluate(position => window.scrollTo({
        top: (document.documentElement.scrollHeight - window.innerHeight) * position, behavior: 'instant',
      }), fraction);
      await expect.poll(() => panel.evaluate(card => {
        const device = card.querySelector('[data-preview-device]')!;
        const frame = device.querySelector('iframe')!;
        const phone = device.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        const screen = frame.getBoundingClientRect();
        const status = frame.previousElementSibling!.getBoundingClientRect();
        const home = frame.nextElementSibling!.getBoundingClientRect();
        const controls = [...card.querySelectorAll<HTMLElement>('button, a')].filter(el => el.offsetWidth);
        return {
          logicalSize: [frame.clientWidth, frame.clientHeight],
          fits: box.top >= 0 && box.bottom <= innerHeight + 1 && phone.top >= box.top &&
            phone.left >= box.left && phone.right <= box.right && phone.bottom <= box.bottom &&
            phone.height >= 400 && screen.width >= 180 && Math.abs(phone.width / phone.height - 416 / 846) < .001,
          unobstructed: status.bottom <= screen.top + 1 && home.top >= screen.bottom - 1 &&
            [screen.top + 2, screen.bottom - 2].every(y => document.elementFromPoint(screen.left + screen.width / 2, y) === frame),
          reachable: controls.length === 1 && controls.every(el => {
            const rect = el.getBoundingClientRect();
            return rect.top >= 0 && rect.bottom <= phone.top + 1 && rect.left >= 0 && rect.right <= innerWidth &&
              el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
          }),
          noOverflow: document.documentElement.scrollWidth <= innerWidth,
        };
      }), { message: width + '×' + height + ' at scroll fraction ' + fraction })
        .toEqual({ logicalSize: [390, 736], fits: true, unobstructed: true, reachable: true, noOverflow: true });
    }
  }
  await checkFit(1024, 600);
  await checkFit(1280, 540);
  await page.locator('[data-signature-layout]').getByRole('button', { name: 'Full invitation' }).click();
  await expect(live.locator('#rsvp form')).toBeAttached();
  await checkFit(1280, 720);
  await checkFit(1920, 1080);
  await selector.selectOption('cinematic-wisteria');
  await expect(panel.locator('button, [data-signature-layout]')).toHaveCount(0);
  await live.locator('[data-cinematic-invitation="wisteria"] [data-cinematic-open]').first().click();
  await expect(live.locator('[data-cinematic-phase="open"]')).toBeVisible();
  await page.getByRole('button', { name: 'Opening Card' }).click();
  await expect(live.locator('[data-cinematic-phase="closed"]')).toBeVisible();
  await checkFit(1024, 600);
  await checkFit(1440, 900);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'Open mobile preview' }).click();
  await expect(page.getByRole('button', { name: 'Close mobile preview' })).toBeInViewport();
  await expect(page.locator('iframe[title="Live Preview"]')).toBeInViewport();
  await page.getByRole('button', { name: 'Close mobile preview' }).click();
  expect(writes).toHaveLength(0);
});

for (const cover of ['rideau', 'dentelle']) {
  test(cover + ' short cover keeps its opt-in wedding layout after save and reload', async ({ page }) => {
    test.setTimeout(60000);
    const slug = 'istudio-' + cover + '-save-the-date';
    const { selector, writes, wedding } = await editSample(page, slug);
    const preview = page.frameLocator('iframe[title="Live Preview"]');
    const controls = page.locator('[data-signature-layout]');
    await expect(controls).toContainText('Announcement only');
    await expect(controls.getByRole('link', { name: /Full sample/ })).toHaveAttribute('href', '/preview/cinematic/' + slug + '?layout=full');
    await controls.getByRole('button', { name: 'Full invitation' }).click();
    await expect(selector).toHaveValue('cinematic-' + slug);
    await expect(selector.locator('option:checked')).not.toContainText('Save the Date');
    await expect(preview.locator('#rsvp form')).toHaveCount(1);
    await expect(preview.locator('[data-studio-details]')).toContainText(wedding.story);
    await expect(preview.locator('body')).not.toContainText('Signature invitation layout');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    expect(writes[0].template_style).toBe('cinematic-' + slug);
    expect(writes[0]).not.toHaveProperty('is_save_the_date');
    expect(JSON.stringify(writes[0].faq_items)).toContain('Signature invitation layout');
    expect(writes[0].story).toBe(wedding.story);
    await page.reload();
    await page.getByRole('button', { name: 'Layout', exact: true }).click();
    await expect(controls.getByRole('button', { name: 'Full invitation' })).toHaveAttribute('aria-pressed', 'true');
    await expect(preview.locator('[data-cinematic-open]')).not.toHaveAttribute('aria-label', /Save the Date/);
    await controls.getByRole('button', { name: 'View sections' }).click();
    await expect(preview.locator('#rsvp form')).toHaveCount(1);
    await controls.getByRole('button', { name: 'Save the date' }).click();
    await preview.locator('[data-cinematic-open]').click();
    await expect(preview.locator('[data-studio-details]')).toBeVisible();
    await expect(preview.locator('#rsvp')).toHaveCount(0);
    await expect(preview.locator('[data-studio-details]')).not.toContainText(wedding.story);
    expect(writes).toHaveLength(1);
  });
}

test('Full sample carries only the chosen layout into a new builder session', async ({ page }) => {
  const slug = 'istudio-dentelle-save-the-date';
  const { writes, wedding } = await editSample(page, slug);
  await page.goto('/preview/cinematic/' + slug);
  await page.getByRole('link', { name: 'Full invitation →' }).click();
  await expect(page).toHaveURL(/layout=full/);
  await page.getByRole('button', { name: 'Open Lace & Silver', exact: true }).click();
  const sample = page.frameLocator('iframe[data-studio-main]');
  await expect(sample.locator('[data-chapter="timeline"]')).toBeAttached();
  await expect(sample.locator('[data-chapter="footer"]')).toBeAttached();
  const use = page.getByRole('link', { name: 'Use Template' });
  await expect(use).toHaveAttribute('href', /cinematic-istudio-dentelle-save-the-date/);
  await use.click();
  await expect(page).toHaveURL(/\/builder\?.*intent=use-template/);
  await page.getByRole('button', { name: 'Layout', exact: true }).click();
  const controls = page.locator('[data-signature-layout]');
  await expect(controls.getByRole('button', { name: 'Full invitation' })).toHaveAttribute('aria-pressed', 'true');
  await controls.getByRole('button', { name: 'View sections' }).click();
  const preview = page.frameLocator('iframe[title="Live Preview"]');
  await expect(preview.locator('#rsvp form')).toHaveCount(1);
  await expect(preview.locator('[data-studio-details]')).not.toContainText(wedding.story);
  await expect(preview.frameLocator('[data-studio-main]').locator('body')).not.toContainText(/Charlotte|Oliver/);
  expect(writes).toHaveLength(0);
});

test('View sections keeps the welcome chapter at the top as the live frame finishes sizing', async ({ page }) => {
  const { selector } = await editSample(page, 'istudio-noisette');
  const preview = page.frameLocator('iframe[title="Live Preview"]');
  for (const slug of ['istudio-noisette', 'istudio-couture']) {
    await selector.selectOption('cinematic-' + slug);
    const invitation = preview.locator(`[data-cinematic-invitation="${slug}"]`);
    await expect(invitation.locator('[data-cinematic-open]')).toBeVisible();
    await page.locator('[data-signature-layout]').getByRole('button', { name: 'View sections' }).click();
    const scene = invitation.locator('iframe[data-studio-main]');
    await expect(scene.contentFrame().locator('[data-chapter="welcome"]')).toBeAttached();
    await expect.poll(() => scene.evaluate(async el => {
      const doc = (el as HTMLIFrameElement).contentDocument!;
      await doc.fonts.ready;
      await new Promise(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      const welcome = doc.querySelector('[data-chapter="welcome"]')!;
      return Math.abs(el.getBoundingClientRect().top + welcome.getBoundingClientRect().top);
    })).toBeLessThan(80);
  }
});

for (const width of [390, 1440]) {
  test('Signature builder switches paired layouts and jumps to the wedding sections at ' + width, async ({ page }) => {
    test.setTimeout(90000);
    await page.setViewportSize({ width, height: 900 });
    const { selector, writes, wedding } = await editSample(page, 'istudio-noisette-save-the-date');
    const controls = page.locator('[data-signature-layout]');
    await expect(controls).toContainText('Announcement only');
    const preview = page.frameLocator('iframe[title="Live Preview"]');
    const returnToEditor = async () => {
      if (width >= 1024) return;
      const close = page.getByRole('button', { name: 'Close mobile preview' });
      await expect(close).toBeInViewport();
      await expect(controls).toHaveCount(1);
      await expect(page.locator('[data-preview-device]')).toHaveCount(0);
      await expect.poll(() => page.locator('iframe[title="Live Preview"]').evaluate(frame =>
        frame.clientWidth === innerWidth && frame.clientHeight > innerHeight - 100)).toBe(true);
      await close.click();
      await expect(page.locator('iframe[title="Live Preview"]')).toHaveCount(0);
    };
    if (width < 1024) {
      await page.getByRole('button', { name: 'Open mobile preview' }).click();
      await returnToEditor();
    }
    const families = width === 390 ? ['noisette'] : ['noisette', 'vesper', 'verona', 'lago', 'cygne'];
    for (const family of families) {
      const style = 'cinematic-istudio-' + family;
      if (family !== 'noisette') await selector.selectOption(style + '-save-the-date');
      await expect(controls.getByRole('link', { name: /Full sample/ })).toHaveAttribute('href', '/preview/cinematic/istudio-' + family);
      await controls.getByRole('button', { name: 'Full invitation' }).click();
      await expect(selector).toHaveValue(style);
      await expect(preview.locator('[data-cinematic-phase="open"]')).toHaveAttribute('data-cinematic-invitation', 'istudio-' + family);
      await expect(preview.locator('#rsvp form')).toHaveCount(1);
      await expect(preview.locator('[data-studio-details]')).toContainText(wedding.story);
      await expect.poll(() => preview.locator('html').evaluate(el => el.ownerDocument.defaultView!.scrollY)).toBeGreaterThan(100);
      await returnToEditor();
      await controls.getByRole('button', { name: 'Opening Card' }).click();
      await expect(preview.locator('[data-cinematic-open]')).toBeVisible();
      await returnToEditor();
      await controls.getByRole('button', { name: 'View sections' }).click();
      await expect(preview.locator('#rsvp form')).toHaveCount(1);
      await returnToEditor();
      await controls.getByRole('button', { name: 'Save the date' }).click();
      await expect(selector).toHaveValue(style + '-save-the-date');
      await expect(preview.locator('[data-cinematic-invitation]')).toHaveAttribute('data-cinematic-invitation', 'istudio-' + family + '-save-the-date');
      await preview.locator('[data-cinematic-open]').click();
      await expect(preview.locator('[data-studio-details]')).toBeVisible();
      await expect(preview.locator('#rsvp')).toHaveCount(0);
    }
    expect(writes).toHaveLength(0);
  });
}

for (const revert of [false, true]) {
  test('Legacy announcement stays restricted except on explicit conversion, revert=' + revert, async ({ page }) => {
    const { writes } = await editSample(page, 'istudio-noisette-save-the-date', true);
    const controls = page.locator('[data-signature-layout]');
    const preview = page.frameLocator('iframe[title="Live Preview"]');
    await expect(controls).toContainText('Announcement only');
    await controls.getByRole('button', { name: 'Full invitation' }).click();
    await expect(preview.locator('#rsvp form')).toHaveCount(1);
    if (revert) {
      await controls.getByRole('button', { name: 'Save the date' }).click();
      await expect(controls).toContainText('Announcement only');
      await expect(preview.locator('#rsvp')).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await expect.poll(() => writes.length).toBe(1);
    if (revert) expect(writes[0]).not.toHaveProperty('is_save_the_date');
    else expect(writes[0].is_save_the_date).toBe(false);
  });
}

test('Leaving and re-selecting a legacy conversion does not authorize an ordinary save', async ({ page }) => {
  const { selector, writes } = await editSample(page, 'istudio-noisette-save-the-date', true);
  const controls = page.locator('[data-signature-layout]');
  await controls.getByRole('button', { name: 'Full invitation' }).click();
  await expect(selector).toHaveValue('cinematic-istudio-noisette');
  await selector.selectOption('cinematic-istudio-verona');
  await expect(controls).toContainText('Announcement only');
  await selector.selectOption('cinematic-istudio-noisette');
  await expect(controls).toContainText('Announcement only');
  await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0].template_style).toBe('cinematic-istudio-noisette');
  expect(writes[0]).not.toHaveProperty('is_save_the_date');
});
