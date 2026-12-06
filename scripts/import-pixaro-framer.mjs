/** Converts reference presentation into inert, locally hosted data. No source event handlers or scripts are retained. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss from 'postcss';
import { bindPixaroFields } from './lib/bind-pixaro-fields.mjs';
import sharp from 'sharp';
import { chromium } from 'playwright';
const audit = JSON.parse(await fs.readFile('docs/pixaro-cinematic-expansion-plan.json', 'utf8'));
const out = 'public/templates/cinematic/expanded';
await fs.mkdir(`${out}/assets`, { recursive: true });
const couples = { 'bordeaux-jewel': ['Isabella', 'Alexander'], 'secret-garden': ['Clara', 'Nour'], velvet: ['Olivia', 'James'], 'midnight-seal': ['Élise', 'Julien'], 'ivory-chateau': ['Charlotte', 'Henry'], oliveto: ['Olivia', 'James'], rosette: ['Olivia', 'James'], 'satin-ribbon': ['Camille', 'Mateo'], 'something-blue': ['Charlotte', 'Henry'], 'pearl-lace': ['Isabella', 'Matteo'], 'painted-sky': ['Charlotte', 'Henry'], 'rose-gate': ['Charlotte', 'William'], 'embroidered-garden': ['Élise', 'Julien'], 'navy-velvet': ['Olivia', 'James'], 'ivory-seal': ['Sofia', 'Daniel'], wisteria: ['Olivia', 'James'], amalfi: ['Sofia', 'Marco'], 'emerald-lace': ['Valeria', 'Alexander'] };
const colors = { 'bordeaux-jewel': '#5B1424', 'secret-garden': '#9B8849', velvet: '#681B26', 'midnight-seal': '#1E2D49', 'ivory-chateau': '#8D7957', oliveto: '#59633A', rosette: '#915A42', 'satin-ribbon': '#594034', 'something-blue': '#233D60', 'pearl-lace': '#A07874', 'painted-sky': '#6F91AF', 'rose-gate': '#797B57', 'embroidered-garden': '#78836A', 'navy-velvet': '#233B59', 'ivory-seal': '#6E665B', wisteria: '#7A6898', amalfi: '#5A6234', 'emerald-lace': '#2F3D2C' };
const selectors = { 'bordeaux-jewel': '.bjw', 'secret-garden': '.sg-root', velvet: '.ti-root', 'midnight-seal': '.mn-root', 'ivory-chateau': '.ic-root', oliveto: '.ti-root', rosette: '.ti-root', 'satin-ribbon': '.eg-root', 'something-blue': '.sb-root', 'pearl-lace': '.pl-root', 'painted-sky': '.psw', 'rose-gate': '.rg', 'embroidered-garden': '.eg-root', 'navy-velvet': '.ti-root', 'ivory-seal': '.isw', wisteria: '.ti-root', amalfi: '.am-root', 'emerald-lace': '.elw' };
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
const manifest = new Map();
const pending = new Map();
const hash = value => crypto.createHash('sha256').update(value).digest('hex').slice(0, 24);
async function localAsset(raw) {
  if (!/^https:\/\/(framerusercontent\.com|fonts\.gstatic\.com)\//.test(raw)) return raw;
  const url = new URL(raw), source = url.origin + url.pathname;
  if (pending.has(source)) return pending.get(source);
  const promise = (async () => {
    const ext = path.extname(url.pathname), image = /\.(png|jpe?g|webp)$/i.test(ext);
    const name = hash(source) + (image ? '.webp' : ext || '.bin');
    const local = `/templates/cinematic/expanded/assets/${name}`;
    let bytes;
    try { bytes = await fs.readFile(`public${local}`); }
    catch {
      const response = await fetch(source, { signal: AbortSignal.timeout(45000) });
      if (!response.ok) throw Error(`${response.status} ${source}`);
      bytes = Buffer.from(await response.arrayBuffer());
      if (image) bytes = await sharp(bytes).rotate().resize({ width: 3200, height: 4000, fit: 'inside', withoutEnlargement: true }).webp({ quality: 94 }).toBuffer();
      await fs.writeFile(`public${local}`, bytes);
    }
    manifest.set(source, { source, local, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), usageRights: 'Commercial reuse requires independent verification' });
    return local;
  })();
  pending.set(source, promise); return promise;
}
async function localize(value) {
  const urls = [...new Set(value.match(/https:\/\/(?:framerusercontent\.com|fonts\.gstatic\.com)\/[^\s"'<>);\\]+/g) || [])];
  for (let i = 0; i < urls.length; i += 5) await Promise.all(urls.slice(i, i + 5).map(async url => { const local = await localAsset(url); value = value.split(url).join(local); }));
  return value;
}
const registry = [];
try {
  for (const family of audit.framerFamilies) for (const format of ['invitation', 'save-the-date']) {
    if (format === 'invitation' && family.existingFullInvitation) continue;
    const slug = family.id + (format === 'save-the-date' ? '-save-the-date' : '');
    const source = format === 'invitation' ? family.preview : family.saveTheDatePreview || `https://${family.id}-save-the-date.framer.website/`;
    const definition = { id: `cinematic-${slug}`, slug, family: family.id, format, name: family.name + (format === 'save-the-date' ? ' · Save the Date' : ''), templateId: ['bordeaux-jewel', 'velvet', 'navy-velvet', 'midnight-seal', 'emerald-lace'].includes(family.id) ? 'royal' : ['amalfi', 'oliveto'].includes(family.id) ? 'riviera' : 'classic', accent: colors[family.id], paper: '#F7F3E9', fontStyle: 'Traditional', titleFontStyle: 'romantic-script', source, renderer: 'expanded', description: family.assetsAndFrames.slice(0, 3).join(', ') + '.', preview: `/templates/cinematic/previews/${slug}.webp`, demoNames: couples[family.id] };
    const prefix = `px-${slug}--`;
    const scene = { version: 1, slug, family: family.id, format, css: `/templates/cinematic/expanded/${slug}.css`, variants: {} };
    let css = '', fontUrls = [];
    for (const width of [1440, 390]) {
      const variant = {};
      for (const state of ['closed', 'open']) {
        const html = await fs.readFile(`/tmp/qw-pixaro-framer/${slug}/${state}-${width}.html`, 'utf8');
        const result = await page.evaluate(({ html, selector, couple }) => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const root = doc.querySelector(selector);
          if (!root) throw Error(`Missing ${selector}`);
          const decode = text => { const el = doc.createElement('textarea'); el.innerHTML = text; return el.value; };
          const css = [...doc.querySelectorAll('style')].map(e => decode(e.textContent)).filter(s => s.includes(`${selector}{`) || s.includes(`${selector} `)).at(-1) || '';
          const fontUrls = [...doc.querySelectorAll('link[href]')].map(e => e.getAttribute('href')).filter(h => h?.startsWith('https://fonts.googleapis.com/'));
          let uid = 0, gallery = 0;
          const normalize = text => text.replace(/\s+/g, ' ').trim();
          const sectionRole = element => {
            const cls = element.className || '', headings = normalize([...element.querySelectorAll('h2,h3')].map(e => e.textContent).join(' '));
            if (/closing|close\b/.test(cls)) return 'closing';
            if (/contacts/.test(cls)) return 'contact';
            if (/wishes|wish/.test(cls + headings)) return 'wishes';
            if (/rsvp|reply/.test(cls) || /will you join|celebrate with us|plant your rose/i.test(headings)) return 'rsvp';
            if (/dress|attire/.test(cls) || /dress code|formal attire|black tie|garden formal|garden elegance/i.test(headings)) return 'attire';
            if (/gifts/.test(cls) || /gifts|gratitude|presence is our gift/i.test(headings) || /is-details/.test(cls)) return 'gift';
            if (/faq/.test(cls) || /questions.*answers|good to know/i.test(headings)) return 'faq';
            if (/recovery|welcome-event/.test(cls) || /recovery day/i.test(headings)) return 'welcome-event';
            if (/transport/.test(cls + headings)) return 'travel';
            if (/stay/.test(cls) || /accommodation/i.test(headings)) return 'stay';
            if (/menu/.test(cls) || /menu|feast/i.test(headings)) return 'menu';
            if (/timeline|programme|timing|schedule|sec-prog/.test(cls) || /order of the day|our day|our evening|programme|timing|hour by hour/i.test(headings)) return 'timeline';
            if (/venue|sec-loc/.test(cls) || /celebration|location|where we|villa|château/i.test(headings)) return 'venue';
            if (/story|moments|gal\b/.test(cls) || /story|little moments|sewn together/i.test(headings)) return 'story';
            if (/countdown|counting the days|until we/i.test(cls + headings)) return 'countdown';
            if (/calendar|sec-cal|hoop|reveal|gate\b|rg-save|is-cal/.test(cls) || /^Date$|a little secret|stitched in time/i.test(headings)) return 'calendar';
            if (/photo/.test(cls)) return 'photo';
            if (/welcome|letter|sec-invite|sec-trad/.test(cls) || /with all our love|dear guests|dear family|Welcome to our wedding/i.test(headings)) return 'welcome';
            return '';
          };
          const names = text => {
            for (const [i, name] of couple.entries()) text = text.replace(new RegExp(name, 'gi'), `{{${i ? 'groom' : 'bride'}}}`);
            return text;
          };
          function walk(element, context = {}) {
            if (element.nodeType === 3) return names(element.textContent);
            if (element.nodeType !== 1 || ['SCRIPT', 'STYLE', 'LINK', 'AUDIO', 'IFRAME', 'NOSCRIPT'].includes(element.tagName)) return null;
            const node = { tag: element.tagName.toLowerCase(), uid: uid++, className: element.getAttribute('class') || '', attrs: {}, style: {}, children: [] };
            const ownSection = element.tagName === 'SECTION' ? sectionRole(element) : '';
            const section = ownSection || context.section || '';
            const cls = node.className, ancestry = `${context.ancestry || ''} ${cls}`;
            if (ownSection) node.section = ownSection;
            for (const { name, value } of element.attributes) {
              if (/^on|^data-framer|^data-border/.test(name) || ['class', 'style', 'srcset', 'sizes', 'autoplay'].includes(name)) continue;
              if (['src', 'href', 'poster'].includes(name) && /^javascript:|^data:text\/html/i.test(value)) continue;
              node.attrs[name] = value;
            }
            node.style = Object.fromEntries([...element.style].map(key => [key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^webkit/, 'Webkit'), element.style.getPropertyValue(key)]));
            const text = normalize(element.textContent), leaf = !element.children.length;
            let repeatedClass = '';
            const repeatKind = ['timeline', 'menu', 'story', 'stay'].includes(section) ? section : '';
            if (repeatKind) {
              const counts = new Map();
              for (const child of element.children) { const token = child.getAttribute('class')?.split(/\s+/).find(c => /step|tl-item|course|moment|story-card|hotel|prog-row/.test(c)); if (token) counts.set(token, (counts.get(token) || 0) + 1); }
              repeatedClass = [...counts].find(([, count]) => count >= 2)?.[0] || '';
              if (repeatedClass) node.repeat = repeatKind;
            }
            if (context.rowClass && element.classList.contains(context.rowClass)) node.row = context.rowKind;
            if (/lang\b/.test(cls)) node.slot = 'language';
            if (/music\b/.test(cls)) node.slot = 'music';
            if (node.tag === 'form') node.slot = section === 'wishes' ? 'wishes' : 'rsvp';
            if (node.tag === 'canvas') node.slot = /butter|petal|stars/.test(cls) ? 'decoration' : 'scratch';
            if ((node.tag === 'button' || element.getAttribute('role') === 'button') && !section && /tap.*open|pull.*cord|swipe.*cloud/i.test(text || element.getAttribute('aria-label') || '')) node.action = 'open';
            if (/palette|chips|swatches/.test(cls) || /\b(?:ti|am|sg)-colors\b/.test(cls)) node.slot = 'palette';
            if (node.tag === 'img') {
              if (section === 'closing' && /\b(?:is-close-img|rg-close-img)\b/.test(cls)) node.photo = 'couple';
              else if (section === 'attire' && !/\bfr\b|frame|lace|ribbon|corner|orn|shade|sprig/.test(cls) && /look|outfit|guests|dress-illus|dress-art|looks|ph\b|(?:mn|ic)-ill\b|ti-art|dress-pair|dr-gown|dr-suit/.test(ancestry)) { node.slot = /(?:look|figure|dress-pair|dr-gown|dr-suit)/.test(ancestry) ? 'attire-portrait' : 'attire-lineup'; }
              else if (/photo|portrait|shot|pol\b|moments|gal\b/.test(ancestry) && !/floral|frame|lace|ribbon|corner|orn/.test(cls)) { node.photo = section === 'venue' ? 'venue' : section === 'story' ? 'gallery' : 'couple'; node.index = gallery++; }
            }
            if (/\b(?:bs|ps|is|rg)-look-ph\b/.test(cls)) node.portraitFrame = true;
            if (/chipname|colorname|colname/.test(cls)) node.binding = 'chosenColor';
            const previous = normalize(element.previousElementSibling?.textContent || '').toLowerCase();
            if (leaf && text) {
              if (context.rowKind) {
                const kind = context.rowKind;
                if (/^\d{1,2}:\d{2}(?:\s*[ap]m)?$/i.test(text)) node.binding = 'row.time';
                else if (/^\d{4}$/.test(text) && kind === 'story') node.binding = 'row.year';
                else if (/h[3-6]|strong/.test(node.tag) || /title|name|course-name/.test(cls)) node.binding = 'row.title';
                else if (/dish/.test(cls)) node.binding = 'row.title';
                else if (node.tag === 'p' || node.tag === 'span') node.binding = 'row.detail';
              }
              if (node.binding) { /* A repeated card owns its editable values. */ }
              else if (/account holder|beneficiary/.test(previous)) node.binding = 'accountName';
              else if (/^bank$/.test(previous)) node.binding = 'bank';
              else if (/iban|account number/.test(previous) || /^[A-Z]{2}\d{2}[\d A-Z]{10,}$/.test(text)) node.binding = 'account';
              else if (/bic|swift/.test(previous)) node.binding = 'bankCode';
              else if (/reference/.test(previous) && section === 'gift') node.binding = 'names';
              else if (/\bmono\b|monogram|seal-txt|seal-letter|initial/.test(ancestry) && /^[A-ZÉ](?:\s*[&/]\s*[A-ZÉ])?$/.test(text)) node.binding = text.includes('&') || text.includes('/') ? 'monogram' : text === couple[1][0] ? 'groomInitial' : 'brideInitial';
              else if (/reply by|respond by|before \d|rsvp by/i.test(text)) node.binding = 'deadline';
              else if (section === 'contact' && !/h[1-6]/.test(node.tag) && text.length > 5) node.binding = 'contact';
              else if (/coin-value/.test(cls)) node.binding = /^\d{4}$/.test(text) ? 'year' : /^\d+$/.test(text) ? 'day' : 'month';
              else if (/^[+\d][\d\s()\-]{7,}$/.test(text) && section === 'contact' || /@/.test(text)) node.binding = 'contact';
              else if (/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/.test(text) && /202[5-9]|203\d/.test(text) && section !== 'story') node.binding = 'date';
              else if (/^\d{1,2}[.· /-]\d{1,2}[.· /-]\d{4}$/.test(text)) node.binding = 'dateNumeric';
              else if (/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/i.test(text)) node.binding = 'weekday';
              else if (/^(?:January|February|March|April|May|June|July|August|September|October|November|December)$/i.test(text)) node.binding = 'month';
              else if (/^202[5-9]$|^203\d$/.test(text) && section !== 'story') node.binding = 'year';
              else if (/hplace|hero-place|hero-loc|h-place|destination/.test(cls)) node.binding = 'destination';
              else if (/hdate|hero-date|h-date/.test(cls)) node.binding = 'date';
              else if (/\b(?:bs|es|ps|is|rg)-kicker\b|label|eyebrow/.test(cls)) { /* Keep generic stationery labels. */ }
              else if (section === 'attire' && /body|text|note|sub/.test(cls) && node.tag !== 'h2') node.binding = 'attireNotes';
              else if (section === 'gift' && /body|text|intro/.test(cls)) node.binding = 'giftNote';
              else if (section === 'welcome' && /body|text|copy/.test(cls)) node.binding = 'welcome';
              else if (section === 'travel' && node.tag === 'p' && text.length > 35) node.binding = 'transport';
              else if (section === 'venue' && /address|addr/.test(cls)) node.binding = 'address';
              else if (section === 'venue' && (node.tag === 'h3' || /vname|venue-name|place-name/.test(cls))) node.binding = /reception/i.test(ancestry) ? 'receptionVenue' : 'venue';
              else if (section === 'venue' && /^\d{1,2}:\d{2}(?:\s*[AP]M)?$/.test(text)) node.binding = 'time';
              else if (section === 'story' && node.tag === 'p' && text.length > 50) node.binding = 'story';
              else if (/quote/.test(cls)) node.binding = 'quote';
            }
            if (element.children.length >= 28 && [...element.children].filter(e => /^\d{1,2}$/.test(normalize(e.textContent))).length >= 25) node.slot = 'calendar';
            node.children = [...element.childNodes].map(child => walk(child, { section, ancestry, rowKind: repeatedClass ? repeatKind : context.rowKind, rowClass: repeatedClass || context.rowClass })).filter(child => child !== null);
            return node;
          }
          const tree = walk(root);
          function counters(node, section = '') {
            if (typeof node === 'string') return;
            section = node.section || section;
            if (node.section === 'countdown' || /(?:^|-)count$|countdown-grid|cd-grid/.test(node.className)) {
              const digits = []; const collect = n => { if (typeof n === 'string') return; if (!n.children.some(c => typeof c !== 'string') && /^\d+$/.test(n.children.join('').trim())) digits.push(n); n.children.forEach(collect); }; collect(node);
              if (digits.length === 4) digits.forEach((n, i) => { n.binding = `count.${['days', 'hours', 'minutes', 'seconds'][i]}`; });
            }
            node.children.forEach(child => counters(child, section));
          }
          counters(tree);
          return { tree, css, fontUrls };
        }, { html, selector: selectors[family.id], couple: couples[family.id] });
        variant[state] = bindPixaroFields(JSON.parse(await localize(JSON.stringify(result.tree))));
        if (!css) css = result.css;
        fontUrls.push(...result.fontUrls);
      }
      scene.variants[width === 1440 ? 'desktop' : 'mobile'] = variant;
    }
    for (const url of new Set(fontUrls)) {
      const response = await fetch(url);
      if (!response.ok) throw Error(`Font CSS failed ${response.status}`);
      css += '\n' + await response.text();
    }
    css = await localize(css);
    const fontNames = [...new Set([...css.matchAll(/font-family:\s*["']([^"']+)["']/g)].map(m => m[1]))];
    const namespaceFonts = value => {
      const sorted = [...fontNames].sort((a, b) => b.length - a.length);
      sorted.forEach((name, index) => { value = value.replaceAll(name, `__QW_FONT_${index}__`); });
      sorted.forEach((name, index) => { value = value.replaceAll(`__QW_FONT_${index}__`, `QW Pixaro ${name}`); });
      return value;
    };
    css = namespaceFonts(css);
    // Let the browser recover invalid source CSS exactly as the reference does.
    css = await page.evaluate(value => { const sheet = new CSSStyleSheet(); sheet.replaceSync(value); return [...sheet.cssRules].map(rule => rule.cssText).join('\n'); }, css);
    const ast = postcss.parse(css), keyframes = new Map();
    ast.walkAtRules(rule => { if (/keyframes$/.test(rule.name)) { keyframes.set(rule.params, prefix + rule.params); rule.params = prefix + rule.params; } });
    ast.walkRules(rule => { if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return; rule.selector = rule.selector.replace(/\.([A-Za-z_][\w-]*)/g, (_, name) => `.${prefix}${name}`).replace(/:root\b/g, `[data-pixaro-scene="${slug}"]`).replace(/(^|[,\s>+~])(?:html|body)(?=[:.\s#\[>+~,]|$)/g, (_, separator) => `${separator}[data-pixaro-scene="${slug}"]`); });
    ast.walkDecls(decl => { if (/^animation/.test(decl.prop)) for (const [from, to] of keyframes) decl.value = decl.value.replace(new RegExp(`\\b${from}\\b`, 'g'), to); });
    // Inline source variables refer to the same namespaced fonts.
    const capabilities = new Set();
    const palette = [];
    const collect = (node, section = '') => {
      if (typeof node === 'string') return;
      if (node.section) capabilities.add(node.section); section = node.section || section;
      if (section === 'attire' && !/bead-x/.test(node.className)) {
        const value = node.style['--c'] || node.style.backgroundColor || node.style.background;
        const rgb = value?.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
        const color = rgb ? '#' + rgb.slice(1).map(v => Number(v).toString(16).padStart(2, '0')).join('') : /^#[0-9a-f]{6}$/i.test(value || '') ? value : null;
        if (color && !palette.includes(color)) palette.push(color);
      }
      node.children.forEach(child => collect(child, section));
    };
    collect(scene.variants.mobile.open); definition.capabilities = [...capabilities];
    if (palette.length) definition.demoPalette = palette.slice(0, 7);
    const serialized = namespaceFonts(JSON.stringify(scene));
    await fs.writeFile(`${out}/${slug}.json`, serialized);
    await fs.writeFile(`${out}/${slug}.css`, ast.toString());
    await fs.mkdir('public/templates/cinematic/previews', { recursive: true });
    await sharp(`/tmp/qw-pixaro-framer/${slug}/preview-390.png`).resize({ width: 600 }).webp({ quality: 85 }).toFile(`public/templates/cinematic/previews/${slug}.webp`);
    registry.push(definition);
    await fs.writeFile('src/lib/pixaro-framer-designs.json', JSON.stringify(registry, null, 2));
    console.log('Imported', slug);
  }
  await fs.writeFile('src/lib/pixaro-framer-designs.json', JSON.stringify(registry, null, 2));
  for (const asset of manifest.values()) if (/\.(webp|png|jpe?g)$/.test(asset.local)) {
    const meta = await sharp(`public${asset.local}`).metadata(); Object.assign(asset, { width: meta.width, height: meta.height, alpha: meta.hasAlpha });
  }
  await fs.writeFile(`${out}/assets.json`, JSON.stringify([...manifest.values()], null, 2));
} finally { await browser.close(); }
