/** Imports measured source Canva compositions as inert locally hosted artwork and editable text. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { deduplicateCanvaLayers } from './import-pixaro-canva.mjs';
const sourceRoot=process.argv[2] || '/tmp/qw-canva-fidelity';
const base='/templates/canva-pages/fidelity-assets';
await fs.mkdir(`public${base}`,{recursive:true});
const assets=new Map();
async function asset(source,bytes,ext='.webp'){
 const key=source||crypto.createHash('sha256').update(bytes).digest('hex');if(assets.has(key))return assets.get(key);
 if(!bytes){const r=await fetch(source);if(!r.ok)throw Error(`${r.status} asset ${source}`);bytes=Buffer.from(await r.arrayBuffer())}
 if(ext==='.webp')bytes=await sharp(bytes,{density:144,limitInputPixels:150000000}).resize({width:3000,height:4000,fit:'inside',withoutEnlargement:true}).webp({lossless:true}).toBuffer();
 const file=base+'/'+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,24)+ext;await fs.writeFile('public'+file,bytes);assets.set(key,file);return file;
}
const fontFamily = value => value.replace(/["']/g,'').trim().replace(/ (\d+)$/, '_$1');
const normalize=t=>t.replace(/\s+/g,' ').trim();
function bind(text,slug,view,section,index,all){
 const t=normalize(text);let binding,content,href;
 if(slug==='passport-to-always'&&view==='story'&&t.length>80)content={field:'story'};
 if(/alice|john|anastasia|mathew|emilie|alex|A\s*&\s*E/i.test(t)){
  if(/first crossed|From that|Years later|Now, surrounded/.test(t))content={field:'story',range:[[0,.25],[.25,.5],[.5,.75],[.75,1]][['Emilie and','From that','Years later','Now, surrounded'].findIndex(x=>t.startsWith(x))]};
  else if(/5688923034|Smith|brien/.test(t))content={field:'contact'};
  else if(slug==='passport-to-always'&&view==='story'&&t.length>80)content={field:'story'};
  else binding=/^Alice &$/.test(t)?'brideAmpSuffix':/^John$/.test(t)?'groom':/^EMILIE$/.test(t)?'bride':/^ALEX$/.test(t)?'groom':/^A\s*&\s*E$/i.test(t)?'initials':'names';
 }
 if(/^(30TH OF JULY 2030|30\.07\.30|july 15th, 2027|SEPTEMBER 25\.2025)$/.test(t))binding='date';
 if(/^(caro hotel,|The LarkSpur Silverstone Villa)$/.test(t))binding='venue';
 if(/^(new york|MEXICO BEACH|520 Heritage)/.test(t))binding='address';
 if(slug==='passport-to-always'&&/^[AJ]$/.test(t))binding=t==='A'?'initialOne':'initialTwo';
 if(/^August 15, 2027$/.test(t))binding='date';
 if(/^ouremail@gmail.com$/.test(t))content={field:'contact'};
 if(slug==='passport-to-always'&&view==='details'){
  if(/^(Our ceremony will|at 2:00 PM|Garden City|Please arrive|to get settled)/.test(t))content={field:'venueBlock.ceremony'};
  if(/^(Our reception will|in the main hall|Join us for dinner)/.test(t))content={field:'venueBlock.reception'};
  if(/^We’d love for you/.test(t))content={field:'dressCode'};
  if(/^(Yes, but|Can I bring|Are kids|We adore|Are you registered|Celebrating with you|Will there be parking|Yes, complimentary)/.test(t)){const q=['Can I bring','Yes, but','Are kids','We adore','Are you registered','Celebrating with you','Will there be parking','Yes, complimentary'].findIndex(x=>t.startsWith(x));content={field:'faq.'+Math.floor(q/2)+'.'+(q%2?'answer':'question')}}
 }
 if(/^30$/.test(t)){const prev=all.slice(0,index).filter(l=>normalize(l.text||'')==='30').length;binding=prev%2?'yearShort':'day'}
 if(/^A\s*&\s*E$/i.test(t))binding='initials';
 if(/^07$/.test(t))binding='monthNumeric';
 if(/Complimentary shuttle|providing shuttle/.test(t))content={field:'transport'};
 if(/^Rooms are available/.test(t))content={field:'accommodation'};
 if(/^Our reception|^Please join us for an evening/.test(t))content={field:'venueBlock.reception'};
 if(/^The wedding will take place/.test(t))content={field:'venueBlock.ceremony'};
 if(/^Garden formal|^We’re keeping it casual/.test(t))content={field:'dressCode'};
 if(/^Please RSVP by|^You’ll join us/.test(t))binding='deadline';
 if(/^But if you feel|^Of course —|^YOUR PRESENCE/.test(t))content={field:'gift'};
 if(/^(Alex Smith|Emilie O|5688923034|\(123\)|hello@)/.test(t))content={field:'contact'};
 if(/^(5688923034|\(123\))/.test(t)){content={field:'publicPhone'};binding=undefined}
 if(/^(hello@reallygreatsite.com|ouremail@gmail.com)$/.test(t)){content={field:'publicEmail'};binding=undefined}
 if(/^Alex Smith$/.test(t)){binding='groom';content=undefined}
 if(/^Emilie O/.test(t)){binding='bride';content=undefined}
 if(/^@katchy/.test(t))binding='hashtag';
 if(/^(5:00 PM|6:00 PM|7:00 PM|8:00 PM|9:00 PM|4:00 PM|11:00 AM|12:00 AM|1:00 PM|3:00 PM|8:30 PM|11:00 PM)$/i.test(t)){const times=all.filter(l=>/^\d{1,2}:\d{2} [AP]M$/i.test(normalize(l.text||'')));content={field:`program.${times.findIndex(l=>l.text===text)}.time`}}
 if(/^(Welcome Photos|Dinner Program|Toasts & Speeches|Official Picture|Open Bar|Ceremony$|Welcome toast|Lunch$|Cake cutting|Cocktail Hour|First Dance|Buffet dinner|Fireworks)/.test(t)){const events=all.filter(l=>/^(Welcome Photos|Dinner Program|Toasts & Speeches|Official Picture|Open Bar|Ceremony$|Welcome toast|Lunch$|Cake cutting|Cocktail Hour|First Dance|Buffet dinner|Fireworks)/.test(normalize(l.text||'')));content={field:`program.${events.findIndex(l=>l.text===text)}.event`}}
 if(slug==='confetti-post'&&view==='invitation'&&section===4||slug==='the-vow-gazette'&&section===6){if(!/^(FREQUENTLY|ASKED QUESTIONS|FAQS|Emilie & Alex)$/.test(t)){const items=all.filter(l=>l.kind==='text'&&!/^(FREQUENTLY|ASKED QUESTIONS|FAQS|Emilie & Alex)$/.test(normalize(l.text||'')));const i=items.findIndex(l=>l.text===text);content={field:`faq.${Math.floor(i/2)}.${i%2?'answer':'question'}`};binding=undefined}}
 if(slug==='passport-to-always'&&view==='story'&&t.length>80){const bodies=all.filter(l=>l.kind==='text'&&(l.text||'').length>80);const part=bodies.findIndex(l=>l.text===text)%3;content={field:'story',range:[part/3,(part+1)/3]};binding=undefined}
 if(slug==='passport-to-always'&&view==='details'){
  const ceremony=/^(Our ceremony will|at 2:00 PM|Garden City|Please arrive|to get settled)/;
  const reception=/^(Our reception will|in the main hall|Join us for dinner)/;
  for(const [re,field]of[[ceremony,'venueBlock.ceremony'],[reception,'venueBlock.reception']])if(re.test(t)){const bodies=all.filter(l=>re.test(normalize(l.text||'')));const pos=bodies.findIndex(l=>l.text===text);content={field,range:[pos/bodies.length,(pos+1)/bodies.length]}}
 }
 if(slug==='the-vow-gazette'&&section===6){if(/^Is there a dress code/.test(t)){content=undefined;binding=undefined}if(/^We’re keeping/.test(t)){content={field:'dressCode'};binding=undefined}}
 if(t.replace(/\s/g,'')==='CLICKTOLISTEN'){binding='musicPrompt';href='#music'}
 if(/^RSVP HERE$/.test(t)||/RSVP|CLICK THE LIK/.test(t)&&t.length>50)href='#rsvp';
 if(/REGISTRY GIFT/.test(t))href='#gift';
 if(/VIEW MAP/.test(t))href='#venue';
 return{...(binding?{binding}:{}),...(content?{content}:{}),...(href?{href}:{})};
}
for(const slug of['passport-to-always','confetti-post','the-vow-gazette']){
 const id='cinematic-'+slug;const scene={version:1,id,entry:slug==='the-vow-gazette'?'invitation':'envelope',presentation:'reference',continuous:slug!=='passport-to-always',navigation:false,fonts:'',variants:{desktop:[],mobile:[]}};const fontRules=new Set();
 for(const width of[1440,390])for(const view of slug==='passport-to-always'?['envelope','invitation','story','details','rsvp']:slug==='confetti-post'?['envelope','invitation']:['invitation']){
  const raw=JSON.parse(await fs.readFile(`${sourceRoot}/${slug}/${slug==='the-vow-gazette'?'envelope':view}-${width}.json`,'utf8'));
  const used=new Set(raw.sections.flatMap(s=>s.layers).filter(l=>l.font).map(l=>fontFamily(l.font.split(',')[0])));
  for(const f of raw.fontDefinitions.filter(f=>used.has(f.family))){const src=await asset(f.url,null,path.extname(new URL(f.url).pathname));fontRules.add(`@font-face{font-family:'QW Fidelity ${f.family}';src:url('${src}');font-style:${f.style.includes('ITALIC')?'italic':'normal'};font-weight:${f.style.includes('BOLD')?700:400};font-display:swap}`)}
  const sections=[];let photo=0;
  for(const[si,s]of raw.sections.entries()){
   const all=deduplicateCanvaLayers(s.layers),layers=[];
   for(const[li,source]of all.entries()){
    const l={...source};for(const key of['source','svg','maskSvg','posterData','naturalWidth','naturalHeight','paint','animation','unhandledPaint'])delete l[key];
    if(l.kind==='image'){
     if(/\.jpe?g(?:\?|$)/.test(source.source||'')){l.photo=photo++;}
     else if(source.svg)l.src=await asset('',Buffer.from(source.svg));
     else if(source.source?.startsWith('blob:'))l.src=await asset('',Buffer.from(raw.blobs[source.source].data,'base64'));
     else if(source.source)l.src=await asset(source.source);
     if(source.maskSvg)l.maskSrc=await asset('',Buffer.from(source.maskSvg));
     if(!l.src&&l.photo===undefined)continue;
    }
    if(l.href){const h=new URL(l.href).hash;l.href=slug==='passport-to-always'?({'#page-0':'#envelope','#page-1':'#invitation','#page-2':'#story','#page-3':'#page-details','#page-4':'#rsvp'}[h]||undefined):slug==='confetti-post'&&h==='#page-0'?'#invitation':/forms/.test(l.href)?'#rsvp':/spreadsheets/.test(l.href)?'#gift':undefined}
    if(l.kind==='text'){if(slug==='the-vow-gazette' && (l.text||'').replace(/\s/g,'')==='AllAbouttheWedding')l.text='All About the Wedding';Object.assign(l,bind(l.text||'',slug,view,si,li,all));if(l.binding||l.content){delete l.text;l.fit='box'}if(l.font)l.font=l.font.replace(/^([^,]+)/,f=>`"QW Fidelity ${fontFamily(f)}"`)}
    layers.push(l);
   }
   for(const embed of raw.embeds || [])if(embed.kind==='map'&&embed.section===s.id)layers.push({kind:'map',x:embed.x,y:embed.y,w:embed.w,h:embed.h});
   if(slug==='passport-to-always'&&view==='invitation'&&si===1)layers.push({kind:'countdown',x:s.width*.2,y:4,w:s.width*.6,h:50,color:'#302a26'});
   if(view==='rsvp'&&si===1){layers.push({kind:'rsvp',x:0,y:0,w:s.width,h:Math.max(s.height,900)});s.height=Math.max(s.height,900)}
   if(view==='rsvp'){
    // Keep the original reply card's artwork and typography. The live QuickWeds form follows in the same page.
   }
   sections.push({id:`${slug}-${view}-${si}`,kind:'scene',width:s.width,height:s.height,background:s.background,layers});
  }
  scene.variants[width===1440?'desktop':'mobile'].push({view,sections});
 }
 const folder='public/templates/canva-pages/'+id;await fs.mkdir(folder,{recursive:true});await fs.writeFile(folder+'/fonts.css',[...fontRules].join('\n'));scene.fonts='/templates/canva-pages/'+id+'/fonts.css';await fs.writeFile(folder+'/layout.json',JSON.stringify(scene));console.log('Imported',slug);
}
await fs.writeFile('public'+base+'/provenance.json',JSON.stringify([...assets].map(([source,local])=>({source,local})),null,2));
