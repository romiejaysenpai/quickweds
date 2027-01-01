import fs from 'node:fs/promises';
const ids=['forever-on-vinyl','lucky-in-love','paws-and-promises','ever-after-national-park','a-perfect-match','groovy-ever-after'];
const sources=['https://rsvp-now.my.canva.site/vinyl-record-website','https://rsvp-now.my.canva.site/85','https://p143306.my.canva.site/paw-wedding-website','https://eclecticspell.my.canva.site/08-wedding-website','https://studioack.my.canva.site/classic','https://wedding-retro-photo.my.canva.site/bold-wedding'];
// Source hotel scenery remains a fallback while an uploaded ceremony photograph takes precedence.
const id='paws-and-promises',file=`public/templates/canva-pages/${id}/layout.json`,data=JSON.parse(await fs.readFile(file));
const assets=JSON.parse(await fs.readFile(`public/templates/canva-pages/${id}/source-assets/provenance.json`));
const venue=assets.find(a=>a.source.includes('d8300730728689664143eed223f379d1'))?.local;
if(venue)for(const[variant,width]of[['desktop',1440],['mobile',390]]){const raw=JSON.parse(await fs.readFile(`/tmp/qw24-first6/${id}/invitation-${width}.json`));const region=data.variants[variant].find(p=>p.view==='invitation').sections.find(s=>s.id.endsWith('-invitation-3'));const picture=raw.sections[3].layers.find(l=>(l.source||'').includes('d8300730728689664143eed223f379d1'));if(picture&&region)for(const l of region.layers)if(l.kind==='image'&&Math.abs(l.x-picture.x)<1.2&&Math.abs(l.y-picture.y)<1.2){delete l.photo;l.src=venue;l.venueRole='ceremony';}}
await fs.writeFile(file,JSON.stringify(data));
await import('./refine-canva-first-six.mjs');
for(const[idIndex,id]of ids.entries()){
 const dir=`public/templates/canva-pages/${id}`,scene=JSON.parse(await fs.readFile(dir+'/layout.json'));let manifest={id};try{manifest=JSON.parse(await fs.readFile(dir+'/manifest.json'));}catch{}
 const art=new Set();for(const pages of Object.values(scene.variants))for(const p of pages)for(const r of p.sections)for(const l of r.layers)for(const path of[l.src,l.maskSrc,l.photoFrame?.src])if(path)art.add(path);
 let fonts=await fs.readFile('public'+scene.fonts,'utf8');
 if(id==='a-perfect-match'&&!fonts.includes('source-photo-toning')){fonts+='\n/* source-photo-toning */\n[data-canva-wedding="a-perfect-match"] [data-canva-photo] img{filter:grayscale(1)}\n';await fs.writeFile('public'+scene.fonts,fonts);}
for(const match of fonts.matchAll(/url\(['"]?([^)'"\s]+)/g))if(match[1].startsWith('/'))art.add(match[1]);
 manifest.assets=[...art];manifest.panelAssets=[];manifest.source=sources[idIndex];await fs.writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2));
}
