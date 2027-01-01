import fs from 'node:fs/promises';
const ids=['golden-heritage','double-happiness'];
const text=(binding,x,y,w,h,size,color,font='var(--font-cormorant-loaded),Georgia,serif')=>({kind:'text',binding,x,y,w,h,fontSize:size,lineHeight:size*1.3,align:'center',fit:'box',color,font});
for(const id of ids){
 const file=`public/templates/canva-pages/${id}/layout.json`,d=JSON.parse(await fs.readFile(file,'utf8'));
 for(const variant of ['mobile','desktop']){
  const m=variant==='mobile',W=m?390:1280;
  for(const page of d.variants[variant])if(['story','details'].includes(page.view)){
   page.sections=page.sections.filter(region=>region.kind!=='scene');
   for(const r of page.sections)Object.assign(r,{height:640,background:id==='library-of-us'?'#f3eee5':id==='golden-heritage'?'#fff4e3':'#fff6f1',headingFont:'var(--font-cormorant-loaded),Georgia,serif',bodyFont:'var(--font-cormorant-loaded),Georgia,serif',headingColor:id==='double-happiness'?'#861b2a':'#493227',bodyColor:'#493227',layers:[]});
  }
  if(id==='golden-heritage'){
   const artW=m?W:690,H=artW*1500/1049,left=(W-artW)/2,frame=d.variants[variant].find(page=>page.view==='invitation').sections[0],ink='#694524';
   frame.width=W;frame.height=H+90;frame.background='#fff4e3';
   frame.layers=[{kind:'image',src:`/templates/canva-pages/${id}/stationery.webp`,x:left,y:0,w:artW,h:H},text('names',left+artW*.18,H*.43,artW*.64,H*.12,m?31:53,ink,'var(--font-pinyon-loaded),cursive'),text('date',left+artW*.2,H*.57,artW*.6,H*.055,m?18:29,ink),text('time',left+artW*.2,H*.64,artW*.6,H*.05,m?17:27,ink),text('venue',left+artW*.18,H*.71,artW*.64,H*.065,m?19:32,ink),text('address',left+artW*.2,H*.79,artW*.6,H*.095,m?16:26,ink)];
   for(const[i,[label,href]]of[['Our story','#story'],['Details','#page-details'],['RSVP','#rsvp']].entries())frame.layers.push({...text(undefined,left+artW*(.08+i*.3),H+20,artW*.24,48,m?13:19,ink),text:label,href});
  }
  if(id==='double-happiness'){
   const frame=d.variants[variant].find(page=>page.view==='envelope').sections[0],artW=m?W:660,H=artW*1.5,left=(W-artW)/2;
   frame.width=W;frame.height=H;frame.background='#fae7e3';frame.layers=[{kind:'image',src:`/templates/canva-pages/${id}/stationery.webp`,x:left,y:0,w:artW,h:H},text('initials',left+artW*.43,H*.49,artW*.14,H*.055,m?19:30,'#e9c3a0','var(--font-pinyon-loaded),cursive'),{...text(undefined,left+artW*.2,H*.78,artW*.6,48,m?13:19,'#7e1b26'),text:'TAP TO OPEN',href:'#invitation'}];
  }
 }
 await fs.writeFile(file,JSON.stringify(d));
}
// The source registry vendor boxes and policy assertions are placeholders, not couple data.
const file='public/templates/canva-pages/casa-amor/layout.json',c=JSON.parse(await fs.readFile(file,'utf8'));
for(const variant of ['mobile','desktop'])for(const page of c.variants[variant])for(const r of page.sections){
 if(r.id.startsWith('casa-source-5-'))r.layers=r.layers.filter(l=>l.kind!=='text'||/^(REGISTRY|HOME|DETAILS|TRAVEL|RSVP|FAQ)$/.test(l.text||''));
 for(const l of r.layers)if(l.text&&/reception immediately|one response per household|include all guests attending|complimentary|shuttle|adults.only|AMAZON|ZOLA|HONEYFUND/i.test(l.text)){l.content={field:/reception/i.test(l.text)?'venueBlock.reception':/AMAZON|ZOLA|HONEYFUND/.test(l.text)?'gift':/adult/i.test(l.text)?'children':'transport'};delete l.text;}
}
await fs.writeFile(file,JSON.stringify(c));
