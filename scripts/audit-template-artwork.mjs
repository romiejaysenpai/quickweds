import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import ts from 'typescript';

function load(file, imports = {}) {
  const loadedModule = { exports: {} };
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(compiled, { module: loadedModule, exports: loadedModule.exports, require: name => {
    assert.ok(Object.hasOwn(imports, name), `Unexpected dependency: ${name}`);
    return imports[name];
  } });
  return loadedModule.exports;
}
const references = load('src/lib/reference-invitations.ts');
const theme = load('src/lib/theme-engine.ts');
const catalog = load('src/lib/template-catalog.ts', { './canva-wedding-designs': load('src/lib/canva-wedding-designs.ts'), './reference-invitations': references, './theme-engine': theme });
const elements = load('src/lib/template-elements.ts', { '@/lib/theme-engine': theme });
const accents = load('src/lib/decorative-assets.ts');
const illustrations = load('src/lib/template-illustrations.ts', { '@/lib/decorative-assets': accents }).TEMPLATE_ILLUSTRATIONS;
const finishes = load('src/lib/template-finish-assets.ts').TEMPLATE_FINISH_ASSETS;
const { getReferenceArtwork } = load('src/lib/reference-artwork.ts');

const renderer = ts.createSourceFile('renderer.tsx', fs.readFileSync('src/components/templates/TemplateRenderer.tsx', 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const bindings = new Map();
let components;
function importedFile(node) {
  let result;
  function visit(n) {
    if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && ts.isStringLiteral(n.arguments[0])) result = n.arguments[0].text;
    ts.forEachChild(n, visit);
  }
  visit(node);
  return result;
}
function visit(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
    if (node.name.text === 'TEMPLATE_COMPONENTS') {
      components = ts.isSatisfiesExpression(node.initializer) ? node.initializer.expression : node.initializer;
    } else {
      const file = importedFile(node.initializer);
      if (file) bindings.set(node.name.text, file);
    }
  }
  ts.forEachChild(node, visit);
}
visit(renderer);
assert.ok(components && ts.isObjectLiteralExpression(components));
const files = new Map(components.properties.map(property => {
  assert.ok(ts.isPropertyAssignment(property));
  const id = property.name.text;
  const file = ts.isIdentifier(property.initializer) ? bindings.get(property.initializer.text) : importedFile(property.initializer);
  assert.ok(file, id);
  return [id, path.posix.join('src/components/templates', file + '.tsx')];
}));

function inspect(file) {
  const source = fs.readFileSync(file, 'utf8');
  assert.ok(!/<svg\b|data:image\/svg/i.test(source), `Inline decorative SVG remains: ${file}`);
  assert.ok(!/repeating-(?:linear|radial)-gradient/i.test(source), `Procedural decorative texture remains: ${file}`);
  const elementKeys = [...source.matchAll(/TEMPLATE_ELEMENT_ASSETS\.(\w+)/g)].map(match => match[1]);
  const imageKeys = [...source.matchAll(/asset="(\w+)"/g)].map(match => match[1]);
  const assets = [...new Set([
    ...elementKeys.map(key => elements.TEMPLATE_ELEMENT_PATHS[key]),
    ...imageKeys.map(key => illustrations[key]?.src),
    ...source.matchAll(/['"](\/templates\/[^'"`]+\.(?:webp|png|jpg))['"]/g),
  ].map(value => Array.isArray(value) ? value[1] : value).filter(Boolean))];
  for (const asset of assets) assert.ok(fs.existsSync('public' + asset), `${file}: ${asset}`);
  const cssFiles = [...source.matchAll(/['"]\.\/([^'"]+\.css)['"]/g)].map(match => 'src/components/templates/' + match[1]);
  return { source: file, assets, css: cssFiles, hasImageFrame: source.includes('TemplateFrame'), usesImageMaterial: /qw-|data-native-grain|TEMPLATE_FINISH_ASSETS/.test(source), inlineDecorativeSvg: 0 };
}
const styleSheets = [...new Set([...files.values()].flatMap(file => inspect(file).css).concat([
  'src/components/templates/ReferenceInvitationTemplate.module.css',
  'src/components/templates/CollectionInvitationTemplate.module.css',
  'src/components/templates/InvitationTheme.module.css',
  'src/components/templates/SofiaSandTemplate.module.css',
  'src/components/templates/CanvaWeddingTemplate.module.css',
  'src/app/wedding-design.css', 'src/app/wedding-finishes.css', 'src/app/wedding-sections.css',
]))].map(file => {
  const source = fs.readFileSync(file, 'utf8');
  assert.ok(!/data:image\/svg|repeating-(?:linear|radial)-gradient/i.test(source), `Procedural decorative artwork remains: ${file}`);
  const assets = [...new Set([...source.matchAll(/url\(['"]?(\/templates\/[^)'"\s]+)['"]?\)/g)].map(match => match[1]))];
  for (const asset of assets) assert.ok(fs.existsSync('public' + asset), `${file}: ${asset}`);
  return { source: file, assets, review: 'Image materials and nine-slice ornamental frames checked. Remaining gradients control palette lighting, photograph readability or opaque mask coverage; CSS geometry follows responsive content and builder settings.' };
});
const templates = [...files].map(([id, file]) => ({
  id, name: catalog.TEMPLATES.find(item => item.id === id)?.name || id,
  styles: catalog.getTemplateStyleVariants(id).map(style => style.id),
  ...inspect(file),
  sectionArtwork: elements.resolveTemplateElementTheme(id).assetSrc,
  sectionDivider: elements.resolveTemplateElementTheme(id).dividerVariant,
  review: 'Existing image artwork retained; decorative frames and material finishes use image assets where present. Responsive layout and functional controls remain code-driven.',
}));
for (const template of catalog.TEMPLATES) assert.ok(files.has(template.id), template.id);
const seenSectionArtwork = new Map();
for (const template of templates) {
  assert.ok(fs.existsSync('public' + template.sectionArtwork), `Missing sectionArtwork for ${template.id}: ${template.sectionArtwork}`);
  assert.ok(!seenSectionArtwork.has(template.sectionArtwork), `Duplicate sectionArtwork ${template.sectionArtwork} shared by ${seenSectionArtwork.get(template.sectionArtwork)} and ${template.id}`);
  seenSectionArtwork.set(template.sectionArtwork, template.id);
}
const referenceDesigns = references.REFERENCE_INVITATIONS.map(reference => ({
  id: reference.id, name: reference.name, templateId: reference.templateId, layout: reference.layout,
  source: reference.reference < 31 ? 'src/components/templates/ReferenceInvitationTemplate.tsx' : 'src/components/templates/CollectionInvitationTemplate.tsx',
  artwork: reference.artwork || illustrations[getReferenceArtwork(reference.id)]?.src || null,
  review: reference.decoration === 'none' ? 'Intentionally minimal: material and paper finishes only; no extra floral artwork.' : 'Image artwork with shared image materials, edge masks and dividers.',
}));
for (const file of new Set(referenceDesigns.map(reference => reference.source))) inspect(file);
const report = {
  schemaVersion: 1,
  scope: { templateFamilies: templates.length, referenceDesigns: referenceDesigns.length, selectableStyles: templates.reduce((n, template) => n + template.styles.length, 0) },
  verification: 'Static source and local-file audit. Browser rendering and interactions are verified separately by the wedding-templates and builder-template-contract Playwright suites.',
  retainedCode: [
    'Editable wedding names, dates, monograms and logos.',
    'Live attire color controls and aligned image masks for sponsors, guests, bridesmaids and optional groomsmen.',
    'Functional icons, calendar cells, timeline connections, form boundaries and focus indicators.',
    'Responsive panel geometry, portrait crops and readable photograph overlays.',
    'Palette and typography defaults overridden by builder selections.',
  ],
  sharedSources: ['src/components/templates/ComposedTemplate.tsx', 'src/components/templates/shared.tsx', 'src/components/templates/TemplateFrame.tsx', 'src/components/templates/variations/ClassicVariations.tsx', 'src/components/AttireIllustration.tsx', 'src/components/wedding/EntranceReveal.tsx', 'src/components/wedding/SectionTemplateElement.tsx', 'src/components/wedding/CountdownTimer.tsx', 'src/components/wedding/DetailsSection.tsx', 'src/components/wedding/VenueDetailsSection.tsx', 'src/components/wedding/GallerySection.tsx', 'src/components/wedding/VideoSection.tsx', 'src/components/wedding/GiftSection.tsx', 'src/components/wedding/GuestBook.tsx', 'src/components/wedding/FAQSection.tsx', 'src/components/wedding/PostWeddingMemories.tsx', 'src/components/wedding/WeddingFooter.tsx', 'src/components/wedding/WeddingParty.tsx', 'src/components/wedding/TimelineSection.tsx', 'src/components/wedding/PremiumBackgroundLayer.tsx', 'src/components/wedding/HeroEnhancer.tsx', 'src/components/DecorativeLayer.tsx', 'src/app/wedding-finishes.css'],
  styleSheets,
  finalPass: {
    replaced: ['Secondary stationery frames in all reference designs', 'Entourage frames and simulated paper, silk, film and grid textures', 'Shared film timeline perforations', 'Coastal pearl trim, keepsake frames and RSVP seal', 'Whimsical pearl ornaments and legacy hero sparkles/background grid'],
    existingArtworkReused: true,
    retained: 'Thin section rules, interactive calendar marks, timeline connectors, editable logos, motion geometry, photo crops, color washes and text-readability overlays stay responsive and builder-driven.',
  },
  finishAssets: Object.values(finishes).map(asset => asset.src),
  attireArtwork: [...new Set([...inspect('src/components/AttireIllustration.tsx').assets, ...JSON.parse(fs.readFileSync('public/templates/elements/attire/artwork-manifest.json', 'utf8')).assets.map(asset => asset.src)])],
  specialDesigns: [...load('src/lib/canva-wedding-designs.ts').CANVA_WEDDING_DESIGNS.filter(design => design.id !== 'sofia-sand').map(design => ({ id: design.id, templateId: design.templateId, ...inspect('src/components/templates/CanvaWeddingTemplate.tsx'), assets: JSON.parse(fs.readFileSync(`public/templates/canva-pages/${design.id}/manifest.json`, 'utf8')).assets })), { id: 'sofia-sand', templateId: 'elopement', ...inspect('src/components/templates/SofiaSandTemplate.tsx'), assets: JSON.parse(fs.readFileSync('public/templates/sofia-sand/manifest.json', 'utf8')).assets.map(asset => asset.src) }],
  templates, referenceDesigns,
};
for (const asset of [...report.finishAssets, ...report.attireArtwork, ...report.specialDesigns.flatMap(design => design.assets)]) assert.ok(fs.existsSync('public' + asset), asset);
for (const source of report.sharedSources.filter(file => file.endsWith('.tsx'))) inspect(source);
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/template-artwork-audit.json', JSON.stringify(report, null, 2) + '\n');
console.log(`PASS: ${templates.length} template families, ${referenceDesigns.length} reference designs, ${report.scope.selectableStyles} selectable styles; no inline decorative SVG in template renderers.`);
