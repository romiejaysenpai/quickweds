import { expect, test, type Page } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  await page.route(/^https:\/\//, route => route.fulfill({ body: '' }));
});

const guidance = 'The evening will be outdoors. Bring a light wrap.';
const reference = '/templates/elements/attire/attire-filipiniana-base-v1.webp';
const configured = JSON.stringify({
  v: 3,
  sponsors: { attire: 'Barong and gown', color: '#E2CEB7' },
  guests: { attire: 'Summer formal', color: '#718563', colors: ['#718563', '#A7C8BA'], notes: 'Choose garden shoes.',
    artwork: { style: 'filipino', dressColors: ['#A7C8BA'], referenceImage: reference, referenceCaption: 'Our inspiration' } },
  bridesmaids: { attire: 'Midi dresses', color: '#987E81' },
  groomsmen: { attire: 'Linen suits', color: '#B6A07E' },
});

async function personal(page: Page, slug: string, options: Record<string, unknown> = {}) {
  const design = CINEMATIC_INVITATIONS.find(item => item.slug === 'istudio-' + slug)!;
  const wedding = weddingForTemplate(design.templateId, {
    id: 'preview', template_style: design.id, wedding_date: '2073-11-17', hero_image: '', couple_photo: '',
    gallery_images: '[]', dress_code: configured, faq_items: [{ question: 'Attire guidance', answer: guidance }],
    ...options,
  });
  await page.addInitScript(wedding => {
    const update = { type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: Date.now() };
    sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify(update));
  }, wedding);
  await page.goto('/preview?preview=qa', { waitUntil: 'domcontentloaded' });
  const root = page.locator('[data-cinematic-invitation="' + design.slug + '"]');
  if (!wedding.is_thank_you_mode) {
    await root.locator('[data-cinematic-open]').click();
    await expect(root.locator('[data-studio-main]').contentFrame().locator('html[data-flow]')).toBeAttached();
  }
  await expect(root.locator('[data-studio-details]')).toBeVisible();
  await expect(root.locator('[data-invitation-field="dress_code"], [data-invitation-attire]')).toHaveCount(0);
  return root;
}

for (const [slug, width] of [['cygne', 1440], ['lustre', 1440], ['verona', 320]] as const) {
  test(`Signature ${slug} uses a single native attire section sized to the card at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const root = await personal(page, slug);
    const main = root.locator('[data-studio-main]').contentFrame();
    await expect(main.locator('[data-chapter="dress"], [data-if="attire"], [data-row="colors"]')).toHaveCount(0);
    await expect(main.locator('body')).not.toContainText('Summer formal');
    const section = root.locator('#attire[data-wedding-section="AttireSection"]');
    await expect(section).toHaveCount(1);
    await expect(root.getByText(guidance, { exact: true })).toHaveCount(1);
    await expect(root.getByRole('heading', { name: 'Attire guidance' })).toHaveCount(0);
    for (const text of ['Barong and gown', 'Summer formal', 'Choose garden shoes.', 'Midi dresses', 'Linen suits']) {
      await expect(section.getByText(text, { exact: true })).toHaveCount(1);
    }
    const guests = section.locator('[data-attire-group="guests"]');
    await expect(guests.locator('[data-attire-artwork-style="filipino"]')).toHaveCount(1);
    await expect(guests.locator('[data-attire-reference] img')).toHaveAttribute('src', reference);
    await expect(guests.locator('[aria-label^="Wedding color:"]')).toHaveCount(2);
    const layout = await section.locator('[data-attire-group]').evaluateAll(cards => ({
      columns: new Set(cards.map(card => card.getBoundingClientRect().left)).size,
      allFit: cards.every(card => card.scrollWidth <= card.clientWidth + 1),
    }));
    expect(layout).toEqual({ columns: slug === 'cygne' ? 2 : 1, allFit: true });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (slug === 'lustre') {
      const paper = await main.locator('.t061-page').boundingBox();
      const details = await root.locator('[data-studio-details]').boundingBox();
      expect(details!.width).toBeCloseTo(paper!.width, 0);
      expect(details!.x).toBeCloseTo(paper!.x, 0);
    }
  });
}

test('Signature retains legacy guest attire without inventing optional groups', async ({ page }) => {
  const root = await personal(page, 'rideau-save-the-date', {
    faq_items: [{ question: 'Signature invitation layout', answer: 'cinematic-istudio-rideau-save-the-date' }],
    dress_code: 'Cocktail attire||#7F9DA7',
  });
  await expect(root.locator('#attire [data-attire-group]')).toHaveCount(2);
  await expect(root.locator('#attire [data-attire-group="guests"]')).toContainText('Cocktail attire');
  await expect(root.locator('#rsvp')).toHaveCount(1);
});

for (const [label, options] of Object.entries({
  empty: { dress_code: '  ' },
  disabled: { dress_code: '{}' },
  announcement: { is_save_the_date: true },
  thanks: { is_thank_you_mode: true },
})) {
  test(`Signature hides native and source dress panels for ${label} weddings`, async ({ page }) => {
    const root = await personal(page, 'lustre', options);
    await expect(root.locator('#attire, [data-attire-group]')).toHaveCount(0);
    await expect(root.getByText(guidance, { exact: true })).toHaveCount(['empty', 'disabled'].includes(label) ? 1 : 0);
    if (label !== 'thanks') await expect(root.locator('[data-studio-main]').contentFrame().locator('[data-chapter="dress"]')).toHaveCount(0);
  });
}

for (const slug of ['lustre', 'peony', 'rideau-save-the-date?layout=full']) {
  test(`Signature sample ${slug} replaces the dress chapter in place on desktop and mobile`, async ({ page }) => {
    await page.goto('/preview/cinematic/istudio-' + slug + '#sections', { waitUntil: 'domcontentloaded' });
    const frame = page.locator('iframe[data-studio-main]');
    const sample = frame.contentFrame();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
      await expect(page.locator('[data-studio-details]')).toHaveCount(0);
      await expect(page.locator('#attire[data-wedding-section="AttireSection"]')).toHaveCount(1);
      await expect(sample.locator('[data-chapter="dress"], script, form')).toHaveCount(0);
      await expect(sample.getByText(/^dress code$/i)).toHaveCount(0);
      await expect.poll(() => frame.evaluate(element => {
        const doc = (element as HTMLIFrameElement).contentDocument!;
        const slot = doc.querySelector('[data-studio-attire-slot]')?.getBoundingClientRect();
        const anchor = element.getBoundingClientRect();
        const attire = document.querySelector('#attire')?.parentElement?.getBoundingClientRect();
        const footer = doc.querySelector('footer')?.getBoundingClientRect();
        return !!(slot && attire && footer && slot.height > 400 && footer.top >= slot.bottom &&
          Math.abs(slot.top + anchor.top - attire.top) <= 1 && Math.abs(slot.height - attire.height) <= 1 &&
          Math.abs(slot.width - attire.width) <= 1 && Math.abs(slot.left + anchor.left - attire.left) <= 1);
      })).toBe(true);
    }
  });
}
