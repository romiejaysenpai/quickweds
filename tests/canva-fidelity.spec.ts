import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';

const designs = [
  { slug:'passport-to-always', template:'elopement', pages:5 },
  { slug:'confetti-post', template:'minimal', pages:2 },
  { slug:'the-vow-gazette', template:'editorial', pages:1 },
];
for (const design of designs) test(`${design.slug} source artwork keeps editable settings and guest information at 320px`, async ({page}) => {
  await page.setViewportSize({width:320,height:800});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/www.google.com/maps**', route => route.fulfill({body:'',contentType:'text/html'}));
  await page.route('**/api/**', route => route.fulfill({json:{entries:[],photos:[]}}));
  await page.goto('/preview?preview=source-canva-settings');
  const wedding = weddingForTemplate(design.template, {
    template_style:'cinematic-'+design.slug, bride_name:'Alexandria-Marguerite', groom_name:'Christopher Emmanuel',
    motif_color:'#5A246C', font_style:'Modern', section_title_font_style:'modern-sans',
    dress_code:'Amethyst evening wear', hero_image:'',couple_photo:'',gallery_images:'[]',
  });
  await page.evaluate(wedding => sessionStorage.setItem('quickweds-builder-preview:source-canva-settings',JSON.stringify({type:'UPDATE_PREVIEW',wedding,gallery:[],previewRevision:1})),wedding);
  await page.reload();
  const root=page.locator('[data-canva-fidelity="true"]');
  await expect(root.locator('[data-canva-page]').first()).toBeAttached();
  await expect(root.locator('[data-canva-page]')).toHaveCount(design.pages);
  const opener=root.locator('[data-canva-open-envelope]').filter({visible:true});
  if(await opener.count()) await opener.first().click();
  await expect(root).toHaveAttribute('data-canva-view','invitation');
  await expect(root.locator('[data-canva-text="names"], [data-canva-text="bride"], [data-canva-text="brideAmpSuffix"]').filter({visible:true}).first()).toContainText('Alexandria-Marguerite');
  await expect(root.locator('[data-canva-text="names"], [data-canva-text="bride"], [data-canva-text="brideAmpSuffix"]').filter({visible:true}).first()).toHaveCSS('color','rgb(90, 36, 108)');
  expect(await root.evaluate(el=>getComputedStyle(el).getPropertyValue('--primary').trim())).toBe('#5A246C');
  if(design.slug==='passport-to-always') {
    await root.locator('a[href="#page-details"]').filter({visible:true}).first().click();
    await expect(root).toHaveAttribute('data-canva-view','details');
    await expect(root.getByTitle('Wedding venue map')).toHaveAttribute('src', `https://www.google.com/maps?q=${encodeURIComponent(wedding.venue_address)}&output=embed`);
  }
  await expect(root.locator('[data-canva-text="dressCode"]').filter({visible:true}).first()).toContainText('Amethyst evening wear');
  await expect(root.locator('[data-canva-artwork]').first()).toBeAttached();
  await expect(root.locator('[data-canva-photo] img')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(2);
  await page.evaluate(wedding=>window.postMessage({type:'UPDATE_PREVIEW',wedding:{...wedding,is_save_the_date:true},gallery:[],previewRevision:2},location.origin),wedding);
  await expect(root.locator('form')).toHaveCount(0);
  await expect(root.locator('a[href="#rsvp"]')).toHaveCount(0);
});
