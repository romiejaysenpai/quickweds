/** Repair semantic bindings without changing the measured source composition. */
import fs from 'node:fs/promises';
import sharp from 'sharp';
const ids=['forever-on-vinyl','lucky-in-love','paws-and-promises','a-perfect-match','groovy-ever-after'];
const roles={ 'forever-on-vinyl':{timeline:3,faq:5,attire:4},'lucky-in-love':{timeline:1,faq:3,attire:2},'paws-and-promises':{timeline:4,attire:5},'groovy-ever-after':{timeline:5,faq:7,attire:4} };
const norm=t=>{let lines=t.split('\n');return lines.length>7&&lines.filter(x=>x.trim()).every(x=>x.trim().length===1)?lines.join(''):t.replace(/\s+/g,' ').trim()};
const time=t=>/^\d{1,2}:\d{2}(?:\s*[AP]M)?$/i.test(t);
const match=(l,src)=>l.kind==='text'&&Math.abs(l.x-src.x)<1.2&&Math.abs(l.y-src.y)<1.2;
const assign=(l,field)=>{l.content={field};delete l.binding;delete l.text;l.fit='box';};
const cx=l=>l.x+l.w/2;
function splitGroups(region,raw){
 const groups=new Map();for(const l of region.layers)if(l.content?.field.startsWith('program.')||l.content?.field.startsWith('faq.'))groups.set(l.content.field,[...(groups.get(l.content.field)||[]),l]);
 for(const group of groups.values())if(group.length>1){group.sort((a,b)=>a.y-b.y||a.x-b.x);let lengths=group.map(l=>norm(raw.layers.find(s=>s.kind==='text'&&match(l,s))?.text||'').length||1),total=lengths.reduce((a,b)=>a+b,0),offset=0;for(let i=0;i<group.length;i++){group[i].content.range=[offset/total,(offset+lengths[i])/total];offset+=lengths[i];}}
}
const report=[];
for(const id of ids){const file=`public/templates/canva-pages/${id}/layout.json`,data=JSON.parse(await fs.readFile(file));let paletteCount=0;
 for(const [variant,width]of[['desktop',1440],['mobile',390]])for(const page of data.variants[variant]){
  let raw;try{raw=JSON.parse(await fs.readFile(`/tmp/qw24-first6/${id}/${page.view}-${width}.json`));}catch{continue;}
  for(const region of page.sections){const si=Number(region.id.match(/-(\d+)$/)?.[1]);if(!Number.isFinite(si)||!raw.sections[si])continue;const source=raw.sections[si];
   if(page.view==='invitation'&&roles[id]?.timeline===si){
    const times=source.layers.filter(l=>l.kind==='text'&&time(norm(l.text||''))).sort((a,b)=>a.y-b.y||a.x-b.x);const unique=times.filter((l,i)=>!times.slice(0,i).some(p=>Math.abs(p.y-l.y)<1&&Math.abs(p.x-l.x)<1));
    for(const src of source.layers.filter(l=>l.kind==='text')){let t=norm(src.text||'');const targets=region.layers.filter(l=>match(l,src));if(time(t)){const index=unique.findIndex(l=>Math.abs(l.x-src.x)<1&&Math.abs(l.y-src.y)<1);for(const l of targets)assign(l,`program.${index}.time`);}
     else if(src.y>Math.min(...unique.map(l=>l.y))){const previous=unique.filter(l=>l.y<src.y&&Math.abs(cx(l)-cx(src))<Math.max(l.w,src.w)*.65);const nearest=previous.sort((a,b)=>(src.y-a.y+Math.abs(cx(a)-cx(src))*.2)-(src.y-b.y+Math.abs(cx(b)-cx(src))*.2))[0];if(nearest){const index=unique.indexOf(nearest);for(const l of targets)assign(l,`program.${index}.event`);}}
    }
    splitGroups(region,source);region.optionalField='timeline';
   }
   if(page.view==='invitation'&&roles[id]?.faq===si){const questions=source.layers.filter(l=>l.kind==='text'&&norm(l.text||'').endsWith('?')).sort((a,b)=>a.y-b.y||a.x-b.x);const unique=questions.filter((l,i)=>!questions.slice(0,i).some(p=>Math.abs(p.y-l.y)<1&&Math.abs(p.x-l.x)<1));
    for(const src of source.layers.filter(l=>l.kind==='text')){const t=norm(src.text||'');if(['Q','A','FAQ','F','information','faq’s'].includes(t))continue;const targets=region.layers.filter(l=>match(l,src));const qi=unique.findIndex(q=>Math.abs(q.x-src.x)<1&&Math.abs(q.y-src.y)<1);if(qi>=0){for(const l of targets)assign(l,`faq.${qi}.question`);}else{const qs=unique.filter(q=>q.y<src.y&&Math.abs(cx(q)-cx(src))<Math.max(q.w,src.w)*.7);const q=qs.sort((a,b)=>(src.y-a.y+Math.abs(cx(a)-cx(src))*.25)-(src.y-b.y+Math.abs(cx(b)-cx(src))*.25))[0];if(q)for(const l of targets)assign(l,`faq.${unique.indexOf(q)}.answer`);}}
    splitGroups(region,source);region.optionalField='faq';
   }
   if(page.view==='invitation'&&roles[id]?.attire===si){let index=0;for(const src of source.layers){
    if(src.w<10||Math.abs(src.w-src.h)>Math.min(src.w,src.h)*.12)continue;
    let color;
    if(src.svg){const rgb=src.svg.match(/fill="rgb\((\d+),\s*(\d+),\s*(\d+)\)"/);if(rgb)color='#'+rgb.slice(1).map(Number).map(n=>n.toString(16).padStart(2,'0')).join('');}
    else if(id==='paws-and-promises'&&src.source?.startsWith('blob:')){const blob=raw.blobs[src.source];if(blob){const pixels=await sharp(Buffer.from(blob.data,'base64')).ensureAlpha().raw().toBuffer();for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>240){color='#'+[pixels[i],pixels[i+1],pixels[i+2]].map(n=>n.toString(16).padStart(2,'0')).join('');break;}}}
    if(!color)continue;
    const targets=region.layers.filter(l=>l.kind==='image'&&Math.abs(l.x-src.x)<1.2&&Math.abs(l.y-src.y)<1.2);for(const l of targets){l.paletteIndex=index;l.color=color;l.maskSrc=l.src;paletteCount++;}index++;}
    if(id==='groovy-ever-after'){const names=['Beige','Purple','Light green','Marsala'];for(const src of source.layers.filter(l=>l.kind==='text')){const i=names.indexOf(norm(src.text||''));if(i>=0)for(const l of region.layers.filter(l=>match(l,src))){l.binding='paletteColor.'+i;delete l.text;delete l.content;l.fit='box';}}}
   }
   if(id==='paws-and-promises'&&page.view==='invitation'&&si===1){const dates=source.layers.filter(l=>l.kind==='text'&&/^(11|12|13|14|15)$/.test(norm(l.text||'')));for(const src of source.layers.filter(l=>l.kind==='text')){const value=norm(src.text||'');let offset;if(/^(11|12|13|14|15)$/.test(value))offset=Number(value)-13;else if(value==='NOV'){const nearest=[...dates].sort((a,b)=>Math.abs(cx(a)-cx(src))-Math.abs(cx(b)-cx(src)))[0];offset=Number(norm(nearest.text))-13;}if(offset!==undefined)for(const l of region.layers.filter(l=>match(l,src))){l.binding=(value==='NOV'?'calendarMonth.':'calendarDay.')+offset;delete l.text;delete l.content;l.fit='box';}}}
   if(id==='paws-and-promises'&&page.view==='invitation'&&si===3)for(const src of source.layers.filter(l=>l.kind==='text'))if(norm(src.text||'')==='PARK HOTEL')for(const l of region.layers.filter(l=>match(l,src)))assign(l,'venue.reception');
   if(id==='forever-on-vinyl'&&page.view==='invitation'){if(si===0)for(const src of source.layers.filter(l=>l.kind==='text'))if(norm(src.text||'')==='OLIVIA&')for(const l of region.layers.filter(l=>match(l,src)))l.binding='brideAmpSuffix';const addresses=region.layers.filter(l=>l.binding==='address');if(addresses.length>1){addresses.sort((a,b)=>a.y-b.y);addresses.forEach((l,i)=>{assign(l,'address');l.content.range=[i/addresses.length,(i+1)/addresses.length]});}}
   for(const src of source.layers.filter(l=>l.kind==='text')){const t=norm(src.text||'');if(t==='reception to follow')for(const l of region.layers.filter(l=>match(l,src))){l.binding='receptionNote';delete l.text;delete l.content;l.fit='box';}if(t==='these colors for our special day')for(const l of region.layers.filter(l=>match(l,src))){l.content={field:'dressCode'};delete l.text;delete l.binding;l.fit='box';}}
   if(id==='a-perfect-match')for(const src of source.layers)if(/a4d0a7a0a69404488322278093319c14|9dbc2e6356aa4a7afbc5c8556e47c223/.test(src.source||''))for(const l of region.layers.filter(l=>l.kind==='image'&&Math.abs(l.x-src.x)<1.2&&Math.abs(l.y-src.y)<1.2))l.photoGrid=[2,2];
   for(const l of region.layers)if(l.href==='#stay')l.href='#travel';
  }
 }
 await fs.writeFile(file,JSON.stringify(data));report.push({id,paletteLayers:paletteCount});
}
console.log(JSON.stringify(report));
