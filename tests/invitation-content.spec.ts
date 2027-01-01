import auditPlan from '../docs/template-builder-connection-audit-plan.json';
import { expect, test, type Page } from '@playwright/test';
import { CINEMATIC_INVITATIONS } from '../src/lib/cinematic-invitations';
import { CANVA_WEDDING_DESIGNS } from '../src/lib/canva-wedding-designs';
import { weddingForTemplate } from './fixtures/wedding-preview';

test.use({ serviceWorkers: 'block' });
const styles = [...CANVA_WEDDING_DESIGNS.map(design => ({ ...design, renderer: design.id === 'sofia-sand' ? 'sofia' : 'canva', format: 'invitation' })), ...CINEMATIC_INVITATIONS];
const baseline = auditPlan as { templates: { id: string; observations: { referenceDateTimeExamples?: { text: string }[] }[] }[] };
const noteNames = ['Invitation wording','Welcome message','Venue note','Menu','Transport','Accommodation','Welcome event','Welcome date','Welcome venue','Welcome address','Welcome time','Gift note','Bank code','Attire guidance','Recovery day'];
function data(template: string, id: string, stage: string) {
  const notes = noteNames.map((question, i) => ({ question, answer: `${stage}note${i}end` }));
  notes.find(note => note.question === 'Menu')!.answer = `Course | ${stage}note3end | Seasonal dish`;
  notes.find(note => note.question === 'Accommodation')!.answer = `${stage}note5end | Rate | Hotel road | https://example.test/hotel`;
  return weddingForTemplate(template, {
    template_style: id, bride_name: `${stage}bride`, groom_name: `${stage}groom`, wedding_date:'2073-11-17', rsvp_deadline:'2073-10-01',
    program_timeline:`3:47 PM - ${stage}eventend | ${stage}detailend\n7:43 PM - ${stage}dinnerend`, story:`${stage}storyend`, quote:`${stage}quoteend`, contact_person:`${stage}contactend`, hashtag:`${stage}tagend`,
    venue_name:`${stage}chapelend`, venue_address:`${stage}chapeladdressend`, reception_venue_name:`${stage}hallend`, reception_venue_address:`${stage}halladdressend`,
    faq_items:[...notes, {question:'Reception time',answer:'7:41 PM'}, {question:`${stage}questionend`, answer:`${stage}answerend`}],
    gallery_images:JSON.stringify([`https://example.test/${stage}gallery.jpg`]), hero_image:`https://example.test/${stage}hero.jpg`,couple_photo:`https://example.test/${stage}couple.jpg`,
    wedding_party:JSON.stringify([{name:`${stage}partyend`,role:'Witness',bio:`${stage}bioend`, email:'private-never-render@example.test',proposalMessage:'private-proposal-never-render'}]),
    logo_initials:'ZX', gift_registry_links:'[]', cash_funds:'[]', payment_links:'[]', gift_qr_image:'', spotify_playlist_url:'', invitation_image:'',
  });
}
async function seed(page: Page, wedding: ReturnType<typeof weddingForTemplate>, reload = false) {
  await page.evaluate(wedding => {
    const payload = { type:'UPDATE_PREVIEW', wedding, gallery:JSON.parse(wedding.gallery_images), previewRevision:Date.now() };
    sessionStorage.setItem('quickweds-builder-preview:qa', JSON.stringify(payload));
    window.postMessage(payload,location.origin);
  },wedding);
  if (reload) await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('[data-cinematic-invitation],[data-canva-wedding],[data-sofia-sand]').first()).toBeAttached();
  await expect(page.getByText('Preparing your invitation…', {exact:true})).toHaveCount(0);
  await expect(page.locator('[data-cinematic-open], [data-cinematic-phase="open"], [data-canva-page], [data-sofia-page]').first()).toBeAttached();
}
async function open(page: Page) {
  const canva = page.locator('[data-canva-page]');
  if (await canva.count()) { const envelope = page.locator('[data-canva-open-envelope]').filter({visible:true}).first(); if (await envelope.count()) await envelope.click(); }
  const control=page.locator('[data-cinematic-open]').first();
  if (await control.count()) { await control.click(); await expect(page.locator('[data-cinematic-phase]').first()).toHaveAttribute('data-cinematic-phase','open'); }
  const turn = page.locator('[data-source-turn-page]').filter({visible:true}).last(); if (await turn.count()) await turn.click();
}
async function visibleText(page: Page, renderer?: string) {
  let text=await page.locator('body').innerText();
  if (renderer === 'istudio') {
    const frames = page.locator('iframe[data-studio-main], iframe[data-studio-closing]');
    await expect(frames.first().contentFrame().locator('html[data-flow="open"]')).toBeAttached();
    for (const frame of await frames.all()) {
      const body = frame.contentFrame().locator('html[data-flow] body');
      await expect(body).toBeAttached();
      text += '\n' + await body.innerText();
      expect(await body.textContent()).not.toMatch(/private-never-render|private-proposal-never-render/);
    }
  }
  if (renderer==='sofia' || renderer==='canva') {
    for (const hash of renderer==='sofia' ? ['#home','#story','#details'] : ['#invitation','#story','#page-details','#rsvp']) {
      await page.evaluate(hash=>{ location.hash=hash; },hash);
      await expect.poll(() => page.evaluate(() => location.hash)).toBe(hash);
      await page.waitForTimeout(150);
      text+='\n'+await page.locator('body').innerText();
    }
  }
  return text.toLowerCase();
}
for (const width of [390,1440]) for (const design of styles) {
  test(`${design.id} replaces, reloads and clears user content at ${width}px`,async({page})=>{
    test.setTimeout(90_000);
    await page.setViewportSize({width,height:900}); await page.emulateMedia({reducedMotion:'reduce'});
    const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/api/**',route=>route.fulfill(route.request().resourceType()==='script' ? {body:'',contentType:'application/javascript'} : {json:{entries:[],photos:[]}}));
    await page.route(/^https:\/\//,route=>route.fulfill(route.request().resourceType()==='image' ? {path:'public/templates/cinematic/assets/1d5c736d20452137.jpg',contentType:'image/jpeg'} : route.request().resourceType()==='script' ? {body:'',contentType:'application/javascript'} : {body:'',contentType:'text/plain'}));
    await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
    await seed(page,data(design.templateId,design.id,'Alpha'),true);
    await expect(page.locator('[data-cinematic-invitation],[data-canva-wedding],[data-sofia-sand]').first()).toBeAttached();
    await open(page);
    let text=await visibleText(page,design.renderer);
    for(const marker of ['Alphabride','Alphagroom']) expect(text).toContain(marker.toLowerCase());
    const compact=design.format==='save-the-date';
    const oldFacts = baseline.templates.find(item => item.id === design.id)?.observations.flatMap(item => item.referenceDateTimeExamples || []) || [];
    for (const fact of oldFacts) expect(text).not.toContain(fact.text.toLowerCase());
    if (compact) { await expect(page.locator('form')).toHaveCount(0); await expect(page.getByRole('link',{name:'RSVP',exact:true})).toHaveCount(0); }
    await page.locator('img').evaluateAll(images => images.forEach(image => { (image as HTMLImageElement).loading = 'eager'; }));
    const userPhotos=page.locator('img[src*="Alphagallery.jpg"],img[src*="Alphahero.jpg"],img[src*="Alphacouple.jpg"]');
    if (design.renderer === 'istudio') {
      const count = await page.locator('iframe[data-studio-main],iframe[data-studio-closing]').evaluateAll(async frames => {
        const photos = frames.flatMap(frame => [...((frame as HTMLIFrameElement).contentDocument?.querySelectorAll('img') || [])])
          .filter(image => /Alpha(gallery|hero|couple)\.jpg/.test(image.src));
        await Promise.all(photos.map(image => { image.loading = 'eager'; return image.decode(); }));
        if (photos.some(image => !image.complete || image.naturalWidth <= 0)) throw new Error('Missing personalized invitation photo');
        return photos.length;
      });
      expect(await userPhotos.count() + count).toBeGreaterThan(0);
    } else expect(await userPhotos.count()).toBeGreaterThan(0);
    await expect.poll(() => userPhotos.evaluateAll(images => images.every(image => (image as HTMLImageElement).complete && (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    if(!compact){
      for(const marker of ['Alphastoryend','Alphaquoteend','Alphacontactend','Alphatagend','Alphapartyend','Alphanote2end','Alphanote3end','Alphanote5end','Alphanote14end']) expect(text,`${design.id}: ${marker}`).toContain(marker.toLowerCase());
      // Internal labelled fields must be presented as content, never as FAQ questions.
      const faqs=page.locator('[data-wedding-section="faq"], [data-cinematic-section="faq"]');
      for(const faq of await faqs.all()) expect(await faq.innerText()).not.toMatch(/Venue note|Bank code|Welcome message|Ceremony photos/);
    }
    expect(await page.locator('body').textContent()).not.toContain('private-never-render');
    expect(await page.locator('body').textContent()).not.toContain('private-proposal-never-render');
    await seed(page,data(design.templateId,design.id,'Bravo'),true);await open(page);
    text=await visibleText(page,design.renderer);
    expect(text).toContain('bravobride');expect(text).not.toContain('alphabride');
    if(!compact) for(const marker of ['Bravostoryend','Bravocontactend','Bravonote2end','Bravonote14end']) expect(text).toContain(marker.toLowerCase());
    const blank=data(design.templateId,design.id,'Empty');
    Object.assign(blank,{story:'',quote:'',contact_person:'',hashtag:'',faq_items:[],wedding_party:'[]',gallery_images:'[]',hero_image:'',couple_photo:'',venue_name:'',venue_address:'',reception_venue_name:'',reception_venue_address:'',maps_link:'',reception_maps_link:'',gift_bank:'',gift_account_name:'',gift_account_number:'',dress_code:'',program_timeline:''});
    await seed(page,blank,true);await open(page);text=await visibleText(page,design.renderer);
    expect(text).not.toContain('bravonote');expect(text).not.toContain('bravocontactend');
    await expect(page.locator('[data-invitation-content]')).toHaveCount(0);
    await expect(page.locator('[data-wedding-venue]')).toHaveCount(0);
    expect(await page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth))).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
}

for(const design of CINEMATIC_INVITATIONS.filter(design=>design.format!=='save-the-date'))test(`${design.id} keeps optional notes independent of other empty fields`,async({page})=>{
  test.setTimeout(75_000);await page.emulateMedia({reducedMotion:'reduce'});
  await page.route('**/api/**',route=>route.fulfill({json:{entries:[],photos:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  const wedding=data(design.templateId,design.id,'Isolated');
  Object.assign(wedding,{story:'',quote:'',contact_person:'',hashtag:'',faq_items:[],wedding_party:'[]',gallery_images:'[]',hero_image:'',couple_photo:'',venue_name:'',venue_address:'',reception_venue_name:'',reception_venue_address:'',maps_link:'',reception_maps_link:'',gift_bank:'',gift_account_name:'',gift_account_number:'',gift_qr_image:'',dress_code:'',program_timeline:''});
  await seed(page,wedding,true);await open(page);
  if (design.renderer === 'canva') { const details = page.locator('a[href="#page-details"]').filter({visible:true}).first(); if (await details.count()) await details.click(); }
  await seed(page,{...wedding,quote:'Our personal quote without any photos'});
  if (design.renderer === 'istudio') await expect.poll(() => visibleText(page, design.renderer)).toContain('our personal quote without any photos');
  else await expect(page.locator('body')).toContainText('Our personal quote without any photos');
  for(const [question,answer,field] of [['Welcome date','Our welcome date alone','welcome event'],['Venue note','Our personal venue description alone','venue note'],['Gift note','Our personal gift message alone','gift note']]){
    await seed(page,{...wedding,faq_items:[{question,answer}]} as unknown as ReturnType<typeof weddingForTemplate>);
    await expect(page.locator(`[data-invitation-field="${field}"]`)).toContainText(answer);
    await expect(page.locator(`[data-invitation-field="${field}"]`)).toBeVisible();
  }
  await seed(page,{...wedding,faq_items:[{question:'Invitation wording',answer:'Our invitation message independently'},{question:'Welcome message',answer:'Our welcome message independently'}]} as unknown as ReturnType<typeof weddingForTemplate>);
  for (const message of ['Our invitation message independently', 'Our welcome message independently']) {
    if (design.renderer === 'istudio') await expect.poll(() => visibleText(page, design.renderer)).toContain(message.toLowerCase());
    else await expect(page.locator('body')).toContainText(message);
  }
});

for(const slug of ['velvet','navy-velvet','rosette','rose-gate'])test(`${slug} applies saved motif and font choices to its source typography`,async({page})=>{
  const design=CINEMATIC_INVITATIONS.find(design=>design.slug===slug)!;
  await page.emulateMedia({reducedMotion:'reduce'});await page.route('**/api/**',route=>route.fulfill({json:{entries:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  const wedding=data(design.templateId,design.id,'Style');Object.assign(wedding,{font_style:design.fontStyle,motif_color:design.accent});
  await seed(page,wedding,true);await open(page);
  const heading=page.locator('[data-cinematic-section="closing"]').getByText('Stylebride',{exact:false}).first();
  const previousFont=await heading.evaluate(node=>getComputedStyle(node).fontFamily);
  await seed(page,{...wedding,font_style:'Modern',motif_color:'#214365'});
  const colorTarget = slug === 'rose-gate' ? page.locator('[data-cinematic-section="venue"] h2').first() : heading;
  await expect(colorTarget).toHaveCSS('color','rgb(33, 67, 101)');
  await expect.poll(()=>heading.evaluate(node=>getComputedStyle(node).fontFamily)).not.toBe(previousFont);
});

for(const slug of ['amalfi','embroidered-garden'])test(`${slug} connects its welcome-event map to the saved event address`,async({page})=>{
  const design=CINEMATIC_INVITATIONS.find(design=>design.slug===slug)!;
  await page.emulateMedia({reducedMotion:'reduce'});await page.route('**/api/**',route=>route.fulfill({json:{entries:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  const wedding=data(design.templateId,design.id,'Welcome');
  Object.assign(wedding,{faq_items:[{question:'Welcome event',answer:'Our own welcome event'},{question:'Welcome venue',answer:'Our welcome garden'},{question:'Welcome address',answer:'Our welcome street'}]});
  await seed(page,wedding,true);await open(page);
  const source=page.locator('[data-cinematic-section="welcome"], [data-cinematic-section="welcome-event"]');
  await expect(source.getByRole('link',{name:/map|direction/i}).first()).toHaveAttribute('href','https://www.google.com/maps/search/?api=1&query=Our%20welcome%20garden%2C%20Our%20welcome%20street');
});

for(const [slug,question,answer,label]of [
  ['ivory-seal','Accommodation','Our hotel | Special rate | Hotel road | https://example.test/hotel','Will you stay overnight?'],
  ['embroidered-garden','Transport','Our actual wedding shuttle','Would you like a seat on the shuttle?'],
  ['ivory-chateau','Recovery day','Our actual day-after event','Will you join the day-after gathering?'],
  ['something-blue','Recovery day','Our actual day-after event','Will you join the day-after gathering?'],
])test(`${slug} asks about optional events only after they are configured`,async({page})=>{
  const design=CINEMATIC_INVITATIONS.find(design=>design.slug===slug)!;
  await page.emulateMedia({reducedMotion:'reduce'});await page.route('**/api/**',route=>route.fulfill({json:{entries:[]}}));
  await page.route(/^https:\/\//,route=>route.fulfill({body:'',contentType:'text/plain'}));
  await page.goto('/preview?preview=qa',{waitUntil:'domcontentloaded'});
  const wedding=data(design.templateId,design.id,'Event');Object.assign(wedding,{faq_items:[]});
  await seed(page,wedding,true);await open(page);
  await expect(page.getByText(label,{exact:true})).toHaveCount(0);
  await seed(page,{...wedding,faq_items:[{question,answer}]} as unknown as ReturnType<typeof weddingForTemplate>);
  await expect(page.getByText(label,{exact:true})).toBeVisible();
});
