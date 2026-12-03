import fs from 'node:fs';

// Explicit content ownership for pinned scenes. Decorative frames remain separate.
const dateClasses = new Set(['mn-date', 'mn-night-d', 'ic-date', 'ic-end-d', 'sb-date', 'sb-end-d', 'pl-date', 'pl-close-date']);
const photoSources = {
  'bordeaux-jewel': ['5ea4b622a4189b8a4e2bc7af'],
  oliveto: ['6e2db636b74a891aca2d9c61', '686fc1006fe1f37183c81fa1', 'd3344ff448a3b06986e31c48'],
  'something-blue': ['84d1c2c910753201be0ab640', '8ac58f79e1d9ce53f05e7e47', '8c8a1d69c064536a428e74d0'],
  'pearl-lace': ['5fc20bf9d97e17e0750363ac', '2ddeff9aba76d4fe0f5dbe47', '57f3c6ec8fa8131988cf9b3e', '7aab41a893983ea84b713d78'],
};
let changed = 0;
for (const file of fs.readdirSync('public/templates/cinematic/expanded').filter(file => file.endsWith('.json'))) {
  const path = `public/templates/cinematic/expanded/${file}`;
  const original = fs.readFileSync(path, 'utf8'), scene = JSON.parse(original);
  if (!scene.variants) continue;
  const family = scene.family, photos = photoSources[family] || [];
  function walk(node) {
    if (typeof node === 'string') return;
    const classes = node.className.split(/\s+/);
    if (classes.some(name => dateClasses.has(name))) { node.binding = 'date'; node.children = ['{{date}}']; }
    if (node.tag === 'img') {
      const index = photos.findIndex(source => node.attrs.src?.includes(source));
      if (index >= 0) { node.photo = family === 'bordeaux-jewel' ? 'couple' : 'gallery'; node.index = index; }
    }
    if (family === 'satin-ribbon' && classes.includes('eg-acts')) {
      node.repeat = 'timeline';
      for (const row of node.children) {
        if (typeof row === 'string' || row.tag !== 'li') continue;
        row.row = 'timeline';
        const bind = child => {
          if (typeof child === 'string') return;
          if (child.tag === 'em') { child.binding = 'row.detail'; child.children = []; }
          if (child.tag === 'b') { child.binding = 'row.time'; child.children = []; }
          if (child.tag === 'i' && !child.children.some(n => typeof n !== 'string')) { child.binding = 'row.title'; child.children = []; }
          child.children.forEach(bind);
        };
        row.children.forEach(bind);
      }
    }
    if (family === 'something-blue' && classes.includes('sb-sec-trad')) {
      node.section = 'traditions';
      const bindIntro = child => { if (typeof child === 'string') return; if (child.binding === 'welcome') { child.binding = 'traditionsIntro'; child.children = []; } child.children.forEach(bindIntro); };
      node.children.forEach(bindIntro);
    }
    if (node.row === 'timeline') {
      const leaves = [];
      const collect = child => { if (typeof child === 'string') return; if (child.children.length && child.children.every(value => typeof value === 'string') && /[a-z0-9]/i.test(child.children.join(''))) leaves.push(child); else child.children.forEach(collect); };
      node.children.forEach(collect);
      let title = leaves.some(child => child.binding === 'row.title');
      for (const child of leaves.filter(child => !child.binding)) { child.binding = title ? 'row.detail' : 'row.title'; child.children = []; title = true; }
    }
    if (family === 'oliveto' && classes.includes('ti-body') && node.children.some(value => typeof value === 'string' && /Greve and Florence/.test(value))) { node.slot = 'stay-list'; node.children = []; }
    node.children.forEach(walk);
  }
  for (const variant of Object.values(scene.variants)) { walk(variant.closed); walk(variant.open); }
  const next = JSON.stringify(scene);
  if (next.trim() !== original.trim()) { fs.writeFileSync(path, next + '\n'); changed++; console.log(`Updated ${file}`); }
}
const path = 'public/templates/canva-pages/disco-floral/layout.json';
const original = fs.readFileSync(path, 'utf8'), scene = JSON.parse(original);
for (const pages of Object.values(scene.variants)) for (const page of pages) for (const region of page.sections) for (const layer of region.layers) {
  if (layer.text && /1:30\s*PM\s*CEREMONY/i.test(layer.text)) { layer.content = { field: 'program.0.inline' }; delete layer.text; }
}
const next = JSON.stringify(scene);
if (next.trim() !== original.trim()) { fs.writeFileSync(path, next + '\n'); changed++; console.log('Updated disco-floral'); }
console.log(`${changed} scene files repaired.`);
