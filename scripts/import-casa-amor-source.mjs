/** Imports measured source Canva compositions as inert locally hosted artwork and editable text. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { deduplicateCanvaLayers } from './import-pixaro-canva.mjs';
const sourceRoot=process.argv[2] || '/tmp/qw24-integration';
const base='/templates/canva-pages/casa-amor/assets';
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
const slug='casa-amor',id=slug,scene={version:1,id,entry:'invitation',presentation:'reference',continuous:false,navigation:false,fonts:'/templates/canva-pages/casa-amor/fonts.css',variants:{desktop:[],mobile:[]}};
const fontRules=new Set();
function casaBind(t,page,section,index,all){
 const text=normalize(t),out={};
 const nav={FAQ:'#casa-page-6',REGISTRY:'#casa-page-5',RSVP:'#rsvp',TRAVEL:'#casa-page-2',DETAILS:'#casa-page-1',HOME:'#casa-page-0','OPEN IN MAPS':'#venue','VISIT WEBSITE':'#stay'}; if(nav[text])out.href=nav[text];
 if(/adults-only|Shuttle service|Complimentary parking|RECEPTION TO FOLLOW/i.test(text))out.content={field:/RECEPTION/i.test(text)?'venueBlock.reception':/children|adults/i.test(text)?'children':'transport'};
 if(text==='FORMAL ATTIRE')out.content={field:'dressCode'};
 if(/Antonio|Valeria/i.test(text))out.binding=/@|EMAIL/i.test(text)?undefined:'names';
 if(/@EMAIL|111-222-3333/i.test(text))out.content={field:text.includes('@')?'publicEmail':'publicPhone'};
 if(/LOS [ÁA]NGELES/i.test(text))out.binding='address';
 if(/08.07.2027|SATURDAY, AUGUST|PLEASE RESPOND BY|RSVP by June/i.test(text))out.binding=/RESPOND|RSVP/.test(text)?'deadline':'date';
 if(/THREE O.CLOCK/.test(text))out.binding='time';
 if(/111 [WS]\.|Holy Angels|Hacienda San Angel/.test(text))out.content={field:/Hacienda|111 S/.test(text)?'venueBlock.reception':'venueBlock.ceremony'};
 if(/WE ARE SO EXCITED/i.test(text))out.content={field:'welcome'};
 if(/WHAT STARTED|THROUGH COUNTLESS|WE ARE SO GRATEFUL FOR THE JOURNEY/i.test(text)){const parts=all.filter(l=>/WHAT STARTED|THROUGH COUNTLESS|WE ARE SO GRATEFUL FOR THE JOURNEY/i.test(l.text||'')).sort((a,b)=>a.y-b.y);const n=parts.indexOf(all[index]);out.content={field:'story',range:[n/parts.length,(n+1)/parts.length]};}
 if(/^\d{1,2}:\d{2} [AP]M$/.test(text)){const times=all.filter(l=>/^\d{1,2}:\d{2} [AP]M$/.test(normalize(l.text||''))).sort((a,b)=>a.y-b.y);out.content={field:'program.'+times.findIndex(l=>l===all[index])+'.time'};}
 if(/^(GRAND EXIT|LAST DANCE|DANCING|FIRST DANCE|DINNER|RECEPTION BEGINS|COCKTAIL HOUR|CERMONY)$/.test(text)){const events=all.filter(l=>/^(GRAND EXIT|LAST DANCE|DANCING|FIRST DANCE|DINNER|RECEPTION BEGINS|COCKTAIL HOUR|CERMONY)$/.test(normalize(l.text||''))).sort((a,b)=>a.y-b.y);out.content={field:'program.'+events.findIndex(l=>l===all[index])+'.event'};}
 if(/Suit and tie|Floor-length|We kindly ask guests/.test(text))out.content={field:'dressCode'};
 if(page===2&&section>0&&!/^(TRAVELING TO|AIRPORT INFORMATION|RECOMMENDED HOTELS|TRANSPORTATION|Our Favorites|VISIT WEBSITE|MUST-SEE ATTRACTION|THINGS TO DO|SHOPPING|DRINKS & NIGHTLIFE|DINING|CAFÉ|Los Angeles)$/.test(text))out.content={field:section===3?'accommodation':'transport'};
 if(page===5&&text.length>65)out.content={field:'gift'};
 if(page===6&&text.length>18&&!/FREQUENT|FAQ|QUESTIONS/i.test(text)){const texts=all.filter(l=>l.kind==='text'&&(l.text||'').length>18&&!/FREQUENT|FAQ|QUESTIONS/i.test(l.text)).sort((a,b)=>a.y-b.y);const n=texts.findIndex(l=>l===all[index]);out.content={field:'faq.'+Math.floor(n/2)+'.'+(n%2?'answer':'question')};}
 return out;
}
for(const width of[1440,390])for(const page of[0,1,2,4,5,6]){
 const raw=JSON.parse(await fs.readFile(`${sourceRoot}/${slug}/source${page}-${width}.json`,'utf8'));
 const used=new Set(raw.sections.flatMap(s=>s.layers).filter(l=>l.font).map(l=>fontFamily(l.font.split(',')[0])));
 for(const f of raw.fontDefinitions.filter(f=>used.has(f.family))){const src=await asset(f.url,null,path.extname(new URL(f.url).pathname));fontRules.add(`@font-face{font-family:'QW Casa ${f.family}';src:url('${src}');font-style:${f.style.includes('ITALIC')?'italic':'normal'};font-weight:${f.style.includes('BOLD')?700:400};font-display:swap}`)}
 const sections=[];let photo=0;
 for(const[si,s]of raw.sections.entries()){
  const all=deduplicateCanvaLayers(s.layers),layers=[];
  for(const[li,source]of all.entries()){
   const l={...source};for(const key of['source','svg','maskSvg','posterData','naturalWidth','naturalHeight','paint','animation','unhandledPaint'])delete l[key];
   if(l.kind==='image'){
    if(/\.jpe?g(?:\?|$)|2216215df0aff08569760dd8e37dd2e1\.png/.test(source.source||'')){l.photo=photo++;}
    else if(source.svg)l.src=await asset('',Buffer.from(source.svg));
    else if(source.source?.startsWith('blob:'))l.src=await asset('',Buffer.from(raw.blobs[source.source].data,'base64'));
    else if(source.source)l.src=await asset(source.source);
    if(source.maskSvg)l.maskSrc=await asset('',Buffer.from(source.maskSvg));
    if(!l.src&&l.photo===undefined)continue;
   }
   if(l.href){const h=new URL(l.href).hash;l.href=/^#page-[34]$/.test(h)?'#rsvp':/^#page-/.test(h)?'#casa-'+h.slice(1):/forms/.test(l.href)?'#rsvp':undefined;}
   if(l.kind==='text'){Object.assign(l,casaBind(l.text||'',page,si,li,all));if(l.binding||l.content){delete l.text;l.fit='box'}if(l.color)l.color='#8b5131';if(l.font)l.font=l.font.replace(/^([^,]+)/,f=>`"QW Casa ${fontFamily(f)}"`)}
   layers.push(l);
  }
  if(page===0&&si===4)layers.push({kind:'countdown',x:s.width*.12,y:s.height*.1,w:s.width*.76,h:s.height*.8,color:'#8b5131'});
  for(const embed of raw.embeds||[])if(embed.kind==='map'&&embed.section===s.id)layers.push({kind:'map',x:embed.x,y:embed.y,w:embed.w,h:embed.h});
  sections.push({id:`casa-source-${page}-${si}`,anchor:si===0?'casa-page-'+page:undefined,kind:'scene',width:s.width,height:s.height,background:s.background,layers});
 }
 scene.variants[width===1440?'desktop':'mobile'].push({view:({0:'invitation',1:'details',2:'travel',4:'rsvp',5:'gift',6:'faq'})[page],sections});
}
for (const variant of ['desktop','mobile']) { const pages=scene.variants[variant],details=pages.filter(page=>['details','travel','gift','faq'].includes(page.view)).flatMap(page=>page.sections); const width=variant==='mobile'?390:1280; scene.variants[variant]=pages.filter(page=>['invitation','rsvp'].includes(page.view)); scene.variants[variant].push({view:'story',sections:[{id:'casa-amor-story',kind:'story',width,height:640,background:'#fffaf4',layers:[]}]},{view:'details',sections:[...details,...['details','travel','gift','timeline','attire','faq'].map(kind=>({id:'casa-amor-native-'+kind,kind,width,height:640,background:'#fffaf4',layers:[]}))]}); }
await fs.writeFile('public/templates/canva-pages/casa-amor/layout.json',JSON.stringify(scene));
await fs.writeFile('public/templates/canva-pages/casa-amor/fonts.css',[...fontRules].join('\n'));
await fs.writeFile('public/templates/canva-pages/casa-amor/manifest.json',JSON.stringify({id,source:'https://daintiestdesigns.my.canva.site/beige-example-talavera-terracotta-wedding-website',method:'Measured original desktop and mobile source pages',panelAssets:[],assets:[...new Set(assets.values())]},null,2));
