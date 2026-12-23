import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { cinematicRegistry } from './helpers/cinematic-registry.mjs';

const designs = cinematicRegistry.CINEMATIC_INVITATIONS.filter(design => design.renderer === 'istudio');
const root = '/templates/cinematic/istudio/';
const read = path => readFileSync(new URL('../public' + path, import.meta.url));
const assets = JSON.parse(read(root + 'assets.json'));
const paths = new Set(assets.map(asset => asset.local));

test('Signature display names keep existing preview routes and saved style IDs', () => {
  const titles = {
    lustre: 'Blush Medallion', verona: 'The Golden Key', valse: 'Ivory Waltz', noisette: 'Gilded Cocoa',
    rotonda: 'Cathedral Light', cygne: 'Swan Lake', roseraie: 'Evergreen Rose', lago: 'Villa Serenata',
    vesper: 'Porcelain Seal', riviera: 'The Archway', couture: 'Black Tie', aurelia: 'Blush After Dark',
    amara: 'The Bridal Edit', sienna: 'Tuscan Veil', peony: 'Petal & Ink', rideau: 'Velvet Overture', dentelle: 'Lace & Silver',
  };
  assert.equal(new Set(designs.map(design => design.name)).size, 22);
  for (const design of designs) {
    const key = design.slug.replace(/^istudio-/, '').replace(/-save-the-date$/, '');
    assert.equal(design.id, 'cinematic-' + design.slug);
    assert.equal(design.name, titles[key] + (design.format === 'save-the-date' ? ' Save the Date' : ''));
  }
});

test('studio selection and public files contain just the 15 wedding invitations and 7 wedding save-the-dates', () => {
  const invitations = 'lustre verona valse noisette rotonda cygne roseraie lago vesper riviera couture aurelia amara sienna peony'.split(' ');
  const dates = 'rideau dentelle verona noisette cygne lago vesper'.split(' ');
  const weddingOnly = [...invitations, ...dates.map(name => name + '-save-the-date')].map(name => 'istudio-' + name).sort();
  assert.deepEqual(Array.from(designs, design => design.slug).sort(), weddingOnly);
  const files = readdirSync(new URL('../public' + root, import.meta.url));
  for (const extension of ['.json', '.css']) {
    assert.deepEqual(files.filter(name => name.startsWith('istudio-') && name.endsWith(extension)).sort(), weddingOnly.map(name => name + extension).sort());
  }
  const thumbnails = readdirSync(new URL('../public/templates/cinematic/previews/', import.meta.url));
  assert.deepEqual(thumbnails.filter(name => name.startsWith('istudio-')).sort(), weddingOnly.map(name => name + '.webp').sort());
});

test('all studio media are local, complete and match their recorded checksums', () => {
  assert.equal(paths.size, assets.length);
  const sources = ['common.css', ...designs.flatMap(({ slug }) => [slug + '.json', slug + '.css'])];
  const references = new Set(sources.flatMap(file => read(root + file).toString().match(/\/templates\/cinematic\/istudio\/assets\/[\w-]+\.\w+/g) || []));
  assert.deepEqual(paths, references);
  const files = readdirSync(new URL('../public' + root + 'assets/', import.meta.url));
  assert.deepEqual(new Set(files.map(name => root + 'assets/' + name)), references);
  for (const { local, bytes, sha256 } of assets) {
    assert.match(local, /^\/templates\/cinematic\/istudio\/assets\/[a-f0-9]+\.\w+$/);
    const data = read(local);
    assert.equal(data.length, bytes, local);
    assert.equal(createHash('sha256').update(data).digest('hex'), sha256, local);
  }
});

function checkUrls(css) {
  assert.doesNotMatch(css, /@import\b|url\(\s*['"]?(https?:)?\/\//i);
  for (const [, url] of css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/ig)) {
    if (!/^(data:|#|%23)/.test(url)) assert.ok(paths.has(url), url);
  }
}

function checkNode(node, personalized) {
  if (typeof node === 'string') return;
  assert.doesNotMatch(node.tag, /^(?:script|form|iframe|object|embed|link|style|base)$/i);
  for (const [name, value] of Object.entries(node.attrs)) {
    assert.doesNotMatch(name, /^(?:on|action$|formaction$|srcdoc$|srcset$|xlink:)/i);
    if (['src', 'poster', 'href'].includes(name)) assert.ok(paths.has(value), value);
    if (name === 'style') checkUrls(value);
  }
  if (personalized && 'data-photo' in node.attrs) {
    assert.equal(node.attrs.src, undefined);
    assert.doesNotMatch(node.attrs.style || '', /url\(/i);
  }
  node.children.forEach(child => checkNode(child, personalized));
}

test('22 studio routes ship separate, inert samples and personalized scenes for both viewports', () => {
  assert.equal(designs.length, 22);
  assert.equal(designs.filter(item => item.format === 'save-the-date').length, 7);
  checkUrls(read(root + 'common.css').toString());
  for (const { id, slug, templateId } of designs) {
    assert.equal(cinematicRegistry.getCinematicInvitation({ template: templateId, template_style: id })?.slug, slug);
    assert.equal(read('/templates/cinematic/previews/' + slug + '.webp').toString('ascii', 8, 12), 'WEBP');
    checkUrls(read(root + slug + '.css').toString());
    const doc = JSON.parse(read(root + slug + '.json'));
    if (!slug.endsWith('-save-the-date')) assert.match(doc.sampleDate, /^\d{4}-\d{2}-\d{2}$/);
    const { headingFont, bodyFont, background, ornament, art } = doc.details;
    for (const media of [doc.music, headingFont, bodyFont, background, ornament, ...art].filter(Boolean)) {
      assert.ok(paths.has(media), media);
    }
    for (const variant of [doc.mobile, doc.desktop]) {
      assert.ok(Number.isFinite(variant.duration) && variant.duration >= 0);
      for (const phase of ['closed', 'opening', 'opened']) {
        checkNode(variant[phase], false);
        checkNode(variant.personalized[phase], true);
      }
      checkNode(variant.personalized.closing, true);
      for (const part of [variant.opened, variant.personalized.closing]) {
        const markup = JSON.stringify(part);
        assert.match(markup, /"data-chapter":"footer"/, slug);
        assert.match(markup, /"data-action":"quickweds"/, slug);
        assert.match(markup, /"data-if":"branding"/, slug);
      }
      if (slug.endsWith('-save-the-date')) {
        assert.match(JSON.stringify(variant.personalized.opened), /"data-action":"calendar"/, slug);
      } else {
        const markup = JSON.stringify(variant.personalized);
        assert.match(markup, /"data-chapter":"(?:timeline|venue)"/, slug);
        // Roseraie omits this chapter and uses the native countdown.
        if (slug !== 'istudio-roseraie') assert.match(markup, /"data-count":"days"/, slug);
      }
      assert.match(JSON.stringify(variant.personalized.opened), /\{\{(?:names|bride|initials|initialOne)\}\}/, slug);
      assert.doesNotMatch(JSON.stringify(variant.personalized), /https?:\/\/|"(?:input|fieldset|form)"|data-slide/);
    }
  }
});
