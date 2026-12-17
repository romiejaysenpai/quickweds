import { expect, test } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({serviceWorkers:'block'});
for(const design of [...CANVA_WEDDING_DESIGNS,...CINEMATIC_INVITATIONS])test(`${design.id} connects thank-you content and respects guest media switches`,async({page})=>{
  test.setTimeout(45_000);await page.setViewportSize({width:390,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  const requests:string[]=[];page.on('request',request=>{if(/api\/public\/(?:guest-book|photos)/.test(request.url()))requests.push(request.url());});
  await page.route('**/api/**',route=>route.fulfill(route.request().resourceType()==='script'?{body:'',contentType:'application/javascript'}:{json:{entries:[],photos:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  const wedding=weddingForTemplate(design.templateId,{template_style:design.id,is_thank_you_mode:true,thank_you_message:'Our personal thank-you message for all of our friends.',photo_album_link:'https://example.test/our-album',show_photos_in_thank_you_mode:false,show_guestbook_in_thank_you_mode:false});
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  await page.evaluate(wedding=>sessionStorage.setItem('quickweds-builder-preview:qa',JSON.stringify({type:'UPDATE_PREVIEW',wedding,gallery:JSON.parse(wedding.gallery_images),previewRevision:1})),wedding);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-cinematic-invitation],[data-canva-wedding],[data-sofia-sand]').first()).toBeAttached();
  await expect(page.getByText(wedding.thank_you_message,{exact:true}).filter({visible:true}).first()).toBeVisible();
  await expect(page.locator('a[href="https://example.test/our-album"]').filter({visible:true}).first()).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
  await expect(page.locator('a').filter({hasText:'Save to calendar'})).toHaveCount(0);
  if (CANVA_WEDDING_DESIGNS.some(item=>item.id===design.id)) {
    await page.locator('footer').getByRole('link',{name:'Our story',exact:true}).click();
    await expect(page.locator('[data-canva-page="story"], [data-sofia-page="story"]').first()).toBeVisible();
    await expect(page.locator('[data-canva-region="story"] #bio img, [data-canva-photo]')).toHaveCount(0);
    await page.locator('footer').getByRole('link',{name:'Finer details',exact:true}).click();
    await expect(page.getByText(wedding.thank_you_message,{exact:true}).filter({visible:true}).first()).toBeVisible();
  }
  expect(requests).toEqual([]);
});
