import { cinematicRegistry } from './helpers/cinematic-registry.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports = {}) {
    const loaded = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
        module: loaded, exports: loaded.exports, require: name => { assert.ok(name in imports, name); return imports[name]; },
    });
    return loaded.exports;
}
const sofia = load('src/lib/sofia-sand.ts');
const references = load('src/lib/reference-invitations.ts');
const catalog = load('src/lib/template-catalog.ts', { './cinematic-invitations': cinematicRegistry, './canva-wedding-designs': load('src/lib/canva-wedding-designs.ts', { './cinematic-invitations': cinematicRegistry }), './reference-invitations': references, './theme-engine': load('src/lib/theme-engine.ts') });
const selection = load('src/lib/builder-design-selection.ts');

test('Sofia Sand is an additional saved Elopement style and does not replace existing styles', () => {
    const styles = catalog.getTemplateStyleVariants('elopement');
    for (const id of ['default', 'elopement_v2', 'elopement_v3', 'elopement_v4', 'elopement_v5', 'reference-06', 'sofia-sand']) assert.ok(styles.some(style => style.id === id), id);
    assert.equal(catalog.isTemplateStyleAvailable('elopement', 'sofia-sand'), true);
    assert.equal(catalog.isTemplateStyleAvailable('classic', 'sofia-sand'), false);
    assert.equal(catalog.getTemplateStyleLabel('sofia-sand'), sofia.SOFIA_SAND_PRESET.name);
    const previous = { brideName: 'Avery', motifColor: '#123456', fontStyle: 'Modern', sectionTitleFontStyle: 'editorial-serif', designCustomization: selection.PRESERVED_DESIGN };
    const saved = selection.selectBuilderReference(previous, sofia.SOFIA_SAND_PRESET);
    for (const key of ['brideName', 'motifColor', 'fontStyle', 'sectionTitleFontStyle']) assert.equal(saved[key], previous[key]);
    assert.equal(saved.templateStyle, 'sofia-sand');
});

test('original font defaults and custom theme choices resolve without affecting other templates', () => {
    const original = { template: 'elopement', template_style: 'sofia-sand', font_style: 'Calligraphy' };
    assert.equal(sofia.getSofiaSandPageStyle(original)['--builder-heading-font'], '"Sofia Script", cursive');
    const custom = sofia.getSofiaSandPageStyle({ ...original, font_style: 'Modern', section_title_font_style: 'modern-sans', background_style: 'white' });
    assert.equal(custom['--builder-paper'], '#ffffff');
    assert.equal(custom['--builder-heading-font'], undefined);
    assert.equal(custom['--builder-title-font'], undefined);
    assert.equal(Object.keys(sofia.getSofiaSandPageStyle({ ...original, template_style: 'default' })).length, 0);
    assert.equal(sofia.isSofiaSand({ template: 'classic', template_style: 'sofia-sand' }), false);
    for (const id of ['bio', 'gallery', 'video']) assert.equal(sofia.sofiaViewForSection(id), 'story');
    for (const id of ['rsvp', 'faq', 'attire', 'reception-venue']) assert.equal(sofia.sofiaViewForSection(id), 'details');
    assert.equal(sofia.sofiaViewForSection('unknown'), 'home');
    assert.equal(sofia.sofiaDestination({ venue_name: 'Garden House', venue_address: 'Kyoto, Japan' }).country, 'Japan');
});

test('reference artwork and fonts ship locally without embedded sample wedding data or active SVG content', () => {
    const manifest = JSON.parse(fs.readFileSync('public/templates/sofia-sand/manifest.json', 'utf8'));
    for (const asset of manifest.assets) {
        const file = `public${asset.src}`;
        assert.equal(fs.statSync(file).size, asset.bytes, asset.key);
        if (file.endsWith('.svg')) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /<script|foreignObject|javascript:|>[^<]*(?:Amanda|Robert)/i, asset.key);
    }
    const component = fs.readFileSync('src/components/templates/SofiaSandTemplate.tsx', 'utf8');
    assert.doesNotMatch(component, /Amanda|Robert|2027|<svg\b|data:image\//);
});
