import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { weddingForTemplate } from './fixtures/wedding-preview';

// This suite requires the isolated standalone server started with public-wedding-server.mjs.
// The persisted fixture is synthetic. The actual public projection, cache invalidation and guest renderer run unchanged.
test.use({serviceWorkers:'block'});
test.skip(!process.env.QUICKWEDS_CONTENT_FIXTURES,'Requires the isolated synthetic public-page server.');
for(const [template,style] of [['royal','cinematic-emerald-lace'],['royal','cinematic-bordeaux-jewel'],['elopement','sofia-sand'],['garden','azzurra']]) {
  test(`${style} persists builder edits through the actual public page and cache invalidation`,async({page,browser,request})=>{
    test.setTimeout(120_000);
    const id=randomUUID(),user={id:'22222222-2222-4222-8222-222222222222',email:'synthetic@example.test',aud:'authenticated',role:'authenticated',user_metadata:{},app_metadata:{}};
    let wedding=weddingForTemplate(template,{id,public_slug:id,user_id:user.id,template_style:style,faq_items:[],wedding_date:'2073-11-17',rsvp_deadline:'2073-10-01',story:'',quote:'',hashtag:'',hero_image:'',couple_photo:'',gallery_images:'[]',wedding_party:'[]',invitation_image:'',gift_qr_image:''});
    const fixture=process.env.QUICKWEDS_CONTENT_FIXTURES!+'/'+id+'.json';
    const persist=()=>fs.writeFileSync(fixture,JSON.stringify({...wedding,couple_email:'private-never-public@example.test',user_id:user.id}));persist();
    await page.addInitScript(user=>localStorage.setItem('sb-jioouyzzitvtlpzqqbkz-auth-token',JSON.stringify({access_token:'aaa.bbb.ccc',refresh_token:'synthetic-refresh-token',expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user})),user);
    await page.route('**/api/**',route=>route.request().url().includes('/api/public/weddings/invalidate-cache') ? route.continue() : route.fulfill({json:{}}));
    await page.route('**/api/builder/can-publish',route=>route.fulfill({json:{allowed:true}}));
    await page.route('**/api/auth/check-admin',route=>route.fulfill({json:{isAdmin:false}}));
    await page.route('**/api/planner/load?**',route=>route.fulfill({json:{wedding,accessRole:'owner',accountProfile:{is_pro:true}}}));
    let writes=0;
    await page.route('https://*.supabase.co/**',route=>{
      const req=route.request(),url=req.url();
      if(url.includes('/auth/v1/user'))return route.fulfill({json:user});
      if(url.includes('/rest/v1/weddings')&&req.method()==='PATCH'){wedding={...wedding,...req.postDataJSON()};persist();writes++;return route.fulfill({status:204});}
      if(url.includes('user_app_profiles'))return route.fulfill({json:{is_pro:true}});
      return route.fulfill({json:[],headers:{'content-range':'0-0/1'}});
    });
    page.on('dialog',dialog=>dialog.accept());await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto(`/builder?edit=${id}`);
    for(const stage of ['First','Second','Clear']){
      await page.getByRole('button',{name:'Details',exact:true}).click();
      await page.getByLabel('Ceremony Location Name',{exact:true}).fill(stage==='Clear'?'':`${stage} saved chapel`);
      await page.locator('[name="brideName"]').fill(`${stage} Avery`);
      await page.getByRole('button',{name:'Layout',exact:true}).click();
      const summary=page.locator('summary').filter({hasText:'Invitation wording and guest details'});
      if(!await summary.evaluate(node=>(node.parentElement as HTMLDetailsElement).open))await summary.click();
      await page.getByLabel('About your venue',{exact:true}).fill(stage==='Clear'?'':`${stage} personal venue note`);
      await page.getByLabel('Invitation message',{exact:true}).fill(stage==='Clear'?'':`${stage} personal invitation`);
      await page.getByLabel('Welcome message',{exact:true}).fill(stage==='Clear'?'':`${stage} personal welcome`);
      const invalidated=page.waitForResponse(response=>response.url().includes('/api/public/weddings/invalidate-cache')&&response.request().method()==='POST');
      await page.getByRole('button',{name:'Save Changes',exact:true}).click();
      expect((await invalidated).status()).toBe(200);expect(writes).toBe(stage==='First'?1:stage==='Second'?2:3);
      const guestContext=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce'});
      const guest=await guestContext.newPage();
      await guest.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
      const response=await guest.goto(new URL(`/w/${id}${style.startsWith('cinematic-') ? '' : '#details'}`,page.url()).toString(),{waitUntil:'domcontentloaded'});expect(response?.status()).toBe(200);
      await expect(guest.locator('[data-cinematic-invitation],[data-canva-wedding],[data-sofia-sand]').first()).toBeAttached();
      if(style.startsWith('cinematic-')){await guest.locator('[data-cinematic-open]').first().click();await expect(guest.locator('[data-cinematic-phase]').first()).toHaveAttribute('data-cinematic-phase','open');}
      if(stage!=='Clear') await expect(guest.locator('body')).toContainText(`${stage} saved chapel`);
      else await expect(guest.locator('body')).not.toContainText('Second saved chapel');
      if(stage!=='Clear'){
        await expect(guest.locator('[data-invitation-field="venue note"]')).toContainText(`${stage} personal venue note`);
        await expect(guest.locator('body')).toContainText(`${stage} personal invitation`);
        await expect(guest.locator('body')).toContainText(`${stage} personal welcome`);
      }
      if(stage==='Clear')await expect(guest.locator('[data-invitation-field="venue note"]')).toHaveCount(0);
      const html=await response!.text();expect(html).not.toContain('private-never-public@example.test');
      if(stage==='Second'){await expect(guest.locator('body')).not.toContainText('First saved chapel');expect(html).not.toContain('First personal venue note');}
      await guestContext.close();
      await page.reload({waitUntil:'domcontentloaded'});
      await page.getByRole('button',{name:'Details',exact:true}).click();
      await expect(page.getByLabel('Ceremony Location Name',{exact:true})).toHaveValue(stage==='Clear'?'':`${stage} saved chapel`);
    }
    fs.unlinkSync(fixture);
    const unauthorized=await request.post('/api/public/weddings/invalidate-cache',{data:{weddingId:id}});expect(unauthorized.status()).toBe(401);
  });
}
