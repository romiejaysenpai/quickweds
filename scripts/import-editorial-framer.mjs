/**
 * Build-time Playwright capture & localizer for QuickWeds Editorial Cinematic templates.
 * Captures exact Framer DOM, external #svg-templates sprites, scoped CSS, @font-face fonts,
 * and strictly whitelisted non-couple decorative ornaments into locally hosted, inert JSON + CSS
 * with 100% dynamic QuickWeds wedding bindings.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss from 'postcss';
import sharp from 'sharp';
import { chromium } from 'playwright';

const OUT_DIR = 'public/templates/cinematic/editorial';
const ASSETS_DIR = `${OUT_DIR}/assets`;
const ORNAMENTS_DIR = `${OUT_DIR}/ornaments`;
const PREVIEWS_DIR = 'public/templates/cinematic/previews';

const SITES = [
  {
    slug: 'como-noir',
    source: 'https://xn--vowcin-gva.framer.website/',
    couple: ['Clara', 'Matteo'],
    envelope: false,
    interactiveDeck: false,
    ornamentNames: [],
  },
  {
    slug: 'siena-script',
    source: 'https://promessa.framer.website/',
    couple: ['Elena', 'Julian'],
    envelope: false,
    interactiveDeck: false,
    // 3D chrome wedding rings centerpiece sculpture (desktop: "Chrome Rings", mobile: "Rings Image")
    ornamentNames: ['Chrome Rings', 'Rings Image'],
  },
  {
    slug: 'cedar-verse',
    source: 'https://wildwoodwedding.framer.website/',
    couple: ['Emily', 'James'],
    envelope: false,
    interactiveDeck: false,
    ornamentNames: [],
  },
  {
    slug: 'crimson-seal',
    source: 'https://bordeaux.framer.website/',
    couple: ['Victoria', 'Robert'],
    envelope: true,
    interactiveDeck: true,
    openSelector: '[data-framer-name="Envelope"], [data-framer-name="Seal Anchor"]',
    ornamentNames: [],
  },
  {
    slug: 'sorrento-sun',
    source: 'https://clara-theo.framer.website/',
    couple: ['Clara', 'Theo'],
    envelope: false,
    interactiveDeck: false,
    ornamentNames: [],
  },
  {
    slug: 'cotswold-manor',
    source: 'https://sanctun.framer.website/',
    couple: ['Emma', 'James'],
    envelope: false,
    interactiveDeck: false,
    // Abstract violet-silk backdrop texture behind overlapping portraits (not couple photography)
    ornamentNames: ['Background'],
  },
  {
    slug: 'travertine',
    source: 'https://amorette.framer.website/',
    couple: ['Charlotte', 'Oliver'],
    envelope: false,
    interactiveDeck: false,
    // Botanical corner filigree frames, drifting petals, paper grain texture, date brackets & filigree dividers
    ornamentNames: ['Tr', 'Tl', 'Br', 'Bl', 'Frame', 'paper bg', 'l', 'Image'],
  },
  {
    slug: 'garnet-suite',
    source: 'https://velvet-vow.framer.website/',
    couple: ['Mariam', 'Rayan'],
    envelope: true,
    interactiveDeck: true,
    hasCurtainMenu: true,
    openSelector: '[data-framer-name*="Envelope"], [data-framer-name*="Seal"]',
    ornamentNames: [],
  },
  {
    slug: 'noir-edition',
    source: 'https://champagne.framer.website/',
    couple: ['Jamie', 'Veronica'],
    envelope: false,
    interactiveDeck: true,
    ornamentNames: [],
  },
];

const filter = process.env.EDITORIAL_SLUG;
const targets = filter ? SITES.filter(s => s.slug === filter) : SITES;

await fs.mkdir(ASSETS_DIR, { recursive: true });
await fs.mkdir(ORNAMENTS_DIR, { recursive: true });
await fs.mkdir(PREVIEWS_DIR, { recursive: true });

const pending = new Map();
const hash = v => crypto.createHash('sha256').update(v).digest('hex').slice(0, 24);

async function localAsset(raw, targetDir = ASSETS_DIR, publicPrefix = '/templates/cinematic/editorial/assets') {
  if (!/^https:\/\/(framerusercontent\.com|fonts\.gstatic\.com)\//.test(raw)) return raw;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }
  const keepSearch = url.pathname === '/l/font';
  const cleanSource = keepSearch ? url.href : url.origin + url.pathname;
  const cacheKey = `${publicPrefix}|${cleanSource}`;
  if (pending.has(cacheKey)) return pending.get(cacheKey);

  const job = (async () => {
    const ext = path.extname(url.pathname).toLowerCase();
    const isImage = /\.(png|jpe?g|webp|avif)$/i.test(ext);
    const outExt = isImage ? '.webp' : keepSearch ? '.woff2' : ext || '.bin';
    const fileName = `${hash(cleanSource)}${outExt}`;
    const publicRel = `${publicPrefix}/${fileName}`;
    const diskPath = path.join('public', publicRel);

    try {
      await fs.access(diskPath);
      return publicRel;
    } catch {
      // Download & localize
    }

    const res = await fetch(cleanSource, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`Asset HTTP ${res.status}: ${cleanSource}`);
    let buf = Buffer.from(await res.arrayBuffer());
    if (isImage) {
      try {
        buf = await sharp(buf)
          .rotate()
          .resize({ width: 2200, height: 2800, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 90, alphaQuality: 100 })
          .toBuffer();
      } catch {
        // Keep original bytes if sharp fails on unusual format
      }
    }
    await fs.writeFile(diskPath, buf);
    return publicRel;
  })();

  pending.set(cacheKey, job);
  return job;
}

async function localizeUrlsInString(str, targetDir = ASSETS_DIR, publicPrefix = '/templates/cinematic/editorial/assets') {
  const matches = [...new Set(str.match(/https:\/\/(?:framerusercontent\.com|fonts\.gstatic\.com)\/[^\s"'<>);\\]+/g) || [])];
  for (let i = 0; i < matches.length; i += 6) {
    await Promise.all(
      matches.slice(i, i + 6).map(async raw => {
        try {
          const local = await localAsset(raw, targetDir, publicPrefix);
          str = str.split(raw).join(local);
        } catch (err) {
          console.warn('  warn asset:', raw.slice(0, 80), err.message);
        }
      }),
    );
  }
  return str;
}

async function localizeOrnamentTree(node) {
  if (!node || typeof node === 'string') return;
  if (node.ornament && node.tag === 'img' && typeof node.attrs?.src === 'string' && /^https:\/\//.test(node.attrs.src)) {
    try {
      node.attrs.src = await localAsset(node.attrs.src, ORNAMENTS_DIR, '/templates/cinematic/editorial/ornaments');
    } catch (err) {
      console.warn('  warn ornament:', node.attrs.src.slice(0, 80), err.message);
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) await localizeOrnamentTree(child);
  }
}

async function scrollEntirePage(page) {
  await page.evaluate(async () => {
    const maxH = Math.min(document.documentElement.scrollHeight, 26000);
    for (let y = 0; y <= maxH; y += 380) {
      window.scrollTo(0, y);
      await new Promise(r => setTimeout(r, 85));
    }
    window.scrollTo(0, 0);
    await new Promise(r => setTimeout(r, 400));
  });
}

async function extractDomTree(page, site, mode) {
  const isClosedEnvelope = mode === 'closed';
  const preserveMotionState = site.interactiveDeck || isClosedEnvelope;
  return page.evaluate(({ slug, couple, ornamentNames, isClosedEnvelope, preserveMotionState }) => {
    const main = document.querySelector('#main') || document.body;
    const prefix = `ed-${slug}--`;
    const ornamentSet = new Set(ornamentNames || []);
    let uid = 0;
    let photoIdx = 0;

    const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const brideRe = new RegExp(`\\b${escapeRe(couple[0])}\\b`, 'gi');
    const groomRe = new RegExp(`\\b${escapeRe(couple[1])}\\b`, 'gi');
    const bInit = couple[0][0].toUpperCase();
    const gInit = couple[1][0].toUpperCase();
    const monoTightRe = new RegExp(`^\\s*${escapeRe(bInit)}([&+])${escapeRe(gInit)}\\s*$`, 'i');
    const monoSpacedRe = new RegExp(`^\\s*${escapeRe(bInit)}\\s+([&+])\\s+${escapeRe(gInit)}\\s*$`, 'i');

    const isAllCaps = s => s === s.toUpperCase() && s !== s.toLowerCase();

    const bindText = raw => {
      let text = raw;
      if (!text || !text.trim()) return text;
      if (monoTightRe.test(text)) {
        return text.replace(monoTightRe, (_, amp) => `{{brideInitial}}${amp}{{groomInitial}}`);
      }
      if (monoSpacedRe.test(text)) {
        return text.replace(monoSpacedRe, (_, amp) => `{{brideInitial}} ${amp} {{groomInitial}}`);
      }
      text = text
        .replace(brideRe, match => (isAllCaps(match) ? '{{BRIDE}}' : '{{bride}}'))
        .replace(groomRe, match => (isAllCaps(match) ? '{{GROOM}}' : '{{groom}}'));
      return text;
    };

    const isFramerChrome = el => {
      if (el.id === '__framer-badge-container') return true;
      const cls = String(el.getAttribute('class') || '');
      const fName = el.getAttribute('data-framer-name') || '';
      if (/framer-badge/i.test(cls)) return true;
      if (fName === 'Preloader' || /\bpreloader\b/i.test(cls)) return true;
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        const txt = (el.textContent || '').trim();
        if (/framer\.com|framer\.link/i.test(href) || /free remix|made in framer|create a free website/i.test(txt)) {
          return true;
        }
      }
      return false;
    };

    const isDecorativeLayerName = name =>
      /grain|overlay|scrim|shadow|vignette|tint|gradient|border|line|divider|blur|light|glow|ring|petal|bg|backdrop/i.test(name);

    const buildCenterTransform = el => {
      const parts = [];
      if (el.getAttribute('data-framer-layout-hint-center-x') === 'true') parts.push('translateX(-50%)');
      if (el.getAttribute('data-framer-layout-hint-center-y') === 'true') parts.push('translateY(-50%)');
      return parts.length ? parts.join(' ') : 'none';
    };

    // Collect external #svg-templates symbol IDs so we can scope all internal SVG references cleanly
    const svgIdSet = new Set();
    const svgTemplatesEl = document.querySelector('#svg-templates');
    if (svgTemplatesEl) {
      svgTemplatesEl.querySelectorAll('[id]').forEach(el => {
        if (el.id) svgIdSet.add(el.id);
      });
    }
    const scopeSvgUrl = val =>
      typeof val === 'string'
        ? val.replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${svgIdSet.has(id) ? prefix + id : id})`)
        : val;

    const walk = (el, depth = 0, inSvgDefs = false) => {
      if (el.nodeType === 3) return bindText(el.textContent || '');
      if (el.nodeType !== 1) return null;
      if (['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'IFRAME'].includes(el.tagName)) return null;
      if (!inSvgDefs && isFramerChrome(el)) return null;

      const tag = el.tagName.toLowerCase();
      const cls = String(el.getAttribute('class') || '');
      const framerName = el.getAttribute('data-framer-name') || '';

      // Replace cotswold-manor Three.js WebGL hero canvas with a dynamically bound monochrome hero photo
      if (tag === 'canvas') {
        if (slug === 'cotswold-manor') {
          return {
            tag: 'img',
            uid: uid++,
            className: '',
            attrs: {
              src: '',
              alt: '{{bride}} & {{groom}}',
              decoding: 'async',
              'data-ed-hero-canvas': 'true',
            },
            style: {
              display: 'block',
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              filter: 'grayscale(100%) contrast(1.06) brightness(0.76)',
            },
            photoIndex: photoIdx++,
            kenBurns: true,
            children: [],
          };
        }
        // Omit siena-script transparent shimmer canvas over Chrome Rings PNG
        return null;
      }

      const node = {
        tag,
        uid: uid++,
        className: cls,
        attrs: {},
        style: {},
        children: [],
      };

      if (framerName) node.attrs['data-framer-name'] = framerName;
      if (el.id && el.id !== 'main') {
        node.attrs.id = inSvgDefs && svgIdSet.has(el.id) ? `${prefix}${el.id}` : el.id;
      }

      for (const { name, value } of el.attributes) {
        // IMPORTANT: Preserve data-border, data-framer-layout-hint-*, data-framer-component-type, etc.!
        if (/^on|^data-framer-appear|^data-highlight/i.test(name)) continue;
        if (['class', 'style', 'srcset', 'sizes', 'id', 'data-framer-name'].includes(name)) continue;
        if (['src', 'href', 'poster'].includes(name) && /^javascript:|^data:text\/html/i.test(value)) continue;
        if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) {
          const refId = value.slice(1);
          node.attrs[name] = svgIdSet.has(refId) ? `#${prefix}${refId}` : value;
          continue;
        }
        node.attrs[name] = scopeSvgUrl(value);
      }

      // Copy inline styles
      for (const prop of el.style) {
        const val = scopeSvgUrl(el.style.getPropertyValue(prop));
        const key = prop.startsWith('--')
          ? prop
          : prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^webkit/, 'Webkit');
        node.style[key] = val;
      }

      // Normalize Framer scroll-progress & appear-animation states on scrollable sites without breaking layout hints
      if (!inSvgDefs && !preserveMotionState) {
        const inlineOp = node.style.opacity !== undefined ? parseFloat(node.style.opacity) : NaN;
        const hadAppear = el.hasAttribute('data-framer-appear-id');
        const isMidScrollFade =
          Number.isFinite(inlineOp) &&
          inlineOp < 0.98 &&
          !isDecorativeLayerName(framerName) &&
          (inlineOp === 0 || hadAppear || /transform|opacity/i.test(node.style.willChange || ''));

        if (isMidScrollFade) {
          const cs = getComputedStyle(el);
          if (cs.display !== 'none' && cs.visibility !== 'hidden') {
            node.style.opacity = '1';
            // Preserve center-x / center-y transforms & pure decorative rotations!
            const tr = node.style.transform || '';
            const isPureRotate = /^rotate\(/i.test(tr.trim());
            if (tr && !isPureRotate && (/translate|scale|matrix/i.test(tr) || hadAppear)) {
              node.style.transform = buildCenterTransform(el);
            }
            const rect = el.getBoundingClientRect();
            if (rect.top > window.innerHeight * 0.92 && rect.height > 20) {
              node.reveal = true;
            }
          }
        }

        // Also ensure layout-hint-center-x elements never lost their translateX(-50%)
        if (el.getAttribute('data-framer-layout-hint-center-x') === 'true' && node.style.transform === 'none') {
          node.style.transform = buildCenterTransform(el);
        }

        // Smooth scroll reveals for below-the-fold sections
        if (
          depth >= 2 &&
          depth <= 4 &&
          (tag === 'section' || /section|story|schedule|timeline|venue|travel|gallery|rsvp|attire|details|faq|footer/i.test(framerName))
        ) {
          const rect = el.getBoundingClientRect();
          if (rect.top > window.innerHeight * 0.92) {
            node.reveal = true;
          }
        }
      }

      // Mark interactive envelope / wax-seal trigger in closed state
      if (
        !inSvgDefs &&
        isClosedEnvelope &&
        (/envelope|seal|flap/i.test(framerName) || /tap.*open/i.test((el.textContent || '').trim()))
      ) {
        if (depth <= 10) node.action = 'open';
      }

      // Mark live RSVP form slot
      if (!inSvgDefs && tag === 'form') {
        node.slot = 'rsvp';
        return node;
      }

      // Distinguish whitelisted pure template ornaments from couple/venue photos
      if (!inSvgDefs && tag === 'img') {
        const nearestFramerName = el.closest('[data-framer-name]')?.getAttribute('data-framer-name') || '';
        if (ornamentSet.has(nearestFramerName)) {
          node.ornament = true;
        } else {
          node.photoIndex = photoIdx++;
        }
        return node;
      }

      // Bind leaf text nodes for dates
      if (!inSvgDefs) {
        const isLeaf = !el.children.length;
        const txt = (el.textContent || '').replace(/\s+/g, ' ').trim();
        if (isLeaf && txt) {
          if (
            /\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/i.test(txt) &&
            /202[5-9]|203\d/.test(txt) &&
            txt.length < 48
          ) {
            node.binding = 'date';
          } else if (/^\d{1,2}\s*[.·/-]\s*\d{1,2}\s*[.·/-]\s*(?:20)?2[5-9]$/.test(txt)) {
            node.binding = 'dateNumeric';
          }
        }
      }

      node.children = [...el.childNodes].map(c => walk(c, depth + 1, inSvgDefs)).filter(c => c !== null);
      return node;
    };

    const tree = walk(main, 0, false);
    const svgTemplates = svgTemplatesEl ? walk(svgTemplatesEl, 0, true) : null;

    // Collect every <style> tag + Google Fonts <link>
    const styleChunks = [...document.querySelectorAll('style')].map(s => s.textContent || '').filter(Boolean);
    const fontLinks = [...document.querySelectorAll('link[rel="stylesheet"][href]')]
      .map(l => l.getAttribute('href'))
      .filter(h => h && h.startsWith('https://fonts.googleapis.com/'));

    return { tree, svgTemplates, styleChunks, fontLinks };
  }, {
    slug: site.slug,
    couple: site.couple,
    ornamentNames: site.ornamentNames || [],
    isClosedEnvelope,
    preserveMotionState,
  });
}

function scopeCss(rawCss, slug, prefix) {
  let ast;
  try {
    ast = postcss.parse(rawCss);
  } catch (err) {
    console.warn(`  warn postcss parse (${slug}):`, err.message);
    return '';
  }

  const keyframes = new Map();
  ast.walkAtRules(rule => {
    if (/keyframes$/i.test(rule.name)) {
      const next = `${prefix}${rule.params}`;
      keyframes.set(rule.params, next);
      rule.params = next;
    }
  });

  const scope = `[data-editorial-scene="${slug}"]`;
  ast.walkRules(rule => {
    if (rule.parent?.type === 'atrule' && /keyframes$/i.test(rule.parent.name)) return;
    rule.selector = rule.selector
      .split(',')
      .map(sel => {
        let s = sel.trim();
        if (!s) return s;
        // Prefix class selectors
        s = s.replace(/\.([A-Za-z_][\w-]*)/g, (_, name) => `.${prefix}${name}`);
        // Rewrite :root, html, body, #main to our scoped root
        s = s.replace(/:root\b/g, scope);
        s = s.replace(/#main\b/g, scope);
        s = s.replace(/(^|[\s>+~])(?:html|body)(?=[:.\s#\[>+~]|$)/gi, (_, sep) => `${sep}${scope}`);
        // Ensure every rule is scoped under [data-editorial-scene="slug"]
        if (!s.includes(scope)) {
          s = `${scope} ${s}`;
        }
        return s;
      })
      .join(', ');
  });

  ast.walkDecls(decl => {
    if (/^animation/i.test(decl.prop)) {
      for (const [from, to] of keyframes) {
        decl.value = decl.value.replace(new RegExp(`\\b${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), to);
      }
    }
  });

  return ast.toString();
}

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-crashpad-for-testing', '--disable-updater-scheduler'],
});

try {
  for (const site of targets) {
    console.log(`\nCapturing ${site.slug} (${site.source})...`);
    const prefix = `ed-${site.slug}--`;
    const scene = {
      version: 2,
      slug: site.slug,
      css: `/templates/cinematic/editorial/${site.slug}.css`,
      hasEnvelope: site.envelope,
      svgTemplates: null,
      variants: {},
    };

    const styleChunksSet = new Set();
    const fontLinksSet = new Set();

    const pickRicherSvgTemplates = (current, next) => {
      if (!next) return current;
      if (!current) return next;
      return (next.children?.length || 0) >= (current.children?.length || 0) ? next : current;
    };

    for (const [label, width, height] of [
      ['desktop', 1440, 900],
      ['mobile', 390, 844],
    ]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
      const page = await context.newPage();
      try {
        await page.goto(site.source, { waitUntil: 'networkidle', timeout: 45000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(site.slug === 'noir-edition' ? 1900 : 1000);

        let closedTree = null;
        let menuTree = null;

        if (site.envelope) {
          const closedRes = await extractDomTree(page, site, 'closed');
          closedTree = closedRes.tree;
          scene.svgTemplates = pickRicherSvgTemplates(scene.svgTemplates, closedRes.svgTemplates);
          closedRes.styleChunks.forEach(c => styleChunksSet.add(c));
          closedRes.fontLinks.forEach(l => fontLinksSet.add(l));

          // Click envelope/seal to open
          try {
            const trigger = page.locator(site.openSelector).first();
            await trigger.click({ force: true, timeout: 6000 });
            await page.waitForTimeout(2400);
          } catch {
            await page.mouse.click(width / 2, height / 2);
            await page.waitForTimeout(2400);
          }
        } else if (!site.interactiveDeck) {
          await scrollEntirePage(page);
        }

        const openRes = await extractDomTree(page, site, 'open');
        scene.svgTemplates = pickRicherSvgTemplates(scene.svgTemplates, openRes.svgTemplates);
        openRes.styleChunks.forEach(c => styleChunksSet.add(c));
        openRes.fontLinks.forEach(l => fontLinksSet.add(l));

        // Capture garnet-suite theater velvet curtain MENU overlay (includes pleated curtain & 5 card icon SVGs)
        if (site.hasCurtainMenu) {
          try {
            const cord = page.locator('[data-framer-name="Pull Cord MENU"]').first();
            if (await cord.count()) {
              await cord.click({ force: true, timeout: 5000 });
              await page.waitForTimeout(1300);
              const menuRes = await extractDomTree(page, site, 'menu');
              menuTree = menuRes.tree;
              scene.svgTemplates = pickRicherSvgTemplates(scene.svgTemplates, menuRes.svgTemplates);
              menuRes.styleChunks.forEach(c => styleChunksSet.add(c));
              menuRes.fontLinks.forEach(l => fontLinksSet.add(l));
            }
          } catch (err) {
            console.warn(`  warn curtain menu (${site.slug} ${label}):`, err.message);
          }
        }

        scene.variants[label] = {
          closed: closedTree,
          open: openRes.tree,
          ...(menuTree ? { menu: menuTree } : {}),
        };
        console.log(`  ${label} captured${menuTree ? ' (+curtain menu)' : ''}`);
      } finally {
        await context.close();
      }
    }

    // Localize ONLY whitelisted decorative ornaments into /ornaments/
    for (const variant of Object.values(scene.variants)) {
      if (!variant) continue;
      for (const tree of [variant.closed, variant.open, variant.menu]) {
        if (tree) await localizeOrnamentTree(tree);
      }
    }

    // Fetch Google Fonts stylesheets referenced by the page
    let combinedCss = [...styleChunksSet].join('\n');
    for (const fontHref of fontLinksSet) {
      try {
        const res = await fetch(fontHref, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) combinedCss += '\n' + (await res.text());
      } catch (err) {
        console.warn('  warn font css:', fontHref, err.message);
      }
    }

    // Localize all remote font/CSS assets in CSS (only fonts go in assets/)
    combinedCss = await localizeUrlsInString(combinedCss, ASSETS_DIR, '/templates/cinematic/editorial/assets');
    combinedCss = combinedCss.replace(/@font-face\s*\{[^}]+\}/g, face => /font-display/.test(face) ? face : face.slice(0, -1) + '; font-display: swap; }');
    let sceneJson = JSON.stringify(scene);

    // Namespace all @font-face font families so they never collide with QuickWeds fonts
    const fontFamilies = [
      ...new Set(
        [...combinedCss.matchAll(/@font-face\s*\{[^}]*font-family:\s*["']?([^;"'\n}]+)["']?/gi)].map(m => m[1].trim()),
      ),
    ].sort((a, b) => b.length - a.length);
    const namespaceFonts = text => {
      fontFamilies.forEach((name, idx) => {
        text = text.replaceAll(name, `__QWED_F${idx}__`);
      });
      fontFamilies.forEach((name, idx) => {
        text = text.replaceAll(`__QWED_F${idx}__`, `QW Ed ${name}`);
      });
      return text;
    };

    combinedCss = namespaceFonts(combinedCss);
    sceneJson = namespaceFonts(sceneJson);

    const scopedCss = scopeCss(combinedCss, site.slug, prefix);
    await fs.writeFile(`${OUT_DIR}/${site.slug}.css`, scopedCss);
    await fs.writeFile(`${OUT_DIR}/${site.slug}.json`, sceneJson);
    console.log(
      `  Wrote ${site.slug}.json (${Math.round(sceneJson.length / 1024)}KB) + ${site.slug}.css (${Math.round(scopedCss.length / 1024)}KB)`,
    );
  }
} finally {
  await browser.close();
}
console.log('\nDone importing editorial Framer templates (v2 with SVG sprites, borders & ornaments)!');
