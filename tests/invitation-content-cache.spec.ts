import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';
import { INVITATION_CONTENT_REVISION } from '../src/lib/invitation-content';
import { CANVA_LAYOUT_REVISION } from '../src/lib/canva-wedding-designs';

for(const [template,style,path,revision] of [
  ['royal','cinematic-emerald-lace','/templates/cinematic/emerald-lace.json',INVITATION_CONTENT_REVISION],
  ['royal','cinematic-bordeaux-jewel','/templates/cinematic/expanded/bordeaux-jewel.json',INVITATION_CONTENT_REVISION],
  ['garden','azzurra','/templates/canva-pages/azzurra/layout.json',CANVA_LAYOUT_REVISION],
])test(`${style} bypasses an old cached layout with an active service worker`,async({page,context})=>{
  test.setTimeout(45_000);
  await page.route('**/api/**',route=>route.fulfill({json:{entries:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  await page.evaluate(async({path})=>{
    await navigator.serviceWorker.register('/sw.js',{scope:'/'});await navigator.serviceWorker.ready;
    const cache=await caches.open('quickweds-pwa-v6-static');
    for(const url of [path,`${path}?v=previous-content`])await cache.put(url,new Response('{"obsoleteReferenceWedding":true}',{headers:{'content-type':'application/json'}}));
  },{path});
  await page.reload({waitUntil:'domcontentloaded'});
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  const requested:string[]=[];context.on('request',request=>{if(request.url().includes(path))requested.push(request.url());});
  const wedding=weddingForTemplate(template,{template_style:style});
  await page.evaluate(wedding=>sessionStorage.setItem('quickweds-builder-preview:qa',JSON.stringify({type:'UPDATE_PREVIEW',wedding,gallery:JSON.parse(wedding.gallery_images),previewRevision:1})),wedding);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-cinematic-invitation],[data-canva-wedding]').first()).toBeAttached();
  await expect.poll(()=>requested.some(url=>new URL(url).searchParams.get('v')===revision)).toBe(true);
  const response=await context.request.get(`${path}?v=${revision}`);expect(response.ok()).toBe(true);
  expect(await response.text()).not.toContain('obsoleteReferenceWedding');
  if(style.startsWith('cinematic-'))await expect(page.locator('[data-cinematic-open]').first()).toBeAttached();
  else await expect(page.locator('[data-canva-page="invitation"]')).toBeAttached();
});
