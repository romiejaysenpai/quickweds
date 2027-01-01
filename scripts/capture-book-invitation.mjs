/** Capture authored HTML and CSS as inert local presentation data. Runtime source scripts are never retained. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import postcss from 'postcss';
import { chromium } from 'playwright';

function splitSelectors(raw) {
  const result = []; let part = '', depth = 0, quote = '';
  for (const char of raw) {
    if (quote) { part += char; if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; part += char; continue; }
    if (char === '(' || char === '[') depth++;
    if (char === ')' || char === ']') depth--;
    if (char === ',' && depth === 0) { result.push(part); part = ''; } else part += char;
  }
  if (part) result.push(part);
  return result;
}

const out = 'public/templates/cinematic/source';
await fs.mkdir(`${out}/assets`, { recursive: true });
const sources = { 'moonlit-fable': 'castle' };
const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-crashpad-for-testing', '--disable-updater-scheduler'] });
const manifest = [], saved = new Map();
async function asset(url) {
  if (saved.has(url)) return saved.get(url);
  const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw Error(`Asset ${response.status}: ${url}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const extension = path.extname(new URL(url).pathname) || '.bin';
  const local = `/templates/cinematic/source/assets/${crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 24)}${extension}`;
  await fs.writeFile(`public${local}`, bytes); saved.set(url, local);
  manifest.push({ source: url, local, bytes: bytes.length }); return local;
}
try {
  for (const [slug, folder] of Object.entries(sources)) {
    const url = 'https://jovela.app/demo-castle';
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'no-preference' });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('#opening').click();
    await page.waitForTimeout(9000);
    await page.evaluate(() => document.fonts.ready);
    const content = await page.evaluate(() => {
      const blocked = new Set(['SCRIPT', 'STYLE', 'AUDIO', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'BASE', 'LINK', 'META', 'foreignObject']);
      const copy = node => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent;
        if (!(node instanceof Element) || blocked.has(node.tagName) || node.id === 'adminPanel' || node.id === 'lightbox' || node.id === 'demoBar' || node.classList.contains('demo-bar') || node.id.startsWith('batBeacon')) return null;
        const attrs = Object.fromEntries([...node.attributes].filter(attr => !/^on/i.test(attr.name) && attr.name !== 'style').map(attr => [attr.name, attr.value]));
        const style = Object.fromEntries([...node.style].map(key => [key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c) => c.toUpperCase()), node.style.getPropertyValue(key)]));
        return { tag: node.tagName.toLowerCase(), attrs, style, children: [...node.childNodes].map(copy).filter(node => node !== null) };
      };
      return { tree: [...document.body.children].map(copy).filter(Boolean), css: [...document.styleSheets].map(sheet => sheet.href).filter(Boolean), rootStyle: getComputedStyle(document.documentElement).cssText,
        defaults: { languages: ['en'], media: { heroVideo: '/designs/storybook-castle/book-open-sm.mp4', heroPoster: '/designs/storybook-castle/book-still.jpg' }, sample: Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id,el.textContent])) }, translations: { en: { keys: Object.fromEntries([...document.querySelectorAll('[data-i18n]')].map(el => [el.dataset.i18n, el.textContent])), ids: Object.fromEntries([...document.querySelectorAll('[id]')].filter(el => el.childElementCount === 0).map(el => [el.id, el.textContent])) } } };
    });
    // Capture the original translated interface strings, never execute a source script locally.
    for (const [index, language] of [].entries()) {
      const button = page.locator('#langPills button,#gateLangs button,#langBar button').nth(index);
      if (await button.count()) {
        await button.click({ force: true });
        content.translations[language] = await page.evaluate(() => ({ keys: Object.fromEntries([...document.querySelectorAll('[data-i18n]')].map(el => [el.dataset.i18n, el.textContent])), ids: Object.fromEntries([...document.querySelectorAll('[id]')].filter(el => el.childElementCount === 0).map(el => [el.id, el.textContent])) }));
      }
    }
    const media = {};
    async function localize(node) {
      if (typeof node === 'string') return;
      for (const key of ['src', 'poster']) {
        const source = node.attrs[key];
        if (source && !source.startsWith('data:')) {
          const absolute = new URL(source, url).href;
          media[absolute] = await asset(absolute); if (key === 'src') node.attrs['data-original-src'] = absolute; node.attrs[key] = media[absolute];
        }
      }
      for (const [key,value] of Object.entries(node.style)) { const urls = [...value.matchAll(/url\(["']?([^"')]+)["']?\)/g)]; for (const match of urls) { const absolute = new URL(match[1], url).href; media[absolute] = await asset(absolute); node.style[key] = node.style[key].split(match[1]).join(media[absolute]); } }
      for (const child of node.children) await localize(child);
    }
    for (const node of content.tree) await localize(node);
    for (const source of Object.values(content.defaults.media)) { const absolute = new URL(source, url).href; media[absolute] = await asset(absolute); }
    let css = '';
    for (const href of content.css) {
      const response = await fetch(href);
      let raw = await response.text();
      // Embedded SVG filters and gradients reference local IDs, not downloadable assets.
      const urls = [...raw.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(match => match[1]).filter(source => !/^(?:data:|#|%23)/i.test(source));
      for (const source of new Set(urls)) {
        const absolute = new URL(source, href).href;
        const local = await asset(absolute); media[absolute] = local;
        raw = raw.split(source).join(local);
      }
      const ast = postcss.parse(raw);
      const prefix = `.qw-source[data-source="${folder}"]`;
      const animations = new Map();
      ast.walkAtRules(/keyframes$/, rule => { const old = rule.params; rule.params = `qw-${slug}-${old}`; animations.set(old, rule.params); });
      ast.walkDecls(declaration => { if (/^animation/.test(declaration.prop)) for (const [old, renamed] of animations) declaration.value = declaration.value.replace(new RegExp(`\\b${old}\\b`, 'g'), renamed); });
      ast.walkRules(rule => {
        if (rule.parent?.type === 'atrule' && /keyframes/.test(rule.parent.name)) return;
        rule.selector = splitSelectors(rule.selector).map(selector => {
          const value = selector.trim();
          if (/^(?:body|html|:root)(?:\b|[.#:\s]|$)/.test(value)) return value.replace(/^(?:body|html|:root)/, prefix).replace(/\bbody\b/g, prefix);
          return `${prefix} ${value}`;
        }).join(',');
      });
      css += ast.toString() + '\n';
    }
    await fs.writeFile(`${out}/${slug}.json`, JSON.stringify({ source: url, folder, tree: content.tree, defaults: content.defaults, translations: content.translations, media }, null, 2) + '\n');
    await fs.writeFile(`${out}/${slug}.css`, css);
    await page.screenshot({ path: `/tmp/qw-new-sources/${folder}-source-opening-desktop.png` });
    await page.close();
    console.log(`Captured ${slug}`);
  }
} finally { await browser.close(); }
await fs.writeFile(`${out}/book-assets.json`, JSON.stringify(manifest, null, 2) + '\n');
