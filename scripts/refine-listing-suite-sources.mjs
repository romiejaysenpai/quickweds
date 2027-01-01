/** Reconstruct observed Etsy listing compositions where public live demos are unavailable.
 * These layouts are reference reconstructions, not measured Canva source captures. */
import fs from 'node:fs/promises';
const records={
 'library-of-us':{source:'https://www.etsy.com/listing/4502046865/dark-academia-wedding-website-template',paper:'#f3eee5',ink:'#3b1920',accent:'#551e26'},
 'golden-heritage':{source:'https://www.etsy.com/listing/4444551386/ghanaian-traditional-wedding-invitation',paper:'#fff4d8',ink:'#593e29',accent:'#a47c35'},
 'double-happiness':{source:'https://www.etsy.com/uk/listing/4467207004/wedding-website-template-canva-online',paper:'#fff6f1',ink:'#851a25',accent:'#af303b'},
};
const serif='var(--font-cormorant-loaded), Georgia, serif',script='var(--font-pinyon-loaded), cursive';
function layer(text,x,y,w,h,fontSize,color,font=serif,field){return {kind:'text',x,y,w,h,fontSize,lineHeight:fontSize*1.3,font,color,align:'center',fit:'box',...(field?{content:{field}}:{text})};}
for(const[id,p]of Object.entries(records)){
 if (id === 'library-of-us') continue; // Replaced by the measured Library import.
 const file=`public/templates/canva-pages/${id}/layout.json`,scene=JSON.parse(await fs.readFile(file,'utf8'));
 for(const variant of['mobile','desktop']){
  const mobile=variant==='mobile',W=mobile?390:1280,H=mobile?660:850;
  const pages=scene.variants[variant];
  if(id==='library-of-us'){
   const hero=pages.find(page=>page.view==='invitation').sections[0];
   hero.background=p.paper;hero.layers=hero.layers.filter(l=>!l.src?.includes('stacks.svg')&&!l.src?.includes('vignette')&&!l.src?.includes('parchment'));
   const portrait=hero.layers.find(l=>l.photo!==undefined);Object.assign(portrait,{x:W*.06,y:mobile?90:150,w:W*.88,h:mobile?270:470});delete portrait.clip;
   hero.layers=hero.layers.filter(l=>l.kind!=='text'||!['THE LIBRARY OF','The Ceremony'].includes(l.text));
   for(const l of hero.layers.filter(l=>l.kind==='text')){l.color=p.ink;if(l.binding==='names')Object.assign(l,{x:W*.07,y:mobile?26:45,w:W*.86,h:mobile?65:100,font:serif,fontSize:mobile?29:60});if(l.binding==='date')l.y=mobile?385:655;}
  }
  if(id==='golden-heritage'){
   const envelope=pages.find(page=>page.view==='envelope').sections[0];
   const art=envelope.layers.find(l=>l.src?.endsWith('ivory.svg'));if(art){const original=await fs.readFile('public'+art.src,'utf8');const local=`/templates/canva-pages/${id}/lavender-source.svg`;await fs.writeFile('public'+local,original.replace(/#fffaf0|#fff9ec|#fffdf4|#fff5dc|#f7eed9|#ede0e0|#e0cccc|#d9b695/gi,'#e9dff0'));art.src=local;}
   envelope.background='#fff4d8';
  }
  if(id==='double-happiness'){
   const invitation=pages.find(page=>page.view==='invitation').sections[0];
   const local=`/templates/canva-pages/${id}/ruby-quatrefoil.svg`;
   const motif='<path d="M10 2A5 5 0 0 1 18 10A5 5 0 0 1 10 18A5 5 0 0 1 2 10A5 5 0 0 1 10 2Z" fill="none" stroke="#d8af8d" stroke-width=".6"/>';
   await fs.writeFile('public'+local,`<svg xmlns="http://www.w3.org/2000/svg" width="390" height="730"><defs><pattern id="q" width="20" height="20" patternUnits="userSpaceOnUse">${motif}</pattern></defs><rect width="390" height="730" fill="#fff6f1"/><rect x="18" y="18" width="354" height="694" fill="url(#q)"/><rect x="39" y="38" width="312" height="654" rx="145" fill="#fff6f1" stroke="#a72b37"/></svg>`);
   invitation.layers.unshift({kind:'image',src:local,x:0,y:0,w:W,h:invitation.height});
  }
  const body=[];
  const specs=[['Our Story','story'],['The Ceremony','venueBlock.ceremony'],['The Reception','venueBlock.reception'],['Travel & Accommodation','accommodation'],['Wedding Day','program.0.inline'],['Dress Code','dressCode'],['Registry','gift'],['Questions & Answers','faq.0.answer'],['With Love','contact']];
  for(const[i,[heading,field]]of specs.entries()){
   const dark=id==='library-of-us'&&i%3===1,background=dark?p.accent:p.paper,ink=dark?'#fff7e8':p.ink;
   const layers=[layer(heading,W*.08,H*.1,W*.84,H*.15,mobile?34:64,ink,id==='library-of-us'?serif:script),layer('',W*.12,H*.32,W*.76,H*.43,mobile?20:34,ink,serif,field)];
   if(field==='story')layers.push({kind:'image',photo:1,x:W*.25,y:H*.72,w:W*.5,h:H*.25});
   if(field==='program.0.inline'){layers[1].h=H*.12;for(let n=1;n<4;n++)layers.push(layer('',W*.12,H*(.32+n*.14),W*.76,H*.12,mobile?19:31,ink,serif,`program.${n}.inline`));}
   if(field==='faq.0.answer'){layers[1].y=H*.42;layers[1].h=H*.2;layers.push(layer('',W*.12,H*.28,W*.76,H*.13,mobile?22:36,ink,serif,'faq.0.question'));}
   body.push({id:`${id}-source-${i}`,kind:'scene',anchor:`${id}-source-${i}`,width:W,height:H,background,layers});
  }
  scene.variants[variant]=pages.filter(page=>['envelope','invitation'].includes(page.view));
  scene.variants[variant].push({view:'story',sections:[body[0],{id:id+'-native-story',kind:'story',width:W,height:640,background:p.paper,layers:[]}]},{view:'details',sections:[...body.slice(1),...['details','travel','gift','timeline','attire','faq'].map(kind=>({id:id+'-native-'+kind,kind,width:W,height:640,background:p.paper,layers:[]}))]});
 }
 const original=JSON.parse(await fs.readFile(`public/templates/canva-pages/${id}/manifest.json`,'utf8'));
 await fs.writeFile(file,JSON.stringify(scene));await fs.writeFile(`public/templates/canva-pages/${id}/manifest.json`,JSON.stringify({...original,source:p.source,method:'Reconstruction from observed listing images; original live website unavailable',referenceNotes:id==='library-of-us'?'Cream and burgundy editorial serif composition; user portraits replace source reference photography.':id==='golden-heritage'?'Lavender envelope, warm ivory and gold invitation suite with editable names, date and ceremony.':'Two-page red envelope and ruby quatrefoil save-the-date composition; QuickWeds planning details are supplemental.'},null,2));
 console.log('Updated listing reconstruction',id);
}
// Observed Renaissance ornament was isolated from the original listing, without names or event details.
const libraryFile='public/templates/canva-pages/library-of-us/layout.json';
const library=JSON.parse(await fs.readFile(libraryFile,'utf8'));
for(const variant of ['mobile','desktop']){
 const r=library.variants[variant].find(page=>page.view==='invitation').sections[0],m=variant==='mobile',W=r.width;
 r.height=m?900:1300;r.layers=r.layers.filter(l=>l.src!=='/templates/canva-pages/library-of-us/renaissance-source.webp');
 r.layers.push({kind:'image',src:'/templates/canva-pages/library-of-us/renaissance-source.webp',x:W*.06,y:m?390:650,w:W*.88,h:m?160:400});
 for(const l of r.layers.filter(l=>l.kind==='text')){if(l.binding==='names')Object.assign(l,{y:m?105:165,color:'#fffaf3'});if(l.binding==='date')Object.assign(l,{y:m?315:565,color:'#fffaf3'});if(l.binding==='venue')l.y=m?635:1110;if(l.binding==='time')l.y=m?685:1170;if(l.href)l.y=r.height-65;}
 r.layers.push(layer('THE CEREMONY',W*.1,m?570:1070,W*.8,m?45:65,m?26:40,'#493227',serif));
}
await fs.writeFile(libraryFile,JSON.stringify(library));
