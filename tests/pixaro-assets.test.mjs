import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import postcss from 'postcss';
const framer = JSON.parse(fs.readFileSync('src/lib/pixaro-framer-designs.json'));
const canva = JSON.parse(fs.readFileSync('src/lib/pixaro-canva-designs.json'));
const local = url => { assert.ok(url.startsWith('/templates/'), url); assert.ok(fs.existsSync(`public${url}`), url); };
test('all 45 planned presentations have unique selectable identities and preview artwork', () => {
  assert.equal(framer.length, 33); assert.equal(canva.length, 12);
  assert.equal(framer.filter(d=>d.format==='invitation').length, 15);
  assert.equal(framer.filter(d=>d.format==='save-the-date').length, 18);
  const ids = new Set();for(const d of [...framer,...canva]){assert.ok(!ids.has(d.id));ids.add(d.id);local(d.preview);}
});
test('all four Framer states contain inert local presentation data with wedding RSVP slots', () => {
  for(const d of framer){const scene=JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${d.slug}.json`));
    for(const variant of Object.values(scene.variants))for(const [state,tree]of Object.entries(variant)){
      let opens=0,replies=0;
      function visit(n){if(typeof n==='string')return;assert.ok(!['script','iframe','object','embed'].includes(n.tag));for(const[k,v]of Object.entries(n.attrs)){assert.ok(!/^on/i.test(k));if(['src','poster'].includes(k))local(v);}assert.ok(!JSON.stringify(n.style).includes('https://'));if(n.action==='open')opens++;if(n.slot==='rsvp')replies++;n.children.forEach(visit)}visit(tree);
      if(state==='closed')assert.ok(opens>0, d.slug);
      if(state==='open'&&d.format==='invitation')assert.equal(replies,1,d.slug);
    }
    const css=fs.readFileSync(`public/templates/cinematic/expanded/${d.slug}.css`,'utf8');assert.ok(!css.includes('https://'));const ast=postcss.parse(css);ast.walkRules(r=>{if(r.parent?.type==='atrule'&&/keyframes/.test(r.parent.name))return;for(const match of r.selector.matchAll(/\.([a-zA-Z_][\w-]*)/g))assert.ok(match[1].startsWith(`px-${d.slug}--`),r.selector)});
  }
});
test('Canva layers keep separate editable text and locally hosted media and fonts',()=>{
 for(const d of canva){const scene=JSON.parse(fs.readFileSync(`public/templates/canva-pages/${d.id}/layout.json`));local(scene.fonts);for(const views of Object.values(scene.variants)){assert.equal(views.length,2);for(const view of views){let fields=0;for(const region of view.sections)for(const layer of region.layers){for(const key of ['src','maskSrc'])if(layer[key])local(layer[key]);if(layer.binding||layer.content)fields++;}if(view.view==='invitation')assert.ok(fields>0,d.slug);}}}
});
test('expanded assets retain accurate hashes and source provenance',()=>{
 for(const file of ['public/templates/cinematic/expanded/assets.json','public/templates/cinematic/canva-assets/assets.json'])for(const asset of JSON.parse(fs.readFileSync(file))){const bytes=fs.readFileSync(`public${asset.local}`);assert.equal(bytes.length,asset.bytes);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),asset.sha256);assert.ok(asset.source);assert.ok(asset.usageRights);}
});
