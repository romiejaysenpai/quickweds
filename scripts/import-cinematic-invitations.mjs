/** Import presentation and artwork only. Runtime content/actions are supplied by QuickWeds.
 * Run: node scripts/import-cinematic-invitations.mjs [--cached]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const root = process.cwd();
const out = path.join(root, 'public/templates/cinematic');
const definitions = [
  { id: 'wisteria', selector: '.ti-root' },
  { id: 'amalfi', selector: '.am-root' },
  { id: 'emerald-lace', selector: '.elw' },
  { id: 'emerald-lace-mobile', selector: '.elw', mobile: true },
];
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const assets = new Map();
const manifest = [];
const fontFamilies = ['Cormorant Garamond', 'EB Garamond', 'Parisienne', 'Gilda Display', 'Pinyon Script'];
function scopeFonts(text) {
  for (const family of fontFamilies) text = text.replaceAll(family, `QW Cinematic ${family}`);
  return text;
}
async function localAsset(raw) {
  const url = raw.replaceAll('&amp;', '&');
  if (!url.startsWith('https://framerusercontent.com/') && !url.startsWith('https://fonts.gstatic.com/')) return raw;
  const parsed = new URL(url);
  const canonical = parsed.origin + parsed.pathname;
  if (assets.has(canonical)) return assets.get(canonical);
  const extension = path.extname(parsed.pathname) || '.bin';
  const filename = crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16) + extension;
  const local = `/templates/cinematic/assets/${filename}`;
  assets.set(canonical, local);
  await fs.mkdir(path.join(out, 'assets'), { recursive: true });
  let bytes;
  try { bytes = await fs.readFile(path.join(out, 'assets', filename)); }
  catch {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    bytes = Buffer.from(await response.arrayBuffer());
  }
  await fs.writeFile(path.join(out, 'assets', filename), bytes);
  manifest.push({ source: canonical, local, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex') });
  return local;
}
async function localize(text) {
  const urls = [...new Set(text.match(/https:\/\/(?:framerusercontent\.com|fonts\.gstatic\.com)\/[^\s"'<>);\\]+/g) || [])];
  for (const url of urls) text = text.replaceAll(url, await localAsset(url));
  return text;
}
try {
  let allCss = '';
  for (const def of definitions) {
    const page = await browser.newPage({ viewport: def.mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 } });
    let html;
    if (process.argv.includes('--cached')) html = await fs.readFile(`/tmp/qw-framer-research/${def.id}.html`, 'utf8');
    else {
      await page.goto(`https://${def.id.replace('-mobile', '')}-invitation.framer.website/`);
      await page.locator(def.selector).waitFor();
      await page.waitForTimeout(1800);
      html = await page.content();
    }
    const data = await page.evaluate(({ html, selector }) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const el = doc.querySelector(selector);
      if (!el) throw new Error(`Missing ${selector}`);
      const css = [...doc.querySelectorAll('style')].filter(n => n.textContent.includes(selector + '{') || n.textContent.includes('.elw{')).map(n => n.textContent).join('\n');
      const fontLinks = [...doc.querySelectorAll('link[href]')].map(n => n.getAttribute('href')).filter(href => href.startsWith('https://fonts.googleapis.com/'));
      let uid = 0;
      function walk(n) {
        if (n.nodeType === 3) return n.textContent;
        if (n.nodeType !== 1 || ['STYLE', 'SCRIPT', 'AUDIO', 'CANVAS'].includes(n.tagName)) return null;
        const attrs = {};
        for (const { name, value } of n.attributes) {
          if (/^on/i.test(name) || ['style', 'srcset', 'sizes', 'class'].includes(name)) continue;
          if (name.startsWith('data-framer')) continue;
          attrs[name] = value;
        }
        const style = Object.fromEntries([...n.style].map(key => [key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, c) => c.toUpperCase()).replace(/^webkit/, 'Webkit'), n.style.getPropertyValue(key)]));
        // Fixed pixel positions in the measured chandelier scene are re-computed on resize.
        return { tag: n.tagName.toLowerCase(), uid: uid++, className: n.getAttribute('class')?.trim() || undefined, attrs, style,
          children: [...n.childNodes].map(walk).filter(n => n !== null) };
      }
      return { tree: walk(el), css, fontLinks };
    }, { html, selector: def.selector });
    const expectedName = def.id === 'wisteria' ? 'Olivia' : def.id === 'amalfi' ? 'Sofia' : 'Valeria';
    const expectedUid = def.id === 'wisteria' ? 18 : def.id === 'amalfi' ? 9 : 57;
    const findNode = node => typeof node !== 'string' && (node.uid === expectedUid ? node : node.children.map(findNode).find(Boolean));
    if (findNode(data.tree)?.children.join('') !== expectedName) throw new Error(`${def.id} layout changed: review its content bindings before importing.`);
    data.tree = JSON.parse(scopeFonts(await localize(JSON.stringify(data.tree))));
    if (!def.mobile) allCss += `\n/* ${def.id}: presentation isolated by its original class namespace. */\n` + scopeFonts(await localize(data.css));
    for (const fontLink of data.fontLinks) {
      const response = await fetch(fontLink, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!response.ok) throw new Error('Could not load reference fonts');
      const fontCss = scopeFonts(await localize(await response.text()));
      if (!allCss.includes(fontCss)) allCss += '\n' + fontCss;
    }
    await fs.writeFile(path.join(out, `${def.id}.json`), JSON.stringify(data.tree));
    console.log(`Imported ${def.id}`);
    await page.close();
  }
  await fs.writeFile(path.join(root, 'src/components/templates/CinematicReference.css'), allCss);
  await fs.writeFile(path.join(out, 'assets.json'), JSON.stringify(manifest, null, 2));
  console.log(`${manifest.length} local assets, ${manifest.reduce((n, a) => n + a.bytes, 0)} bytes`);
} finally { await browser.close(); }
