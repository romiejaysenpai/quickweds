/** Imports measured source Canva compositions as inert locally hosted artwork and editable text. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { deduplicateCanvaLayers } from './import-pixaro-canva.mjs';
const sourceRoot=process.argv[2] || '/tmp/qw24-first6';
let base='';

let assets=new Map();
async function asset(source,bytes,ext='.webp'){
 const key=source||crypto.createHash('sha256').update(bytes).digest('hex');if(assets.has(key))return assets.get(key);
 if(!bytes){const r=await fetch(source);if(!r.ok)throw Error(`${r.status} asset ${source}`);bytes=Buffer.from(await r.arrayBuffer())}
 if(ext==='.webp' && bytes.toString('utf8',0,100).includes('<svg')){ext='.svg';const svg=bytes.toString('utf8');if(/<script|<foreignObject|\bonload\s*=|javascript:/i.test(svg))throw Error('Unsafe SVG source');bytes=Buffer.from(svg.replace(/(?:href|xlink:href)=["']https?:[^"']*["']/gi,''));}
 if(ext==='.webp')bytes=await sharp(bytes,{density:144,limitInputPixels:150000000}).resize({width:3000,height:4000,fit:'inside',withoutEnlargement:true}).webp({lossless:true}).toBuffer();
 const file=base+'/'+crypto.createHash('sha256').update(bytes).digest('hex').slice(0,24)+ext;await fs.writeFile('public'+file,bytes);assets.set(key,file);return file;
}
const fontFamily = value => value.replace(/["']/g,'').trim().replace(/ (\d+)$/, '_$1');
const photoPngs=new Set(["31e640f47a3a6195d2ceb41704b0d922.png", "9ec65171082f1640881b009f11bd542f.png", "4fafcd873a76471490ec91500ade9540.png", "813c9a083c6fa94084361abc966e16d9.png", "ba1ba5bb860fdf5c8519ec246a525389.png", "2fc42a9e1d3b41857782c25728534840.png", "b2c0a43b70aef9c0a19143618997e98e.png", "d63851e980c1f25d1a6210919b6fff17.png", "0638eb2f52c1d603a78b010e93de6367.png", "a4d0a7a0a69404488322278093319c14.png", "9dbc2e6356aa4a7afbc5c8556e47c223.png", "08c80753d9c0be55444ea9061e2d4e08.png", "268977ba1ec1d377d47299ad77d7104c.png"]);
const IDS=['forever-on-vinyl','lucky-in-love','paws-and-promises','ever-after-national-park','a-perfect-match','groovy-ever-after'].filter(id=>!process.argv[3]||id===process.argv[3]);
const contexts={
 'forever-on-vinyl':['hero','welcome','venue','timeline','attire','faq','story','rsvp'],
 'lucky-in-love':['hero','timeline','details','faq','rsvp','story','gift'],
 'paws-and-promises':['hero','date','welcome','venue','timeline','attire','gift','closing'],
 'groovy-ever-after':['hero','welcome','venue','gift','attire','timeline','rsvp','faq','closing'],
};
const heading=/^(TWO LIVES|ONE LIFETIME|together|OUR|Story|OUR FAMILY|VENUE|where|TO STAY|Timeline|Wedding|Program|Code|Registry|Touch|FAQ|Q|A|details|Accommodation|Transport|Reception|Attire|RSVP|kindly|Our Story|Get in Touch|family|and friends!|Hello|Date &|Location|place|wedding|gifts|dress code|colors|program|timeline|reply|information|faq’s|thank|you|wedding day|SAVE THE DATE|DAY SCHEDULE|DRESS CODE|DETAILS|GUEST SURVEY|UNTIL WE MEET|OUR CAT IS WAITING TOO!|PLEASE|JOINS US FOR|the wedding of|and|HERE|CLICK HERE|STORY|finer details|for the|CLICK|Our Love|ENTER|Lucky in|LOVE|are getting married|reception to follow|SEALED WITH LOVE FROM|CLICK THE ENVELOPE TO OPEN|WE ARE GETTING|married!|meow|I love you!|I love|I|F|Y|orever|ours|Our Song|All you need is love|Where it all began...|Fast forward...|BOOK STAY|MAP|HONEYMOON FUND|WEDDING REGISTRY|REGISTRY LINK|OUR CAT IS WAITING TOO!|We’re counting down the days!|Here’s everything you need to know|for our wedding celebration.)$/i;
const norm=t=>{const lines=t.split('\n');return lines.length>7&&lines.filter(x=>x.trim()).every(x=>x.trim().length===1)?lines.join(''):t.replace(/\s+/g,' ').trim()};
function bind(text,id,view,si,all,index){
 let t=norm(text),context=view==='story'?'story':view==='details'?'details':contexts[id]?.[si]||'hero';let binding,content,href;
 if(id==='ever-after-national-park'){
  if(t==='OLIVIA')binding='bride';else if(t==='MARK')binding='groom';
  else if(/OLIVIA CARLSON|Olivia & Mark|Nikki & Dave/i.test(t))binding='names';
  else if(/^(29 AUGUST 202X|17\.10\.202X)$/.test(t))binding='date';
  else if(t==='29')binding='day';else if(t==='AUGUST')binding='month';
  else if(t==='3:00 PM')binding='time';else if(t==='1234')binding='year';else if(t==='ABCD')binding='initials';
  else if(/^(YOSEMITE|YOSEMITE NATIONAL PARK|AMARA LUXE ESTATE)$/.test(t))binding='venue';
  else if(/^(USA|34 HILL ROAD|65 High Hill Drive|Yosemite, National Park)$/.test(t))binding='address';
  else if(t==='June 12, 202X')binding='deadlineDate';
  else if(t.startsWith('We are thrilled'))content={field:'welcome'};
  else if(t.startsWith('Rooms are reserved'))content={field:'accommodation'};
  else if(t.startsWith('For additional information'))content={field:'transport'};
  else if(t==='See Accomodation')href='#travel';
  else if(t==='www.nikki&dave.com'){t='Wedding details';href='#page-details';}
  else if(t==='CLICK HERE')href='#rsvp';
  else if(t.startsWith('Click on the player'))href='#music';
  else if(t.startsWith('Please join us'))content={field:'venueBlock.reception'};
  return{text:t,...binding?{binding}:{},...content?{content}:{},...href?{href}:{}};
 }
 const names=/OLIVIA|NATHAN|MELISSA|Serena|Harry|Medaline|Jacob|Caleb|Alexand[ae]r|Ekaterina|Marissa|Baylor|Monika/i;
 if(names.test(t)){
  if(/(Olivia and Caleb|first crossed|discovered)/i.test(t))content={field:'story'};
  else if(/\d{3}/.test(t))content={field:'contact'};
  else binding=/^(OLIVIA&|Alexandar|ALEXANDER|Marissa)$/i.test(t)?'bride':/^(NATHAN|EKATERINA|Baylor)$/i.test(t)?'groom':'names';
 }
 if(/^(M|J|B)$/.test(t))binding=t==='J'||t==='B'?'initialTwo':'initialOne';
 if(/EST\.|M & B/.test(t))binding='initials';
 if(/^(07\.16\.2028|13\.11\.2026|20\.08\.2027|July 16, 2028 Saturday|October|2028|16)$/.test(t))binding=/^October$/.test(t)?'month':t==='16'?'day':t==='2028'?'year':'date';
 if(/^at 6 o|^03:30 PM/.test(t))binding='time';
 if(/LITTLE WHITE CHAPEL|VILLA REGINA|Villa Bellavista|BOTANICAL GARDEN|PARK HOTEL|Cedar|Lakes Estate/i.test(t))binding='venue';
 if(/^(LONG BEACH|CA|LAKE COMO|ITALY|HUDSON VALLEY|NEW YORK|Bellagio, Lake Como, Italy|\(Garden on|8 Zerechnaya|Ryazan|123 vegas|Via delle Camelie)/i.test(t))binding='address';
 if(/^(11|12|13|14|15)$/.test(t)&&id==='paws-and-promises')binding='day';
 if(/^NOV$/.test(t))binding='month';
 if(/BY JULY|BEFORE AUGUST|Kindly respond|RSVP by/i.test(t))binding='deadline';
 if(context==='story'&&!heading.test(t)&&!binding){content={field:'story'};}
 if(context==='welcome'&&!heading.test(t)&&!binding)content={field:'welcome'};
 if(context==='faq'&&!heading.test(t)&&!binding){const qs=all.filter(l=>l.kind==='text'&&norm(l.text||'').endsWith('?'));const qi=qs.findIndex(l=>norm(l.text||'')===t);if(qi>=0)content={field:`faq.${qi}.question`};else{const bodies=all.filter(l=>l.kind==='text'&&!heading.test(norm(l.text||''))&&!norm(l.text||'').endsWith('?'));content={field:`faq.${bodies.findIndex(l=>norm(l.text||'')===t)}.answer`}}}
 if(context==='timeline'&&!heading.test(t)&&!binding){const times=all.filter(l=>/^\d{1,2}[:.]\d{2}(?:\s*[AP]M)?$/i.test(norm(l.text||'')));if(times.some(l=>norm(l.text||'')===t))content={field:`program.${times.findIndex(l=>norm(l.text||'')===t)}.time`};else{const events=all.filter(l=>l.kind==='text'&&!heading.test(norm(l.text||''))&&!/^\d{1,2}[:.]\d{2}(?:\s*[AP]M)?$/i.test(norm(l.text||'')));content={field:`program.${events.findIndex(l=>norm(l.text||'')===t)}.event`}}}
 if(context==='attire'&&!heading.test(t)&&!binding&&!content)content={field:/Registry|presence|contribut|gift|HONEYMOON/i.test(all.slice(0,index+1).filter(l=>l.text).map(l=>l.text).join(' '))?'gift':'dressCode'};
 if(context==='gift'&&!heading.test(t)&&!binding&&!content)content={field:'gift'};
 if(/contact|Questions before|WhatsApp|bridename@email|^\+7 995|^(Serena|Harry).*\d{3}/i.test(t))content={field:'contact'};
 if(/Hotel Larana|Mention our wedding|Via della Fornace|Castelnuovo|Strada Comunale|Località San|drive to venue|recommended options|hope these suggestions/i.test(t))content={field:'accommodation'};
 if(/Shuttle service|Taxis and rideshares/i.test(t))content={field:'transport'};
 if(/^Smart casual|^We kindly encourage/.test(t))content={field:'dressCode'};
 if(/Dinner and dancing/.test(t))content={field:'venueBlock.reception'};
 if(/RSVP|FILL OUT SURVEY|ATTANDENCE FORM|PLEASE RSVP HERE|Kindly Reply/i.test(t))href='#rsvp';
 if(/MAP|directions/i.test(t))href='#venue';
 if(/BOOK STAY/i.test(t))href='#stay';
 if(/HONEYMOON FUND|WEDDING REGISTRY/i.test(t))href='#gift';
 if(id==='a-perfect-match'&&view==='details'){
  if(/COCKTAIL ATTIRE|GARDEN PARTY FORMAL/.test(t))content={field:'dressCode'};
  else if(/WELCOME.*COCKTAILS|SHADOWS ON THE HUDSON/.test(t))content={field:'welcome'};
  else if(/CEREMONY OF LOVE|SEATED BY|COCKTAIL HOUR|ON-SITE/.test(t))content={field:'venueBlock.ceremony'};
  else if(/12 OLD MOUNTAIN|HUDSON VALLEY, NY/.test(t))binding='address';
  else if(/NEAREST AIRPORT|RIDESHARE|UBER|TRANSPORTATION|HOTELS, SATURDAY|PROVIDED TO|DEPARTS HOTEL/.test(t)&&t.length>25)content={field:'transport'};
  else if(/FOR YOUR CONVENIENCE|DUPONT|THE ERIE|THE CITYSCAPE|KINDLY BOOK/.test(t))content={field:'accommodation'};
  else if(/YOUR PRESENCE|IF YOU WOULD LIKE/.test(t))content={field:'gift'};
  else if(/IS THERE PARKING/.test(t))content={field:'faq.0.question'};
  else if(/YES, FREE/.test(t))content={field:'faq.0.answer'};
  else if(/ARE CHILDREN/.test(t))content={field:'faq.1.question'};
  else if(/WHILE WE ADORE/.test(t))content={field:'faq.1.answer'};
 }
 if(view==='rsvp'&&/AUGUST|PLEASE SUBMIT/.test(t))binding='deadline';
 if(id==='a-perfect-match'&&/^All you need is love$/i.test(t)){binding='musicTitle';content=undefined;href='#music'}
 if(id==='a-perfect-match'&&/^Our Song$/i.test(t))href='#music';
 if(context==='hero'&&t.length>50&&!binding&&!heading.test(t))content={field:'welcome'};
 if(context==='closing'&&t.length>40&&!binding)content={field:'contact'};
 return {text:t,...binding?{binding}:{},...content?{content}:{},...href?{href}:{}};
}
for(const id of IDS){
 base=`/templates/canva-pages/${id}/source-assets`;assets=new Map();await fs.mkdir('public'+base,{recursive:true});try{for(const entry of JSON.parse(await fs.readFile('public'+base+'/provenance.json')))assets.set(entry.source,entry.local);}catch{}
 const old=JSON.parse(execFileSync('git',['show',`HEAD:public/templates/canva-pages/${id}/layout.json`],{encoding:'utf8'}));
 const opening=['paws-and-promises','a-perfect-match'].includes(id);
 const views=id==='a-perfect-match'?['envelope','invitation','rsvp','details','story']:id==='paws-and-promises'?['envelope','invitation','rsvp']:['invitation'];
 const scene={version:1,id,entry:opening?'envelope':'invitation',presentation:'reference',continuous:!opening,navigation:false,fonts:`/templates/canva-pages/${id}/fonts.css`,variants:{desktop:[],mobile:[]}};
 const fonts=new Set();
 for(const width of[1440,390])for(const view of views){
  const raw=JSON.parse(await fs.readFile(`${sourceRoot}/${id}/${view}-${width}.json`));
  const used=new Set(raw.sections.flatMap(s=>s.layers).filter(l=>l.font).map(l=>fontFamily(l.font.split(',')[0])));
  for(const f of raw.fontDefinitions.filter(f=>used.has(f.family))){const url=await asset(f.url,null,path.extname(new URL(f.url).pathname));fonts.add(`@font-face{font-family:'QW Source6 ${id} ${f.family}';src:url('${url}');font-style:${f.style.includes('ITALIC')?'italic':'normal'};font-weight:${f.style.includes('BOLD')?700:400};font-display:swap}`)}
  let photo=0;const sections=[];
  for(const[si,s]of raw.sections.entries()){
   if(id==='forever-on-vinyl'&&si===raw.sections.length-1&&view==='invitation')continue;
   const all=deduplicateCanvaLayers(s.layers),layers=[];
   for(const[index,src]of all.entries()){
    if(id==='ever-after-national-park'&&si===1&&src.kind==='image'&&src.y<300&&src.w<50&&src.h<50)continue;
    const venueReference=id==='paws-and-promises'&&(src.source||'').includes('d8300730728689664143eed223f379d1');
    const decorativeScenery=id==='ever-after-national-park'&&(src.source||'').includes('a675d575be491d4c6a914062890f3cbe');
    let l={...src};if(venueReference)l.venueRole='ceremony';if(id==='forever-on-vinyl'&&si===0&&src.svg?.includes('146.28571428571428'))l.href='#music';for(const key of['source','svg','maskSvg','posterData','naturalWidth','naturalHeight','paint','animation','unhandledPaint'])delete l[key];
    if(l.kind==='image'){
     if(!venueReference&&!decorativeScenery&&(/\.jpe?g(?:\?|$)/.test(src.source||'') || photoPngs.has((src.source||'').split('/').pop())))l.photo=photo++;
     else if(src.svg)l.src=await asset('',Buffer.from(src.svg));
     else if(src.source?.startsWith('blob:')){const blob=raw.blobs[src.source];if(blob)l.src=await asset('',Buffer.from(blob.data,'base64'))}
     else if(src.source)l.src=await asset(src.source);
     if(src.maskSvg)l.maskSrc=await asset('',Buffer.from(src.maskSvg));
     if(!l.src&&l.photo===undefined)continue;
    }
    if(l.href){const h=new URL(l.href).hash;l.href=({'#page-0':'#envelope','#page-1':'#invitation','#page-2':'#rsvp','#page-3':'#page-details','#page-4':'#story'}[h])||(/maps/.test(l.href)?'#venue':/forms/.test(l.href)?'#rsvp':/hotel|booking/.test(l.href)?'#stay':undefined)}
    if(l.kind==='text'){Object.assign(l,bind(l.text||'',id,view,si,all,index));if(l.content)l._sourceLength=(l.text||'').length;if(l.binding||l.content){delete l.text;l.fit='box'}else if(l.h<(l.lineHeight||l.fontSize||0))l.h=l.lineHeight||l.fontSize;if(l.font)l.font=l.font.replace(/^([^,]+)/,f=>`"QW Source6 ${id} ${fontFamily(f)}"`)}
    layers.push(l);
   }
   if (id === 'a-perfect-match') {
    // Canva paints these transparent effect layers through a separate glyph pass.
    for (const layer of layers) {
     if (layer.color === 'rgba(0, 0, 0, 0)') layer.color = view === 'envelope' ? '#ffffff' : '#201c19';
     if (layer.text === 'JOINS US FOR') layer.text = 'JOIN US FOR';
    }
    if (view === 'envelope') {
     const extra = layers.findIndex(layer => layer.text === '&');
     if (extra >= 0) layers.splice(extra, 1);
    }
    if (view === 'invitation') for (const key of ['venue', 'address']) {
     const pair = layers.filter(layer => layer.binding === key);
     if (pair.length === 2) {
      pair[0].h += pair[1].h;
      layers.splice(layers.indexOf(pair[1]), 1);
     }
    }
   }
   const fieldGroups=new Map();
   for(const l of layers)if(l.content&&!l.content.range){const key=l.content.field;fieldGroups.set(key,[...(fieldGroups.get(key)||[]),l]);}
   for(const group of fieldGroups.values())if(group.length>1){group.sort((a,b)=>a.y-b.y||a.x-b.x);const total=group.reduce((n,l)=>n+(l._sourceLength||1),0);let offset=0;for(const l of group){const next=offset+(l._sourceLength||1);l.content.range=[offset/total,next/total];offset=next;}}
   for(const l of layers)delete l._sourceLength;
   for(const spot of raw.hotspots||[])if(spot.section===s.id){const href=({'#page-0':'#envelope','#page-1':'#invitation','#page-2':'#rsvp','#page-3':'#page-details','#page-4':'#story'})[new URL(spot.href).hash];if(href){const local=`${base}/hotspot.svg`;await fs.writeFile('public'+local,'<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="transparent"/></svg>');layers.push({kind:'image',src:local,x:spot.x,y:spot.y,w:spot.w,h:spot.h,href});}}
   if(id==='ever-after-national-park')for(const e of raw.embeds||[])if(e.kind==='other'&&e.section===s.id)layers.push({kind:'countdown',x:e.x,y:e.y,w:e.w,h:e.h,color:'#777f6c'});
   for(const e of raw.embeds||[])if(e.kind==='map'&&e.section===s.id)layers.push({kind:'map',x:e.x,y:e.y,w:e.w,h:e.h});
   if(view==='rsvp'&&si===Math.min(1,raw.sections.length-1)){layers.push({kind:'rsvp',x:s.width*.08,y:s.height*.15,w:s.width*.84,h:Math.max(s.height*.7,900)});s.height=Math.max(s.height,1200)}
   sections.push({id:`${id}-${view}-${si}`, width:s.width,height:s.height,background:s.background,kind:'scene',layers});
  }
  const variant=width===1440?'desktop':'mobile';scene.variants[variant].push({view,sections});
 }
 for(const variant of['desktop','mobile'])for(const p of old.variants[variant])if(p.view!=='envelope'&&p.view!=='invitation'){const captured=scene.variants[variant].find(v=>v.view===p.view);if(captured){const at=Math.max(0,captured.sections.length-1);captured.sections.splice(at,0,...p.sections.filter(s=>s.kind!=='scene'));}else scene.variants[variant].push(p);}
 await fs.writeFile(`public/templates/canva-pages/${id}/layout.json`,JSON.stringify(scene));await fs.writeFile(`public/templates/canva-pages/${id}/fonts.css`,[...fonts].join('\n'));
 await fs.writeFile('public'+base+'/provenance.json',JSON.stringify([...assets].map(([source,local])=>({source,local})),null,2));console.log('Imported',id);
}
// Apply verified semantic slots and refresh manifests after every capture import.
await import('./finalize-canva-first-six.mjs');
