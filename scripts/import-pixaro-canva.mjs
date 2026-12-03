/** Local artwork layers with independent editable text and photo slots. */
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
const audit = JSON.parse(await fs.readFile('docs/pixaro-cinematic-expansion-plan.json', 'utf8'));
const couples = { 'sage-whisper': ['Sophie', 'Mateo'], 'blush-toile': ['Charlotte', 'Oliver'], 'navy-toile': ['Isabella', 'Julian'], 'velvet-bow': ['Clara', 'Elliot'], 'sky-blue': ['Olivia', 'Lucas'], 'rose-and-sage': ['Amelia', 'Matteo'], merlot: ['Amelia', 'Theo'], 'pearl-and-sage': ['Emma', 'Oliver'], 'sage-and-sky': ['Sofia', 'Mateo'], lilac: ['Sofia', 'Mateo'], 'dusty-blue': ['Olivia', 'James'], 'burgundy-envelope': ['Clara', 'Elliot'] };
const colors = { 'sage-whisper': '#75836B', 'blush-toile': '#A57A85', 'navy-toile': '#263A58', 'velvet-bow': '#752637', 'sky-blue': '#6E93AB', 'rose-and-sage': '#AF8290', merlot: '#76283F', 'pearl-and-sage': '#7A8A70', 'sage-and-sky': '#78979A', lilac: '#9582AB', 'dusty-blue': '#728DA7', 'burgundy-envelope': '#6B2936' };
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 24);
const base = '/templates/cinematic/canva-assets';
await fs.mkdir(`public${base}`, { recursive: true });
const pending = new Map(), assets = new Map();
async function asset(source, rawBytes, extension = '.webp') {
  const key = rawBytes ? hash(rawBytes) : source;
  if (pending.has(key)) return pending.get(key);
  const task = (async () => {
    let bytes = rawBytes;
    if (!bytes) {
      let response = await fetch(source, { signal: AbortSignal.timeout(30000) });
      if (!response.ok && source.includes('/opened/_assets/')) response = await fetch(source.replace('/opened/_assets/', '/_assets/'));
      if (!response.ok) throw Error(`${response.status} ${source}`);
      bytes = Buffer.from(await response.arrayBuffer());
    }
    const id = hash(bytes);
    if (extension === '.webp') bytes = await sharp(bytes, { density: 144, limitInputPixels: 150000000 }).resize({ width: 3000, height: 4000, fit: 'inside', withoutEnlargement: true }).webp({ lossless: true }).toBuffer();
    const local = `${base}/${id}${extension}`;
    await fs.writeFile(`public${local}`, bytes);
    assets.set(key, { source: source || 'captured vector artwork', local, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), usageRights: 'Commercial reuse requires independent verification' });
    return local;
  })(); pending.set(key, task); return task;
}
const definitions = [];
for (const design of audit.canvaSaveTheDates) {
  const slug = `${design.id}-save-the-date`, id = `cinematic-${slug}`;
  const scene = { version: 1, id, entry: 'envelope', presentation: 'reference', navigation: true, fonts: '', variants: { desktop: [], mobile: [] } };
  const fontRules = new Set();
  for (const width of [1440, 390]) for (const view of ['envelope', 'invitation']) {
    const raw = JSON.parse(await fs.readFile(`/tmp/qw-pixaro-canva/${design.id}/${view}-${width}.json`, 'utf8'));
    const used = new Set(raw.sections.flatMap(s => s.layers).filter(l => l.font).map(l => l.font.split(',')[0].replace(/["']/g, '').trim()));
    for (const font of raw.fontDefinitions.filter(f => used.has(f.family))) {
      const src = await asset(font.url, null, path.extname(new URL(font.url).pathname));
      fontRules.add(`@font-face{font-family:'QW Pixaro ${font.family}';src:url('${src}');font-style:${font.style.includes('ITALIC') ? 'italic' : 'normal'};font-weight:${font.style.includes('BOLD') ? 700 : 400};font-display:swap}`);
    }
    const sections = [];
    for (const [sectionIndex, section] of raw.sections.entries()) {
      const layers = [], seen = new Set();
      for (const source of section.layers) {
        const signature = JSON.stringify([source.kind, source.text, source.source, source.svg, source.x, source.y, source.w, source.h]);
        if (seen.has(signature)) continue; seen.add(signature);
        const layer = { ...source };
        delete layer.source; delete layer.svg; delete layer.maskSvg; delete layer.posterData; delete layer.naturalWidth; delete layer.naturalHeight; delete layer.paint;
        if (source.kind === 'image') {
          if (/\.jpe?g(?:\?|$)/i.test(source.source || '') && view === 'invitation' && sectionIndex === 0) layer.photo = 0;
          else if (source.svg) layer.src = await asset('', Buffer.from(source.svg));
          else if (source.source?.startsWith('blob:')) { const blob = raw.blobs[source.source]; if (blob) layer.src = await asset('', Buffer.from(blob.data, 'base64')); }
          else if (source.source) layer.src = await asset(source.source);
          if (source.maskSvg) layer.maskSrc = await asset('', Buffer.from(source.maskSvg));
          if (!layer.src && layer.photo === undefined) continue;
        }
        if (source.kind === 'text') {
          const text = (source.text || '').replace(/\s+/g, ' ').trim(), [bride, groom] = couples[design.id];
          const clean = text.toLowerCase();
          if (clean.includes(bride.toLowerCase()) && clean.includes(groom.toLowerCase())) layer.binding = 'names';
          else if (clean.includes(bride.toLowerCase())) layer.binding = 'bride';
          else if (clean.includes(groom.toLowerCase())) layer.binding = 'groom';
          else if (/^[A-Z]$/.test(text)) layer.binding = text === groom[0] ? 'initialTwo' : 'initialOne';
          else if (/\d{4}/.test(text)) layer.binding = /[.]/.test(text) ? 'dateNumeric' : 'date';
          else if (/five.o.clock|evening|afternoon|morning/i.test(text)) layer.binding = 'time';
          else if (/@/.test(text)) layer.content = { field: 'contact' };
          else if (view === 'invitation' && sectionIndex === 0 && !/^save the date$|^&$/i.test(text)) layer.binding = 'destination';
          else if (view === 'invitation' && sectionIndex === 1 && !/formal invitation|meet us|kindly|address|look forward|celebrating|^on |clock|evening/i.test(text)) layer.binding = 'destination';
          if (/open.*invitation/i.test(text) || view === 'envelope' && /^[A-Z]$/.test(text)) layer.href = '#invitation';
          if (/^return$/i.test(text)) layer.href = '#envelope';
          if (/kindly share|address here/i.test(text)) { delete layer.binding; layer.text = /address/i.test(text) ? 'HERE' : 'KINDLY REPLY'; layer.href = '#rsvp'; }
          if (/the bride and groom via email/i.test(text)) layer.text = 'the couple using the details below';
          if (layer.binding || layer.content) { delete layer.text; layer.fit = 'box'; }
          if (layer.font) layer.font = layer.font.replace(/^([^,]+)/, first => `"QW Pixaro ${first.replace(/["']/g, '').trim()}"`);
        }
        layers.push(layer);
      }
      sections.push({ id: `${design.id}-${view}-${sectionIndex}`, width: section.width, height: section.height, background: section.background, kind: 'scene', layers });
    }
    scene.variants[width === 1440 ? 'desktop' : 'mobile'].push({ view, sections });
  }
  scene.fonts = `/templates/canva-pages/${id}/fonts.css`;
  await fs.mkdir(`public/templates/canva-pages/${id}`, { recursive: true });
  await fs.writeFile(`public/templates/canva-pages/${id}/fonts.css`, [...fontRules].join('\n'));
  await fs.writeFile(`public/templates/canva-pages/${id}/layout.json`, JSON.stringify(scene));
  await sharp(`/tmp/qw-pixaro-canva/${design.id}/invitation-390.png`).resize({ width: 600 }).webp({ quality: 85 }).toFile(`public/templates/cinematic/previews/${slug}.webp`);
  definitions.push({ id, slug, family: design.id, name: `${design.name} · Save the Date`, format: 'save-the-date', renderer: 'canva', templateId: 'classic', accent: colors[design.id], paper: '#F8F5EF', fontStyle: 'Calligraphy', titleFontStyle: 'romantic-script', source: design.preview, preview: `/templates/cinematic/previews/${slug}.webp`, description: design.visualChecklist.slice(0, 3).join(', ') + '.' });
  console.log('Imported', slug);
}
await fs.writeFile('src/lib/pixaro-canva-designs.json', JSON.stringify(definitions, null, 2));
for (const asset of assets.values()) if (/\.(webp|png|jpe?g)$/.test(asset.local)) {
  const meta = await sharp(`public${asset.local}`).metadata(); Object.assign(asset, { width: meta.width, height: meta.height, alpha: meta.hasAlpha });
}
await fs.writeFile(`public${base}/assets.json`, JSON.stringify([...assets.values()], null, 2));
