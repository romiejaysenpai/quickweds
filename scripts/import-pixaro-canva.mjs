/** Local artwork layers with independent editable text and photo slots. */
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Canva emits an invisible effect pass before the actual glyph fill. Keep one
// canonical layer in its original stacking position, preferring the visible fill.
export function deduplicateCanvaLayers(sources) {
  const layers = [], indexes = new Map();
  const visible = layer => layer.color !== 'transparent'
    && !/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/i.test(layer.color || '')
    && (layer.opacity ?? 1) > 0;
  for (const source of sources) {
    const signature = JSON.stringify(source.kind === 'text'
      ? [source.kind, source.text, source.x, source.y, source.w, source.h, source.rotate, source.flipY, source.font, source.fontSize, source.lineHeight, source.weight, source.fontStyle, source.align, source.letterSpacing, source.textTransform]
      : [source.kind, source.text, source.source, source.svg, source.x, source.y, source.w, source.h]);
    const index = indexes.get(signature);
    if (index === undefined) { indexes.set(signature, layers.length); layers.push(source); }
    else if (source.kind === 'text' && !visible(layers[index]) && visible(source)) layers[index] = source;
  }
  return layers;
}

export function canvaTextContent(text, [bride, groom], { view, sectionIndex, initialIndex = 0 }) {
  const clean = text.toLowerCase();
  // Contact addresses can contain both sample names; classify them before names.
  if (/@/.test(text)) return { content: { field: 'contact' } };
  if (text === `${bride[0]}${groom[0]}`.toUpperCase()) return { binding: 'initials' };
  if (clean.includes(bride.toLowerCase()) && clean.includes(groom.toLowerCase())) return { binding: 'names' };
  if (clean.includes(bride.toLowerCase())) return { binding: 'bride' };
  if (clean.includes(groom.toLowerCase())) return { binding: 'groom' };
  // The source initials can differ from the names in the sample invitation.
  if (/^[A-Z]$/.test(text)) return { binding: initialIndex % 2 ? 'initialTwo' : 'initialOne' };
  if (/\d{4}/.test(text)) return { binding: /[.]/.test(text) ? 'dateNumeric' : 'date' };
  if (/five.o.clock|evening|afternoon|morning/i.test(text)) return { binding: 'time' };
  if (view === 'invitation' && sectionIndex === 0 && !/^save the date$|^&$/i.test(text)) return { binding: 'destination' };
  if (view === 'invitation' && sectionIndex === 1 && !/formal invitation|meet us|kindly|address|look forward|celebrating|^on |clock|evening/i.test(text)) return { binding: 'destination' };
  return {};
}

// These captured closing images are wedding portraits, including PNG photos;
// decorative PNG artwork must stay untouched.
const closingWeddingPhotos = new Set([
  '26ab781c488c19fa9ec85a20500efaea', '73473fbf95e3d6941536cc92901d7cba',
  '50e2888062c011e466031cf4f197b026', '379a38ad22c84c61702d990ba31476ad',
  'dfa72a1a53f9532bbbb739df307f2301', '6907bca9b9d36dd8918abe35580d0acd',
  'bc15da18d0895e300332e2331a844e53', '990dac34c227334a644ce0124631a60b',
  '8ea647759cd3269af2d54e3a7e5d4e05',
]);
export function isCanvaWeddingPhoto(source, { view, sectionIndex }) {
  if (view !== 'invitation') return false;
  return sectionIndex === 0 && /\.jpe?g(?:\?|$)/i.test(source || '')
    || closingWeddingPhotos.has((source || '').match(/\/([a-f0-9]{32})\.(?:png|jpe?g)(?:\?|$)/i)?.[1]);
}

// Closing photographs are interchangeable backgrounds. Source-image crop and
// orientation corrections must not rotate or displace an uploaded wedding photo.
export function canvaWeddingPhotoGeometry(source, context) {
  if (context.sectionIndex !== 2 || !isCanvaWeddingPhoto(source.source, context) || !source.clip) return {};
  const { x, y, w, h } = source.clip;
  return { x, y, w, h, rotate: 0, flipY: false };
}

export async function importPixaroCanva() {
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
        const layers = [];
        let initialIndex = 0;
        for (const source of deduplicateCanvaLayers(section.layers)) {
          // Rose and Sage's authored AM monogram covers obsolete O/J source passes.
          if (design.id === 'rose-and-sage' && view === 'envelope' && source.kind === 'text' && /^[A-Z]$/.test(source.text || '')) continue;
          const layer = { ...source };
          delete layer.source; delete layer.svg; delete layer.maskSvg; delete layer.posterData; delete layer.naturalWidth; delete layer.naturalHeight; delete layer.paint;
          if (source.kind === 'image') {
            if (isCanvaWeddingPhoto(source.source, { view, sectionIndex })) {
              layer.photo = 0;
              Object.assign(layer, canvaWeddingPhotoGeometry(source, { view, sectionIndex }));
            }
            else if (source.svg) layer.src = await asset('', Buffer.from(source.svg));
            else if (source.source?.startsWith('blob:')) { const blob = raw.blobs[source.source]; if (blob) layer.src = await asset('', Buffer.from(blob.data, 'base64')); }
            else if (source.source) layer.src = await asset(source.source);
            if (source.maskSvg) layer.maskSrc = await asset('', Buffer.from(source.maskSvg));
            if (!layer.src && layer.photo === undefined) continue;
          }
          if (source.kind === 'text') {
            const text = (source.text || '').replace(/\s+/g, ' ').trim();
            Object.assign(layer, canvaTextContent(text, couples[design.id], { view, sectionIndex, initialIndex }));
            if (/^[A-Z]$/.test(text)) initialIndex += 1;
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
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await importPixaroCanva();
