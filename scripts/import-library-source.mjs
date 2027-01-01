/** Imports measured source Canva compositions as inert locally hosted artwork and editable text. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { deduplicateCanvaLayers } from './import-pixaro-canva.mjs';
const sourceRoot=process.argv[2] || '/tmp/qw24-integration';
const base='/templates/canva-pages/library-of-us/assets';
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
const slug='library-of-us',id=slug,scene={version:1,id,entry:'invitation',presentation:'reference',continuous:true,navigation:false,fonts:'/templates/canva-pages/library-of-us/fonts.css',variants:{desktop:[],mobile:[]}};
const fontRules=new Set();

for(const width of [1440,390]){
 const raw=JSON.parse(await fs.readFile(`${sourceRoot}/${slug}/invitation-${width}.json`,'utf8'));
 const used=new Set(raw.sections.flatMap(s=>s.layers).filter(l=>l.font).map(l=>fontFamily(l.font.split(',')[0])));
 for(const f of raw.fontDefinitions.filter(f=>used.has(f.family))){const src=await asset(f.url,null,path.extname(new URL(f.url).pathname));fontRules.add(`@font-face{font-family:'QW Library ${f.family}';src:url('${src}');font-style:${f.style.includes('ITALIC')?'italic':'normal'};font-weight:${f.style.includes('BOLD')?700:400};font-display:swap}`)}
 const sections=[];let photo=0;
 for(const[si,s]of raw.sections.entries()){
 const all=deduplicateCanvaLayers(s.layers),layers=[];
 for(const source of all){
 const l={...source};for(const key of['source','svg','maskSvg','posterData','naturalWidth','naturalHeight','paint','animation','unhandledPaint'])delete l[key];
 if(l.kind==='image'){
 if(/e84fc2acc5d841ad84bdc115ac55fe60/.test(source.source||''))continue;
 if(source.svg)l.src=await asset('',Buffer.from(source.svg));
 else if(source.source?.startsWith('blob:'))l.src=await asset('',Buffer.from(raw.blobs[source.source].data,'base64'));
 else if(source.source)l.src=await asset(source.source);
 if(source.maskSvg)l.maskSrc=await asset('',Buffer.from(source.maskSvg));
 if(!l.src)continue;
 if(/4bc2c7b313babf0062441796a5f6f0d4|a7d7b3453938f0e1fc8a570d2aeb9b46/.test(source.source||'')){delete l.src;l.photo=photo++;}
 }
 delete l.href;
 if(l.kind==='text'){
 const t=normalize(l.text||'');
 if(/CATHERINE.*ALEXANDER/i.test(t))l.binding='names';
 else if(/August 23|23.08.2026/.test(t))l.binding='date';
 else if(/We’ve chosen/.test(t))l.content={field:'venueBlock.ceremony'};
 else if(/No need to get fancy/.test(t))l.content={field:'dressCode'};
 else if(/We’re having our post/.test(t))l.content={field:'venueBlock.reception'};
 else if(si===4){if(t==='email us at'){}else if(t.includes('@'))l.content={field:'publicEmail'};else {let bodies=all.filter(x=>x.kind==='text'&&!normalize(x.text||'').includes('@')&&normalize(x.text||'')!=='email us at');let n=bodies.indexOf(source);l.content={field:'gift',range:[n/bodies.length,(n+1)/bodies.length]};}}
 else if(si===5&&!/^(FREQUENTLY ASKED|QUESTIONS|0[123])$/.test(t)){let q=/^(What time|Can I bring|Where should)/.test(t);let n=/What time|We recommend/.test(t)?0:/Can I bring|As this/.test(t)?1:2;l.content={field:'faq.'+n+'.'+(q?'question':'answer')};}
 else if(si===6){if(t==='RSVP')l.href='#rsvp';else if(/GET IN TOUCH/.test(t)){}else if(t.includes('@'))l.content={field:'publicEmail'};else if(/123/.test(t))l.content={field:'publicPhone'};else if(/Alexander Hills|Catherine Howe/.test(t))l.content={field:'contact'};}
 if(l.binding||l.content){delete l.text;l.fit='box'}
 if(l.font)l.font=l.font.replace(/^([^,]+)/,f=>`"QW Library ${fontFamily(f)}"`)
 }
 layers.push(l)
 }
 if(si===1){const card=all.find(l=>/a11d3f949d172f99823960116f052fc6/.test(l.source||''));if(card)layers.push({kind:'text',binding:'names',x:card.x+card.w*.12,y:card.y+card.h*.37,w:card.w*.76,h:card.h*.22,font:'Cormorant Garamond',fontSize:width===390?13:20,color:'#5d4235',align:'center',fit:'box'},{kind:'text',binding:'date',x:card.x+card.w*.12,y:card.y+card.h*.65,w:card.w*.76,h:card.h*.1,font:'Cormorant Garamond',fontSize:width===390?8:12,color:'#5d4235',align:'center',fit:'box'});}
 sections.push({id:`library-source-${si}`,kind:'scene',width:s.width,height:s.height,background:s.background,layers});
 }
 const w=width===390?390:1440;
 scene.variants[width===390?'mobile':'desktop']=[{view:'invitation',sections},{view:'story',sections:[{id:'library-native-story',kind:'story',width:w,height:640,background:'#f7f1e7',layers:[]}]},{view:'details',sections:['details','travel','gift','timeline','attire','faq'].map(kind=>({id:'library-native-'+kind,kind,width:w,height:640,background:'#f7f1e7',layers:[]}))}];
}
await fs.writeFile('public/templates/canva-pages/library-of-us/layout.json',JSON.stringify(scene));
await fs.writeFile('public/templates/canva-pages/library-of-us/fonts.css',[...fontRules].join('\n'));
await fs.writeFile('public/templates/canva-pages/library-of-us/manifest.json',JSON.stringify({id,source:'https://editexample.my.canva.site/dark-academia-website',method:'Measured original full desktop and mobile source',panelAssets:[],assets:[...new Set(assets.values())]},null,2));
