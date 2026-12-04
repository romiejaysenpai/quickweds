/** Import only observed decorative media from a CUA pageAssets bundle inventory.
 * Usage: node scripts/import-cinematic-worlds.mjs /path/to/bundle-index.json
 * No source scripts, reference photographs, guest data or remote requests are imported.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss from 'postcss';

const index = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const destination = 'public/templates/cinematic/worlds';
fs.mkdirSync(`${destination}/assets`, { recursive: true });
const records = [], scenes = {};
const themeNames = ['golge-kutusu', 'ilk-gosterim', 'dostluk-sofrasi', 'kir-cicegi-hasadi', 'kis-masali'];
const seen = new Set();
for (const [slug, manifests] of Object.entries(index)) {
  const assets = new Map(manifests.flatMap(file => JSON.parse(fs.readFileSync(file, 'utf8')).assets).map(asset => [asset.url, asset]));
  const local = new Map(), media = {};
  for (const asset of assets.values()) {
    if (!['image', 'video', 'font'].includes(asset.kind)) continue;
    if (slug === 'vineyard' && asset.url.startsWith('inline-svg:')) {
      const original = fs.readFileSync(asset.path, 'utf8');
      const name = original.includes('pdg-hero-corner-tl') ? 'corner' : original.includes('M277.28 18.094') ? 'grapes' : null;
      if (!name || /<(?:script|foreignObject)|\bon\w+=|(?:href|src)=/i.test(original)) continue;
      const clean = original.replace(/\s(?:class|style|data-[\w-]+)="[^"]*"/g, '').replaceAll('currentColor', '#b7802f').replace(/width="1em"/, 'width="256"').replace(/height="1em"/, 'height="256"').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      const hash = crypto.createHash('sha256').update(clean).digest('hex').slice(0, 20), href = `/templates/cinematic/worlds/assets/${hash}.svg`;
      fs.writeFileSync(`public${href}`, clean); media[`/reference-vectors/vineyard/${name}.svg`] = href;
      if (!seen.has(asset.url)) records.push({ source: asset.url, local: href, kind: 'image', sha256: crypto.createHash('sha256').update(clean).digest('hex'), bytes: Buffer.byteLength(clean) });
      seen.add(asset.url); continue;
    }
    const decorative = asset.kind === 'font' || asset.url.startsWith('https://theenvite.com/media/') || asset.url.startsWith('https://onlivita.com/art/');
    if (!decorative || !fs.existsSync(asset.path)) continue;
    const bytes = fs.readFileSync(asset.path);
    const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 20);
    const ext = path.extname(new URL(asset.url).pathname).toLowerCase();
    if (!['.webp', '.png', '.jpg', '.jpeg', '.mp4', '.woff', '.woff2'].includes(ext)) continue;
    const href = `/templates/cinematic/worlds/assets/${hash}${ext}`;
    fs.writeFileSync(`public${href}`, bytes);
    local.set(asset.url, href);
    media[new URL(asset.url).pathname] = href;
    if (!seen.has(asset.url)) records.push({ source: asset.url, local: href, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), kind: asset.kind, bytes: bytes.length });
    seen.add(asset.url);
  }
  const css = postcss.root(), fontFaces = new Set();
  for (const asset of assets.values()) {
    if (asset.kind !== 'stylesheet') continue;
    const original = fs.readFileSync(asset.path, 'utf8');
    const tree = postcss.parse(original);
    const fontOnly = !asset.url.includes('/media/') && !original.startsWith('.ivt');
    tree.walkAtRules('font-face', rule => {
      const src = rule.nodes.find(node => node.prop === 'src')?.value || '';
      const match = src.match(/url\(["']?([^)'"\s]+)/);
      const href = match && local.get(new URL(match[1], asset.url).href);
      if (href && !fontFaces.has(href)) { const copy = rule.clone(); copy.walkDecls('src', declaration => { declaration.value = `url("${href}")`; }); css.append(copy); fontFaces.add(href); }
      rule.remove();
    });
    if (fontOnly) {
      // Sketchbook's section styles live in the shared stationery sheet.
      if (slug !== 'enchanted-sketchbook') continue;
      tree.walkRules(rule => { if (!rule.selector.includes('sketchbook')) rule.remove(); });
    }
    tree.walkRules(rule => {
      if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      const selectors = rule.selectors.filter(selector => {
        if (/\b(html|body)\b|demo-|guest-preview-credit/.test(selector)) return false;
        if (selector.includes('.theme-') && !themeNames.some(name => selector.includes(`.theme-${name}`))) return false;
        return true;
      });
      if (!selectors.length) return rule.remove();
      rule.selectors = selectors.map(selector => `.qw-world ${selector}`);
    });
    tree.walkDecls(declaration => {
      if (!declaration.value.includes('url(')) return;
      let unavailable = false;
      declaration.value = declaration.value.replace(/url\(["']?([^)'"\s]+)["']?\)/g, (all, url) => {
        if (url.startsWith('data:')) return all;
        const replacement = local.get(new URL(url, asset.url).href);
        if (!replacement) { unavailable = true; return 'none'; }
        return `url("${replacement}")`;
      });
      if (unavailable) declaration.remove();
    });
    tree.walkAtRules('import', rule => rule.remove());
    // Isolate animation names from existing templates.
    const keyframes = new Map();
    tree.walkAtRules(/keyframes$/, rule => { const name = rule.params; keyframes.set(name, `world-${slug}-${name}`); rule.params = keyframes.get(name); });
    tree.walkDecls(/animation/, declaration => { for (const [name, replacement] of keyframes) declaration.value = declaration.value.replace(new RegExp(`(?<![\\w-])${name}(?![\\w-])`, 'g'), replacement); });
    css.append(...tree.nodes);
  }
  fs.writeFileSync(`${destination}/${slug}.css`, css.toString());
  scenes[slug] = media;
}
fs.writeFileSync('src/lib/cinematic-world-media.json', JSON.stringify(scenes, null, 2) + '\n');
fs.writeFileSync(`${destination}/asset-manifest.json`, JSON.stringify({ usageRights: 'Commercial reuse requires independent verification.', assets: records }, null, 2) + '\n');
console.log(`Imported ${records.length} decorative assets for ${Object.keys(scenes).length} references.`);
