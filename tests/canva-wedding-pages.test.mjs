import { cinematicRegistry } from './helpers/cinematic-registry.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports = {}) {
    const loaded = { exports: {} };
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: loaded, exports: loaded.exports, require: name => { assert.ok(name in imports, name); return imports[name]; } });
    return loaded.exports;
}
const collection = load('src/lib/canva-wedding-designs.ts', { './cinematic-invitations': cinematicRegistry });
const catalog = load('src/lib/template-catalog.ts', { './cinematic-invitations': cinematicRegistry, './canva-wedding-designs': collection, './reference-invitations': load('src/lib/reference-invitations.ts'), './theme-engine': load('src/lib/theme-engine.ts') });
const selection = load('src/lib/builder-design-selection.ts');
const scenes = load('src/lib/canva-scene.ts');
const dressCode = load('src/lib/dress-code.ts');
const venueContent = load('src/lib/wedding-venues.ts', { './url-safety': load('src/lib/url-safety.ts') });
const invitationContent = load('src/lib/invitation-content.ts', { './invitation-content-contracts.json': { default: JSON.parse(fs.readFileSync('src/lib/invitation-content-contracts.json', 'utf8')) } });
const reference = load('src/lib/canva-reference-content.ts', { './invitation-content': invitationContent, './dress-code': dressCode, './wedding-venues': venueContent });

test('all 70 collection designs are distinct saved styles within existing template families', () => {
    assert.equal(collection.CANVA_WEDDING_DESIGNS.length, 70);
    assert.equal(new Set(collection.CANVA_WEDDING_DESIGNS.map(d => d.id)).size, 70);
    assert.equal(catalog.TEMPLATES.length, 60);
    for (const design of collection.CANVA_WEDDING_DESIGNS) {
        assert.ok(fs.existsSync(`public${design.preview}`), `${design.id}: catalog preview`);
        assert.ok(catalog.isTemplateStyleAvailable(design.templateId, design.id));
        assert.equal(collection.getCanvaWeddingDesign({ template: design.templateId, template_style: design.id }).id, design.id);
        assert.equal(collection.getCanvaWeddingDesign({ template: 'classic', template_style: design.id }), undefined);
        const previous = { brideName: 'Avery', story: 'Our saved story', motifColor: '#123456', fontStyle: 'Modern', sectionTitleFontStyle: 'editorial-serif', designCustomization: selection.PRESERVED_DESIGN };
        const next = selection.selectBuilderReference(previous, design);
        for (const key of ['brideName', 'story', 'motifColor', 'fontStyle', 'sectionTitleFontStyle']) assert.equal(next[key], previous[key]);
        assert.equal(next.template, design.templateId); assert.equal(next.templateStyle, design.id);
    }
});

test('responsive design definitions have local artwork, safe masks and dynamic wedding fields', () => {
    const checked = new Set();
    for (const design of collection.CANVA_WEDDING_DESIGNS.filter(d => d.id !== 'sofia-sand')) {
        const base = `public/templates/canva-pages/${design.id}`;
        const scene = JSON.parse(fs.readFileSync(`${base}/layout.json`, 'utf8'));
        const manifest = JSON.parse(fs.readFileSync(`${base}/manifest.json`, 'utf8'));
        assert.equal(scene.id, design.id);
        assert.ok(fs.existsSync(`public${scene.fonts}`));
        for (const variant of ['desktop', 'mobile']) {
            const pages = scene.variants[variant];
            assert.ok(pages.some(p => p.view === 'invitation'));
            assert.ok(pages.some(p => p.view === 'story'));
            const fields = [];
            for (const page of pages) for (const region of page.sections) {
                assert.ok(region.width > 0 && region.height > 0);
                for (const layer of region.layers) {
                    for (const key of ['x', 'y', 'w', 'h']) assert.ok(Number.isFinite(layer[key]), `${design.id}:${key}`);
                    if (layer.binding) fields.push(layer.binding);
                    assert.ok(!layer.href || /^#(?:envelope|invitation|story|(?:page-)?details|(?:page-)?rsvp|gift|travel|gallery|faq|stay|venue|music|casa-page-[012456]|reference-[\w-]+)$/.test(layer.href));
                    assert.doesNotMatch(layer.text || '', /Amanda|Robert|St\. Augustine|Villa Aurelia|WEDDING2027|2026|2027/i);
                    for (const src of [layer.src, layer.maskSrc].filter(Boolean)) {
                        assert.ok(src.startsWith('/templates/canva-pages/'));
                        assert.ok(fs.existsSync(`public${src}`), src);
                        if (src.endsWith('.svg') && !checked.has(src)) { assert.doesNotMatch(fs.readFileSync(`public${src}`, 'utf8'), /<script|foreignObject|javascript:|(?:href|src)=["'](?:https?:|data:text)/i); checked.add(src); }
                    }
                }
            }
            assert.ok(fields.some(field => ['names', 'firstNames', 'bride', 'brideFirst'].includes(field)), design.id);
            assert.ok(fields.some(field => ['date', 'dateCompact', 'dateNumeric', 'dateShort', 'dateVenue', 'day'].includes(field)), design.id);
        }
        for (const src of manifest.assets) assert.ok(fs.existsSync(`public${src}`), src);
    }
});

test('measured reference layouts retain distinct artwork and editable source content', () => {
    let checked = 0;
    for (const design of collection.CANVA_WEDDING_DESIGNS.filter(d => d.id !== 'sofia-sand')) {
        const scene = JSON.parse(fs.readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
        if (scene.presentation !== 'reference') continue;
        checked += 1;
        const manifest = JSON.parse(fs.readFileSync(`public/templates/canva-pages/${design.id}/manifest.json`, 'utf8'));
        assert.ok(manifest.panelAssets.length > 0 || manifest.assets.length > 0, `${design.id}: source artwork`);
        for (const panel of manifest.panelAssets) assert.ok(fs.existsSync(`public${panel}`), panel);
        const anchors = new Set();
        for (const page of scene.variants.desktop) for (const region of page.sections) {
            if (region.anchor) { assert.ok(!anchors.has(region.anchor), design.id); anchors.add(region.anchor); }
            for (const layer of region.layers) {
                assert.doesNotMatch(layer.text || '', /\bNick\b|\bKelly\b|\bJoey\b|\bMickey\b|Amsterdam|123455678|put the address here/i, design.id);
                if (design.id === 'yellow-floral-envelope') assert.doesNotMatch(layer.text || '', /^[FA]$/, 'Fan monogram uses the saved initials');
                if (layer.content?.range) {
                    assert.ok(layer.content.range[0] >= 0 && layer.content.range[1] <= 1);
                    assert.ok(layer.content.range[1] > layer.content.range[0]);
                }
            }
        }
        assert.ok(scene.variants.desktop.some(page => page.view === 'invitation'));
        for (const variant of ['desktop', 'mobile']) {
            const opening = scene.variants[variant].find(page => page.view === 'invitation').sections[design.id === 'casa-amor' ? 1 : 0];
            assert.ok(opening.layers.some(layer => ['brideFirst', 'groomFirst', 'firstNames', 'names'].includes(layer.binding) || (['bride', 'brideAmpSuffix'].includes(layer.binding) && opening.layers.some(other => other.binding === 'groom'))), `${design.id}: opening names`);
        }
        assert.ok(fs.readFileSync(`public${scene.fonts}`, 'utf8').includes('@font-face'));
    }
    assert.equal(checked, 34);
});

test('reference copy uses saved story, itinerary, contact and attire without exposing notification email', () => {
    const wedding = { story: 'One two three four five six', program_timeline: '4:30 PM - Ceremony\n6:00 PM - Dinner', contact_person: 'Our coordinator', couple_email: 'private@example.test', venue_name: 'Our estate', venue_address: '123 Lane, Kyoto, Japan', wedding_time: '4:30 PM', dress_code: 'Black tie||Navy, silver', faq_items: JSON.stringify([{ question: 'Parking', answer: 'Use the north gate.' }]) };
    const text = (field, range) => reference.referenceContent({ content: { field, ...(range ? { range } : {}) } }, wedding);
    assert.equal(text('story', [0, .5]), 'One two three');
    assert.equal(text('story', [.5, 1]), 'four five six');
    assert.equal(text('program.1.inline'), '6:00 PM — Dinner');
    assert.equal(text('program.0.combined'), '4:30 PM\nCeremony');
    assert.equal(text('program.5.event'), '');
    assert.equal(text('contact'), 'Our coordinator');
    assert.equal(text('dressCode'), 'Black tie');
    const structuredDressCode = dressCode.serializeDressCodeValue({ sponsors: { attire: 'Formal', color: '#111111' }, guests: { attire: 'Garden cocktail attire', color: '#445544' } });
    assert.equal(reference.referenceContent({ content: { field: 'dressCode' } }, { ...wedding, dress_code: structuredDressCode }), 'Garden cocktail attire');
    assert.equal(text('travel.car'), 'Use the north gate.');
    assert.equal(text('address.ceremony.rest'), 'Kyoto, Japan');
    assert.doesNotMatch(text('reply'), /private@example/);
    assert.equal(reference.referenceContent({ content: { field: 'reply' } }, { ...wedding, is_thank_you_mode: true, thank_you_message: 'We loved celebrating with you.' }), 'We loved celebrating with you.');
});

test('Purple and Green retains its transparent flower-shaped photo mask', async () => {
    const sharp = (await import('sharp')).default;
    const scene = JSON.parse(fs.readFileSync('public/templates/canva-pages/lavender-sage-floral/layout.json', 'utf8'));
    for (const variant of ['desktop', 'mobile']) {
        const photo = scene.variants[variant].find(page => page.view === 'invitation').sections.flatMap(region => region.layers).find(layer => layer.photo === 0);
        assert.ok(photo.maskSrc);
        const image = sharp(`public${photo.maskSrc}`);
        assert.equal((await image.metadata()).hasAlpha, true);
        const alpha = (await image.stats()).channels.at(-1);
        assert.equal(alpha.min, 0);
        assert.equal(alpha.max, 255);
        assert.ok(alpha.mean < 240, 'the flower cutout must retain transparent corners');
    }
});

test('every reference portrait remains an editable wedding photo', () => {
    // Content hashes of the eight original sample portraits, before substitution.
    const samplePortraits = new Set([
        'c21152ae516fc183fc33d521.webp', '2cf64aa1073401f79c7d89d0.webp',
        'a820715bd9088361449cb57c.webp', '2546a461503e07db0a8c975b.webp',
        'e2f0bf7a2377d72bd1e5e583.webp', 'dca1ca1614f1bec8e70b25c9.webp',
        '16a2b113751d8afbd0a40d47.webp', 'a246c30a3cb761d51bc2695d.webp',
    ]);
    for (const design of collection.CANVA_WEDDING_DESIGNS.filter(design => design.id !== 'sofia-sand')) {
        const scene = JSON.parse(fs.readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
        if (scene.presentation !== 'reference') continue;
        for (const variant of ['desktop', 'mobile']) for (const page of scene.variants[variant]) {
            for (const layer of page.sections.flatMap(region => region.layers)) {
                assert.ok(!samplePortraits.has(layer.src?.split('/').at(-1)), `${design.id}: original sample portrait`);
            }
            const portraits = page.sections.flatMap(region => region.layers).filter(layer => layer.photo !== undefined);
            for (const portrait of portraits) assert.equal(portrait.src, undefined);
        }
    }
});

test('page routing and custom presentation remain isolated from older styles', () => {
    for (const section of ['bio', 'gallery', 'video']) assert.equal(scenes.canvaViewForHash(`#${section}`, 'envelope'), 'story');
    for (const section of ['details', 'attire', 'timeline', 'travel']) assert.equal(scenes.canvaViewForHash(`#${section}`, 'envelope'), 'details');
    assert.equal(scenes.canvaViewForHash('#rsvp', 'envelope'), 'rsvp');
    assert.equal(scenes.canvaViewForHash('', 'envelope'), 'envelope');
    assert.deepEqual(Object.keys(collection.getCanvaWeddingPageStyle({ template: 'classic', template_style: 'default' })), []);
    const custom = collection.getCanvaWeddingPageStyle({ template: 'garden', template_style: 'azzurra', background_style: 'white' });
    assert.equal(custom['--builder-paper'], '#ffffff');
});

test('motion preserves artwork transparency, clipped rotations and explicit choreography', () => {
    const region = { kind: 'scene', width: 1440, height: 900 };
    const layer = { kind: 'image', x: 0, y: 0, w: 1440, h: 900, rotate: -7, opacity: .24 };
    const motion = scenes.resolveCanvaLayerMotion(layer, region, 'invitation', 0);
    assert.equal(motion.keyframes.at(-1).opacity, .24);
    assert.match(motion.keyframes.at(-1).transform, /rotate\(-7deg\)/);
    const clipped = scenes.resolveCanvaLayerMotion({ ...layer, photo: 0, clip: { x: 0, y: 0, w: 200, h: 300 } }, region, 'story', 1);
    assert.doesNotMatch(clipped.keyframes.at(-1).transform, /rotate/);
    assert.equal(clipped.keyframes.at(-1).opacity, .24);
    const framed = scenes.resolveCanvaLayerMotion({ ...layer, clip: { x: 0, y: 0, w: 200, h: 300, rotate: 4, flipY: true } }, region, 'story', 1);
    assert.match(framed.keyframes.at(-1).transform, /rotate\(4deg\).*scaleY\(-1\)/);
    assert.doesNotMatch(framed.keyframes.at(-1).transform, /rotate\(-7deg\)/);
    const mirrored = scenes.resolveCanvaLayerMotion({ ...layer, flipY: true }, region, 'invitation', 0);
    assert.match(mirrored.keyframes.at(-1).transform, /rotate\(-7deg\).*scaleY\(-1\)/);
    const authored = { duration: 500, delay: 20, keyframes: [{ opacity: 0 }, { opacity: .3 }] };
    assert.equal(scenes.resolveCanvaLayerMotion({ ...layer, motion: authored }, region, 'invitation', 0), authored);
    for (const design of collection.CANVA_WEDDING_DESIGNS.filter(d => d.id !== 'sofia-sand')) {
        const scene = JSON.parse(fs.readFileSync(`public/templates/canva-pages/${design.id}/layout.json`, 'utf8'));
        for (const pages of Object.values(scene.variants)) for (const page of pages) for (const region of page.sections) {
            if (region.kind !== 'scene') continue;
            for (const [index, layer] of region.layers.entries()) {
                const motion = scenes.resolveCanvaLayerMotion(layer, region, page.view, index);
                if (['rsvp', 'map', 'countdown'].includes(layer.kind)) {
                    assert.equal(motion, undefined, `${design.id}: guest tools stay steady`);
                    continue;
                }
                assert.ok(motion.duration > 0 && motion.duration <= 1000, design.id);
                assert.ok(motion.delay <= 440, design.id);
                assert.equal(motion.keyframes.at(-1).opacity, layer.opacity ?? 1, design.id);
            }
        }
    }
});
