import { test, expect, type Page } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { TEMPLATES } from '../src/lib/template-catalog';
import { weddingForTemplate } from './fixtures/wedding-preview';

const referencePortraits = ['527cae37c07664145ae0fad1', 'cd9e48e8e70eb86ecb06253b'];
const designs = [...new Map([...CINEMATIC_INVITATIONS, ...CANVA_WEDDING_DESIGNS].map(design => [design.id, design])).values()];
test.use({ serviceWorkers: 'block' });
async function seed(page: Page, template: string, style: string, fields: Record<string, unknown> = {}) {
  const wedding = weddingForTemplate(template, { template_style: style, hero_image: '', couple_photo: '', gallery_images: '[]', ...fields });
  await page.goto('/preview?preview=footer-qa', { waitUntil: 'domcontentloaded' });
  await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:footer-qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: JSON.parse(wedding.gallery_images), previewRevision: Date.now() })), wedding);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-cinematic-invitation], [data-canva-wedding], [data-sofia-sand]').first()).toBeAttached();
  await expect(page.getByText('Preparing your invitation…', { exact: true })).toHaveCount(0);
  const phase = page.locator('[data-cinematic-phase]').first();
  if (await phase.count()) {
    if (await phase.getAttribute('data-cinematic-phase') === 'closed') {
      await page.locator('[data-cinematic-open]').filter({ visible: true }).first().click();
    }
    await expect(phase).toHaveAttribute('data-cinematic-phase', 'open');
    const turn = page.locator('[data-source-turn-page]').filter({visible:true}).last(); if (await turn.count()) await turn.click();
  }
}
async function setup(page: Page) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/api/**', route => route.fulfill({ json: { entries: [], photos: [] } }));
  await page.route('**/user-footer-*.svg', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="pink"/></svg>' }));
}
async function noReferencePortrait(page: Page, style?: string) {
  const design = CINEMATIC_INVITATIONS.find(design => design.id === style);
  // Compact Framer announcements are single closing cards rather than pages with a separate footer.
  const scope = design?.renderer === 'expanded' && design.format === 'save-the-date'
    ? page.locator('[data-pixaro-scene]')
    : page.locator('[data-wedding-footer], [data-cinematic-section="closing"], .world-footer').first();
  await expect(scope).toBeAttached();
  const images = await scope.evaluate(root => [
    ...Array.from(root.querySelectorAll('img'), node => node.getAttribute('src') || ''),
    ...[root, ...root.querySelectorAll('*')].map(node => getComputedStyle(node).backgroundImage),
  ].join('\n'));
  for (const asset of referencePortraits) expect(images).not.toContain(asset);
}
for (const template of TEMPLATES) test(`${template.id} base template footer contains no reference portraits`, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 }); await setup(page);
  const wedding = weddingForTemplate(template.id, { template_style: undefined, hero_image: '', couple_photo: '', gallery_images: '[]' });
  await page.goto('/preview?preview=footer-qa', { waitUntil: 'domcontentloaded' });
  await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:footer-qa', JSON.stringify({ type: 'UPDATE_PREVIEW', wedding, gallery: [], previewRevision: Date.now() })), wedding);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-wedding-footer]')).toBeAttached();
  await noReferencePortrait(page);
});
for (const width of [390, 1440]) {
  for (const design of designs) test(`${design.id} has no reference footer portraits without uploaded photos at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 }); await setup(page);
    await seed(page, design.templateId, design.id);
    await noReferencePortrait(page, design.id);
  });
  for (const slug of ['ivory-seal', 'rose-gate']) test(`${slug} closing uses personal photos, clears safely and keeps ornaments at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 }); await setup(page);
    const design = CINEMATIC_INVITATIONS.find(design => design.slug === slug)!;
    // Simulate a browser holding an older manifest without the newly added photo bindings.
    await page.route(`**/templates/cinematic/expanded/${slug}.json*`, async route => {
      const response = await route.fetch();
      const scene = await response.json();
      const removePortraitBinding = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        const element = node as { className?: string; photo?: string; children?: unknown[] };
        if (/\b(?:is-close-img|rg-close-img)\b/.test(element.className || '')) delete element.photo;
        element.children?.forEach(removePortraitBinding);
      };
      for (const variant of Object.values(scene.variants)) for (const tree of Object.values(variant as Record<string, unknown>)) removePortraitBinding(tree);
      await route.fulfill({ response, json: scene });
    });
    for (const [field, url] of [['couple_photo', '/user-footer-couple.svg'], ['hero_image', '/user-footer-hero.svg'], ['gallery_images', '/user-footer-gallery.svg']]) {
      await seed(page, design.templateId, design.id, { [field]: field === 'gallery_images' ? JSON.stringify([url]) : url });
      const photo = page.locator('[data-wedding-footer] img[data-wedding-closing-photo]');
      await expect(photo).toHaveAttribute('src', url);
      await noReferencePortrait(page);
      if (field === 'couple_photo') {
        await photo.scrollIntoViewIfNeeded();
        await expect.poll(() => photo.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        await page.locator('[data-wedding-footer]').screenshot({ path: `/tmp/qw-footer-${slug}-${width}-own-photo.png` });
      }
    }
    const uploadedPhoto = page.locator('[data-wedding-footer] img[data-wedding-closing-photo]');
    await uploadedPhoto.dispatchEvent('error');
    await expect(uploadedPhoto).toHaveCount(0);
    await expect(page.locator('[data-wedding-footer]').getByRole('img', { name: 'Our wedding memory photo unavailable' })).toBeVisible();
    await noReferencePortrait(page);
    await seed(page, design.templateId, design.id);
    await expect(page.locator('[data-wedding-footer]')).toHaveAttribute('data-closing-photo-state', 'empty');
    await expect(page.locator('[data-wedding-footer] [data-wedding-closing-photo]')).toHaveCount(0);
    await expect(page.locator('[data-closing-copy]')).toContainText('Amelia Rose');
    await expect(page.locator('[data-wedding-footer]')).toBeVisible();
    if (slug === 'rose-gate') await expect(page.locator('[data-wedding-footer] img')).toHaveCount(3);
    await page.locator('[data-wedding-footer]').scrollIntoViewIfNeeded();
    await page.locator('[data-wedding-footer]').screenshot({ path: `/tmp/qw-footer-${slug}-${width}-empty.png` });
    await seed(page, design.templateId, design.id, { couple_photo: '/user-footer-couple.svg', is_thank_you_mode: true, show_photos_in_thank_you_mode: false });
    await expect(page.locator('[data-wedding-footer] [data-wedding-closing-photo]')).toHaveCount(0);
    await noReferencePortrait(page);
  });
}
