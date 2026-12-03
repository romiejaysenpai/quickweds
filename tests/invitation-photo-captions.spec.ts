import { expect, test } from '@playwright/test';
import { mockWeddingPage } from './fixtures/wedding-preview';
test.use({serviceWorkers:'block'});
for(const width of [390,1440])for(const [template,style] of [['royal','cinematic-emerald-lace'],['royal','cinematic-bordeaux-jewel'],['garden','azzurra']])test(`${style} preserves every gallery caption with separate primary photos at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/qa-*.jpg',route=>route.fulfill({path:'public/templates/cinematic/assets/1d5c736d20452137.jpg',contentType:'image/jpeg'}));
  await mockWeddingPage(page,template,{template_style:style,hero_image:'/qa-hero.jpg',couple_photo:'/qa-couple.jpg',gallery_images:JSON.stringify(['/qa-first.jpg','/qa-first.jpg','/qa-second.jpg']),faq_items:[{question:'Photo captions',answer:'First gallery caption\nSecond gallery caption\nThird gallery caption'}]});
  if(style.startsWith('cinematic-'))await page.locator('[data-cinematic-open]').first().click();
  else await page.evaluate(()=>{location.hash='#details';});
  const gallery=page.locator('[data-invitation-field="gallery_images"]');await expect(gallery).toBeVisible();
  await expect(gallery.locator('figure')).toHaveCount(5);
  expect(await gallery.locator('figcaption').allTextContents()).toEqual(['First gallery caption','Second gallery caption','Third gallery caption']);
  expect(await gallery.locator('img').evaluateAll(images=>images.map(image=>image.getAttribute('src')))).toEqual(['/qa-hero.jpg','/qa-couple.jpg','/qa-first.jpg','/qa-first.jpg','/qa-second.jpg']);
  await gallery.locator('img').evaluateAll(images=>images.forEach(image=>{(image as HTMLImageElement).loading='eager';}));
  await expect.poll(()=>gallery.locator('img').evaluateAll(images=>images.every(image=>(image as HTMLImageElement).complete&&(image as HTMLImageElement).naturalWidth>0))).toBe(true);
});
