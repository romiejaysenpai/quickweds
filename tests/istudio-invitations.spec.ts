import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  await page.route(/^https:\/\//, route => route.fulfill({ body: '' }));
});

for (const width of [320, 1440]) {
  test(`Signature collection preserves its 22 renamed designs and full covers at ${width}px`, async ({ page }) => {
    const selection = CINEMATIC_INVITATIONS.filter(design => design.renderer === 'istudio');
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/templates/cinematic?collection=signature');
    const collection = page.locator('section[aria-labelledby="cinematic-catalog-title"]');
    const cards = collection.getByRole('article');
    await expect(cards).toHaveCount(22);
    await expect(cards.locator('h3')).toHaveText(selection.map(design => design.name));
    await expect(collection.getByRole('button', { name: 'Signature collection' })).toHaveAttribute('aria-pressed', 'true');
    const first = cards.first();
    const cover = first.locator('img');
    await expect(cover).toHaveCSS('object-fit', 'contain');
    await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(390);
    const size = await cover.boundingBox();
    expect(size!.height / size!.width).toBeCloseTo(844 / 390, 1);
    expect(await cards.evaluateAll(items => items.filter(item => item.getBoundingClientRect().top === items[0].getBoundingClientRect().top).length)).toBe(width === 320 ? 2 : 5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(first.getByRole('link', { name: 'Preview Blush Medallion cinematic invitation' })).toHaveAttribute('href', '/preview/cinematic/istudio-lustre');
    await expect(first.getByRole('link', { name: 'Use Template' })).toHaveAttribute('href', /cinematic-istudio-lustre/);
    await collection.getByRole('button', { name: 'All designs' }).click();
    await expect(cards).toHaveCount(CINEMATIC_INVITATIONS.length);
    await page.goBack();
    await expect(cards).toHaveCount(22);
    await page.reload();
    await expect(cards).toHaveCount(22);
  });
}

test('the embedded catalog has a Signature collection filter and direct link', async ({ page }) => {
  await page.goto('/templates');
  const collection = page.locator('section[aria-labelledby="cinematic-catalog-title"]');
  await collection.getByRole('button', { name: 'Signature collection' }).click();
  await expect(collection.getByRole('article')).toHaveCount(22);
  await expect(collection.getByRole('link', { name: /View collection/ })).toHaveAttribute('href', '/templates/cinematic?collection=signature');
  await collection.getByRole('button', { name: 'All designs' }).click();
  await expect(collection.getByRole('article')).toHaveCount(CINEMATIC_INVITATIONS.length);
});

test('Villa Serenata plays both opening layers and the sample cannot send a reply', async ({ page, browserName }) => {
  const writes: string[] = [];
  page.on('request', req => { if (req.method() === 'POST' && req.url().includes('/api/')) writes.push(req.url()); });
  await page.goto('/preview/cinematic/istudio-lago', { waitUntil: 'domcontentloaded' });
  const frame = page.locator('[data-cinematic-invitation] iframe');
  await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
  await page.locator('[data-cinematic-open]').press('Enter');
  const invitation = frame.contentFrame();
  const layers = invitation.locator('video[data-film]');
  await expect(layers).toHaveCount(2);
  await expect.poll(() => layers.evaluateAll((videos, webkit) => videos.filter(video => {
    const layer = video as HTMLVideoElement;
    if (!layer.currentTime || layer.paused || layer.hasAttribute('controls')) return false;
    if (!webkit) return !layer.controls;
    // WebKit forces controls on the player even with no controls attribute.
    // Both decoders must be hidden and their canvas frames actually shown.
    const surface = layer.previousElementSibling as HTMLElement | null;
    return layer.hidden && !layer.getClientRects().length && surface?.tagName === 'IMG' &&
      surface.offsetWidth > 0 && surface.offsetHeight > 0 && surface.style.backgroundImage.includes('-webkit-canvas');
  }).length, browserName === 'webkit')).toBe(2);
  await page.getByRole('button', { name: 'Skip opening' }).click();
  await expect(invitation.locator('form, script, iframe, body [href]:not(image)')).toHaveCount(0);
  await expect(invitation.locator('head link[rel="stylesheet"][href^="/templates/cinematic/istudio/"]')).toHaveCount(2);
  const reply = invitation.locator('[data-action="reply"]').first();
  await reply.evaluate(async el => {
    const doc = el.ownerDocument;
    await Promise.all(Array.from(doc.images).filter(img => img.loading !== 'lazy').map(img => img.decode()));
    await doc.fonts.ready;
  });
  await expect(async () => {
    await reply.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(reply).toBeInViewport({ timeout: 500 });
  }).toPass({ timeout: 5000 });
  // Schedule frame callbacks from the parent. The invitation sandbox blocks scripts.
  await frame.evaluate(async frame => {
    const el = (frame as HTMLIFrameElement).contentDocument!.querySelector('[data-action="reply"]')!;
    const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(resolve));
    // Let the intersection observer start the chapter reveal. Only finite
    // animations on the button and its ancestors can delay this click.
    await nextFrame();
    await nextFrame();
    const animations: Animation[] = [];
    for (let node: Element | null = el; node; node = node.parentElement) {
      animations.push(...node.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime)));
    }
    await Promise.all(animations.map(animation => animation.finished));
    await nextFrame();
  });
  // Tap the visible button center regardless of which document receives it.
  const box = (await reply.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByText('Sample invitation. No reply was sent.')).toBeVisible();
  expect(writes).toEqual([]);
  await expect(page.getByRole('link', { name: 'Use Template' })).toHaveAttribute('href', /cinematic-istudio-lago/);
});

test('The script-free action fallback tracks the visible photo stack and keyboard controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    // Simulate WebKit suppressing detached frame callbacks on Chromium too.
    document.addEventListener('load', event => {
      const frame = event.target;
      if (!(frame instanceof HTMLIFrameElement) || !frame.matches('[data-studio-main]') || !frame.contentDocument) return;
      const prototype = Object.getPrototypeOf(frame.contentDocument.createElement('span')) as HTMLSpanElement;
      const dispatch = prototype.dispatchEvent;
      prototype.dispatchEvent = function (event) { return !this.isConnected || dispatch.call(this, event); };
    }, true);
  });
  await page.goto('/preview/cinematic/istudio-rotonda');
  await page.locator('[data-cinematic-open]').click();
  const frame = page.locator('iframe[data-studio-main]');
  await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
  const scene = frame.contentFrame();
  const previous = page.getByRole('button', { name: 'Previous photograph' });
  await expect(previous).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Next photograph' })).toHaveCount(1);
  await expect(scene.locator('[data-action="photo-next"]').first()).toHaveAttribute('aria-hidden', 'true');
  await previous.press('Space');
  await expect(scene.locator('body')).toHaveAttribute('data-slide-index', '3');
  const dot = page.getByRole('button', { name: 'Photograph 3 of 4' });
  await dot.press('Enter');
  await expect(dot).toHaveAttribute('aria-current', 'true');
  await expect(scene.locator('body')).toHaveAttribute('data-slide-index', '2');
  await page.setViewportSize({ width: 320, height: 740 });
  const front = scene.locator('[data-action="photo-next"]').first();
  await front.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect.poll(() => frame.evaluate(element => {
    const doc = (element as HTMLIFrameElement).contentDocument!;
    const source = doc.querySelector('[data-action="photo-next"]')!.getBoundingClientRect();
    const button = document.querySelector('[data-studio-action="photo-next"]')!.getBoundingClientRect();
    return Math.abs(source.x - button.x) + Math.abs(source.y + element.getBoundingClientRect().y - button.y);
  })).toBeLessThan(2);
  // The left edge of the front card overlaps the previous photograph.
  const box = (await front.boundingBox())!;
  await page.mouse.click(box.x + 12, box.y + box.height / 2);
  await expect(scene.locator('body')).toHaveAttribute('data-slide-index', '3');
  await expect(page.getByRole('button', { name: 'Photograph 4 of 4' })).toHaveAttribute('aria-current', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('Velvet Overture skips the opening film with reduced motion at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/preview/cinematic/istudio-rideau-save-the-date', { waitUntil: 'domcontentloaded' });
  const invitation = page.frameLocator('[data-cinematic-invitation] iframe');
  const open = page.locator('[data-cinematic-open]');
  await expect(open).toBeVisible();
  await open.click();
  await expect(page.locator('[data-cinematic-phase="open"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Skip opening' })).toHaveCount(0);
  await expect(invitation.locator('[data-action="calendar"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test('The Bridal Edit directly shows only personalized text, including literal markup, without sample portraits', async ({ page }) => {
  const wedding = weddingForTemplate('minimal', {
    id: 'preview', template_style: 'cinematic-istudio-amara', bride_name: 'Alice <script>hi</script>',
    groom_name: 'Christopher', hero_image: '', couple_photo: '', gallery_images: '[]',
  });
  await page.addInitScript(wedding => {
    sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: Date.now() }));
  }, wedding);
  await page.goto('/preview?preview=qa', { waitUntil: 'domcontentloaded' });
  const invitation = page.frameLocator('[data-cinematic-invitation="istudio-amara"] iframe[data-studio-main]');
  await expect(invitation.locator('html[data-personal][data-no-photo]')).toHaveCount(1);
  await expect(invitation.locator('body')).toContainText(wedding.bride_name);
  await expect(invitation.locator('body')).toContainText(wedding.groom_name);
  await expect(invitation.locator('script, img[data-photo], form')).toHaveCount(0);
  await expect(page.locator('[data-cinematic-open]')).toHaveCount(0);
  await expect(page.locator('[data-studio-details]')).toBeVisible();
});

for (const slug of ['valse', 'peony', 'rideau-save-the-date', 'verona', 'verona-save-the-date', 'riviera']) {
  test(`${slug} keeps personalized cover text within the viewport`, async ({ page }) => {
    const design = CINEMATIC_INVITATIONS.find(item => item.slug === 'istudio-' + slug)!;
    const [width, height] = slug === 'riviera' ? [1366, 768] : [360, 740];
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const wedding = weddingForTemplate(design.templateId, {
      id: 'preview', template_style: design.id, bride_name: 'Gwendolyn Francesca', groom_name: 'Theodore Alessandro',
      venue_name: 'Sunset Gardens at the Langham of New York', venue_address: 'Manila',
      hero_image: '', couple_photo: '', gallery_images: '[]',
    });
    await page.addInitScript(wedding => {
      sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: Date.now() }));
    }, wedding);
    await page.goto('/preview?preview=qa', { waitUntil: 'domcontentloaded' });
    const root = page.locator(`[data-cinematic-invitation="${design.slug}"]`);
    const open = root.locator('[data-cinematic-open]');
    await open.waitFor();
    if (slug === 'riviera') {
      await open.click();
      await expect(root).toHaveAttribute('data-cinematic-phase', 'open');
    }
    const frame = root.locator('iframe[data-studio-main]').contentFrame();
    const target = slug === 'riviera' ? frame.getByText(/with love, we invite/i)
      : frame.locator('[data-couple]').filter({ hasText: wedding.bride_name }).last();
    await expect(target).toBeAttached();
    await expect.poll(() => target.evaluate(async el => {
      const doc = el.ownerDocument;
      await doc.fonts.ready;
      const range = doc.createRange();
      range.selectNodeContents(el);
      const bounds = range.getBoundingClientRect();
      return bounds.width > 0 && bounds.left >= -1 && bounds.top >= -1
        && bounds.right <= doc.documentElement.clientWidth + 1 && bounds.bottom <= doc.defaultView!.parent.innerHeight + 1;
    })).toBe(true);
  });
}

for (const width of [390, 1366]) {
  test(`Signature sample flows from cover to footer on the parent page at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/preview/cinematic/istudio-lustre', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-cinematic-open]').click();
    const sandbox = page.locator('iframe[data-studio-main]');
    const invitation = sandbox.contentFrame();
    const footer = invitation.locator('footer[data-chapter="footer"]');
    await expect(footer).toContainText('Made with QuickWeds');
    await expect.poll(() => sandbox.evaluate(el => el.clientHeight)).toBeGreaterThan(2400);
    await expect.poll(() => footer.evaluate(el => {
      el.scrollIntoView({ block: 'end', behavior: 'instant' });
      const frame = el.ownerDocument.defaultView!.frameElement!;
      const bottom = el.getBoundingClientRect().bottom + frame.getBoundingClientRect().top;
      return bottom > 0 && bottom <= window.parent.innerHeight + 1;
    })).toBe(true);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(1500);
    await expect.poll(() => sandbox.evaluate(el => {
      const doc = (el as HTMLIFrameElement).contentDocument!;
      return doc.defaultView!.scrollY === 0 && doc.documentElement.scrollHeight - el.clientHeight <= 2;
    })).toBe(true);
    await expect(page.locator('[data-studio-details]')).toHaveCount(0);
  });
}

for (const [slug, width] of [['istudio-verona', 320], ['istudio-noisette', 390]] as const) {
  test(`${slug} honors gallery layout changes, photo order and caption gaps at ${width}px`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const design = CINEMATIC_INVITATIONS.find(item => item.slug === slug)!;
    const photo = new URL('/templates/cinematic/assets/1d5c736d20452137.jpg', baseURL).href;
    const tall = new URL('/templates/cinematic/istudio/assets/1571f7d14ebbc07b932e18db.webp', baseURL).href;
    const captions = ['', 'Our trip', '', 'The proposal', 'Engaged'];
    const wedding = weddingForTemplate(design.templateId, {
      id: 'preview', template_style: design.id, hero_image: '', couple_photo: slug === 'istudio-verona' ? photo + '?couple' : '',
      reception_venue_name: 'Glass Canopy', reception_venue_photos: [tall + '?venue', photo + '?venue'],
      invitation_image: tall + '?scan', gift_qr_image: '',
    });
    let revision = 0;
    function update(layout: string, count = 5, captioned = true) {
      const gallery = Array.from({ length: count }, (_, i) => photo + '?memory=' + i);
      const notes = captioned ? [{ question: 'Photo captions', answer: captions.join('\n') }] : [];
      return { type: 'UPDATE_PREVIEW', previewRevision: ++revision, gallery,
        wedding: { ...wedding, gallery_layout: layout, gallery_images: JSON.stringify(gallery), faq_items: notes } };
    }
    await page.addInitScript(data => sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify(data)), update('auto'));
    await page.goto('/preview?preview=qa', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-cinematic-open]').click();
    const scene = page.frameLocator('iframe[data-studio-main]');
    const memories = page.locator('[data-invitation-field="gallery_images"] .qw-content-photos');
    const scan = page.locator('[data-invitation-field="invitation_image"] img');
    await expect(scan).toHaveCSS('object-fit', 'contain');
    await expect(scan).toHaveCSS('max-height', 'none');
    if (slug === 'istudio-verona') {
      await expect(scene.locator('[data-chapter="gallery"] img[data-photo]')).toHaveAttribute('src', photo + '?couple');
      const venue = scene.locator('img[data-venue-photo="1"]');
      await expect(venue).toHaveAttribute('src', tall + '?venue');
      await expect.poll(() => venue.evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.height > 0 && r.height <= 256 && r.width <= innerWidth && Math.abs(r.left + r.right - innerWidth) < 2;
      })).toBe(true);
      await expect(page.locator('[data-studio-details] [data-invitation-venue="reception"] img')).toHaveCount(1);
    }

    for (const layout of ['auto', 'bento', 'vertical', 'horizontal', 'grid']) {
      const data = update(layout);
      if (layout !== 'auto') await page.evaluate(payload => window.postMessage(payload, location.origin), data);
      await expect(memories).toHaveAttribute('data-gallery-layout', layout);
      const geometry = await memories.evaluate(async gallery => {
        gallery.scrollIntoView({ block: 'center', behavior: 'instant' });
        const images = [...gallery.querySelectorAll('img')];
        images.forEach(image => { image.loading = 'eager'; });
        await Promise.all(images.map(image => image.decode()));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const box = gallery.getBoundingClientRect();
        return {
          width: box.width, center: Math.abs(box.left + box.right - innerWidth),
          overflow: document.documentElement.scrollWidth - innerWidth,
          photos: images.map(image => {
            const r = image.getBoundingClientRect();
            return { src: image.src, caption: image.nextElementSibling?.textContent || '', width: r.width,
              x: r.x - box.x, y: r.y - box.y, height: r.height };
          }),
        };
      });
      const { photos } = geometry;
      expect(geometry.center).toBeLessThan(2);
      expect(geometry.overflow).toBeLessThanOrEqual(1);
      expect(photos.map(p => p.src)).toEqual(data.gallery);
      expect(photos.map(p => p.caption)).toEqual(captions);
      if (layout === 'bento') expect(photos[0].width).toBeGreaterThan(photos[1].width * 1.5);
      if (layout === 'vertical') expect(photos.every((p, i) => p.width >= geometry.width * .95 &&
        (!i || p.y >= photos[i - 1].y + photos[i - 1].height))).toBe(true);
      if (layout === 'horizontal') {
        expect(photos.every(p => p.y === photos[0].y)).toBe(true);
        await expect(memories).toHaveCSS('scroll-snap-type', 'x mandatory');
        await memories.evaluate(el => { el.scrollLeft = el.clientWidth; });
        await expect.poll(() => memories.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
      }
      if (layout === 'grid' || layout === 'auto') {
        expect(photos[0].y).toBe(photos[1].y);
        expect(photos.every(p => Math.abs(p.width - photos[0].width) < 1 && Math.abs(p.height - photos[0].height) < 1)).toBe(true);
        expect(Math.abs(2 * photos[4].x + photos[4].width - geometry.width)).toBeLessThan(2);
      }
    }

    for (const [layout, expected, count] of [['film', 'horizontal', 2], ['masonry', 'bento', 10], ['grid', 'grid', 1]] as const) {
      const data = update(layout, count, false);
      await page.evaluate(payload => window.postMessage(payload, location.origin), data);
      await expect(memories).toHaveAttribute('data-gallery-layout', expected);
      await expect(memories.locator('img')).toHaveCount(count);
      expect(await memories.locator('img').evaluateAll(images => images.map(img => img.getAttribute('src')))).toEqual(data.gallery);
    }
    if (slug === 'istudio-noisette') {
      const sparse = update('auto', 2, false);
      await page.evaluate(payload => window.postMessage(payload, location.origin), sparse);
      await expect(scene.locator('img[data-photo]')).toHaveCount(1);
      await expect(scene.locator('img[data-photo]')).toHaveAttribute('src', sparse.gallery[0]);
      await expect(memories.locator('img')).toHaveAttribute('src', sparse.gallery[1]);
    }
  });
}

for (const hidden of [true, false]) {
  test(`Signature full wedding program, native RSVP and footer branding hidden=${hidden}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const wedding = weddingForTemplate('classic', {
      id: 'preview', template_style: 'cinematic-istudio-lustre', wedding_date: '2073-11-17',
      rsvp_deadline: '2073-10-01', gallery_images: '[]', hero_image: '', couple_photo: '',
      program_timeline: '4:30 PM - Vows | Family gathering\n6:00 PM - Dinner | By the sea',
      reception_venue_name: 'Ocean Room', reception_venue_address: 'Coastal Drive',
      reception_maps_link: 'https://example.test/reception', hide_quickweds_branding: hidden,
      faq_items: [{ question: 'Invitation wording', answer: 'Please join our families at the shore.' }],
    });
    await page.addInitScript(wedding => {
      const update = { type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: Date.now() };
      sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify(update));
    }, wedding);
    await page.goto('/preview?preview=qa', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-cinematic-open]').click();
    const front = page.frameLocator('iframe[data-studio-main]');
    await expect(front.locator('[data-chapter="welcome"]')).toContainText('Please join our families at the shore.');
    await expect(front.locator('[data-row="events"]')).toHaveCount(2);
    await expect(front.locator('[data-event-index="1"]')).toContainText('By the sea');
    await expect(front.locator('[data-row="venues"]')).toHaveCount(2);
    const reception = front.locator('[data-invitation-venue="reception"]');
    await expect(reception).toContainText('Ocean Room');
    await expect(reception.locator('[data-action="map"]')).toHaveAttribute('data-directions', 'https://example.test/reception');
    const seconds = front.locator('[data-count="seconds"]');
    const initial = await seconds.textContent();
    await expect.poll(() => seconds.textContent()).not.toBe(initial);
    await expect(front.locator('[data-chapter="reply"]')).toContainText('October 1, 2073');
    await expect(front.locator('form, input, script')).toHaveCount(0);
    await expect(page.locator('#rsvp form')).toHaveCount(1);
    await expect(page.locator('[data-studio-details] [data-invitation-field="invitation wording"], [data-studio-details] #timeline, [data-studio-details] #venue')).toHaveCount(0);
    const closing = page.frameLocator('iframe[data-studio-closing]');
    await expect(closing.locator('[data-chapter="closing"]')).toContainText(wedding.bride_name);
    await expect(closing.locator('[data-action="quickweds"]')).toHaveCount(hidden ? 0 : 1);
    await expect(closing.locator('[data-action="quickweds-facebook"], [data-action="quickweds-whatsapp"]')).toHaveCount(hidden ? 0 : 2);
    await expect(page.locator('[data-studio-details] footer')).toHaveCount(0);
    await expect(page.locator('[data-studio-closing]')).toHaveAttribute('sandbox', 'allow-same-origin');
  });
}
