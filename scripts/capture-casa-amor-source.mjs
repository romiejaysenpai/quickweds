/** Capture source Canva pages as measured inert layers, desktop and mobile. */
import fs from 'node:fs/promises';
import { chromium } from 'playwright';
const targets = [{slug:'casa-amor',url:'https://daintiestdesigns.my.canva.site/beige-example-talavera-terracotta-wedding-website',pages:Array.from({length:7},(_,i)=>['source'+i,'page-'+i])}];
const output=process.argv[2] || '/tmp/qw24-integration';
const extract=await fs.readFile('scripts/lib/extract-canva-reference.js','utf8');
const browser=await chromium.launch({channel:'chrome'});
try {
 for(const target of targets){
  const folder=`${output}/${target.slug}`;await fs.mkdir(folder,{recursive:true});
  const context=await browser.newContext({reducedMotion:'reduce'});
  await context.addInitScript(()=>{let bootstrap;Object.defineProperty(window,'bootstrap',{configurable:true,get:()=>bootstrap,set:value=>{bootstrap=value;window.__qwBootstrap=structuredClone(value)}})});
  const page=await context.newPage();
  for(const width of [1440,390])for(const [view,hash]of target.pages){
   await page.setViewportSize({width,height:1000});
   await page.goto(target.url+(hash?'/#'+hash:''),{waitUntil:'domcontentloaded',timeout:60000});
   await page.waitForTimeout(1500);
   await page.evaluate(`(${extract})()`);
   const raw=JSON.parse(await page.evaluate(()=>window.__qwReference));
   raw.embeds=await page.locator('main iframe').evaluateAll(frames=>frames.map(frame=>{const section=frame.closest('section'),box=frame.getBoundingClientRect(),origin=section?.getBoundingClientRect();return {kind:frame.src.includes('maps')?'map':frame.src.includes('forms')?'rsvp':'other',x:box.x-(origin?.x||0),y:box.y-(origin?.y||0),w:box.width,h:box.height,section:section?.id};}));
   await fs.writeFile(`${folder}/${view}-${width}.json`,JSON.stringify(raw));
   await page.screenshot({path:`${folder}/source-${view}-${width}.png`,fullPage:true});
   console.log(target.slug,view,width);
  }
  await context.close();
 }
}finally{await browser.close()}
