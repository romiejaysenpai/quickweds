import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deduplicateCanvaLayers, canvaTextContent, isCanvaWeddingPhoto, canvaWeddingPhotoGeometry } from '../scripts/import-pixaro-canva.mjs';

const designs = JSON.parse(fs.readFileSync('src/lib/pixaro-canva-designs.json', 'utf8'));
const scene = id => JSON.parse(fs.readFileSync(`public/templates/canva-pages/${id}/layout.json`, 'utf8'));
const opaque = layer => (layer.opacity ?? 1) > 0 && layer.color !== 'transparent'
    && !/^rgba\([^)]*,\s*0(?:\.0+)?\s*\)$/i.test(layer.color || '');

test('Canva effect deduplication retains the visible glyph fill in either source order', () => {
    const effect = { kind: 'text', text: 'ON SATURDAY, 22 MAY 2027', x: 528.699, y: 202.235, w: 385.985, h: 11.297, font: 'Source serif', fontSize: 11.297, weight: '700', color: 'rgba(0, 0, 0, 0)' };
    const fill = { ...effect, color: 'rgb(20, 37, 79)' };
    const art = { kind: 'image', source: 'art.webp', x: 0, y: 0, w: 1440, h: 900 };
    for (const copies of [[effect, fill], [fill, effect]]) {
        const input = [copies[0], art, copies[1]];
        assert.deepEqual(deduplicateCanvaLayers(input), [fill, art], 'one visible text slot keeps original stacking position');
        assert.equal(input.length, 3, 'source capture is not mutated');
    }
    const distinctStyle = { ...fill, weight: '400' };
    assert.equal(deduplicateCanvaLayers([fill, distinctStyle]).length, 2, 'distinct authored type styles remain separate');
});

test('source emails and monograms map to saved contact and initials before sample names', () => {
    const context = { view: 'invitation', sectionIndex: 2 };
    assert.deepEqual(canvaTextContent('charlotteandoliver@gmail.com', ['Charlotte', 'Oliver'], context), { content: { field: 'contact' } });
    assert.deepEqual(canvaTextContent('AM', ['Amelia', 'Matteo'], { view: 'envelope', sectionIndex: 0 }), { binding: 'initials' });
    assert.deepEqual(canvaTextContent('O', ['Amelia', 'Matteo'], { ...context, initialIndex: 0 }), { binding: 'initialOne' });
    assert.deepEqual(canvaTextContent('J', ['Amelia', 'Matteo'], { ...context, initialIndex: 1 }), { binding: 'initialTwo' });
});

test('captured PNG wedding photographs are dynamic while decorative PNGs remain artwork', () => {
    const context = { view: 'invitation', sectionIndex: 2 };
    assert.equal(isCanvaWeddingPhoto('https://example.test/_assets/media/26ab781c488c19fa9ec85a20500efaea.png', context), true);
    assert.equal(isCanvaWeddingPhoto('https://example.test/_assets/media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png', context), false);
    assert.equal(isCanvaWeddingPhoto('https://example.test/_assets/media/26ab781c488c19fa9ec85a20500efaea.png', { ...context, view: 'envelope' }), false);
});

test('closing photo mapping removes source-image orientation and crop corrections', () => {
    const source = { source: 'https://example.test/_assets/media/26ab781c488c19fa9ec85a20500efaea.png', x: 165.556, y: -225.003, w: 1111.391, h: 1443.243, rotate: 90, flipY: true, clip: { x: 0, y: 0, w: 1442.412, h: 801.454, radius: '0px' } };
    assert.deepEqual(canvaWeddingPhotoGeometry(source, { view: 'invitation', sectionIndex: 2 }), { x: 0, y: 0, w: 1442.412, h: 801.454, rotate: 0, flipY: false });
    assert.deepEqual(canvaWeddingPhotoGeometry(source, { view: 'invitation', sectionIndex: 0 }), {}, 'opening portrait composition is preserved');
    assert.deepEqual(canvaWeddingPhotoGeometry({ ...source, source: 'decorative.png' }, { view: 'invitation', sectionIndex: 2 }), {}, 'decorative artwork keeps its authored transforms');
});

test('all twelve Save the Dates have visible text, saved contact and editable closing photographs on desktop and mobile', () => {
    assert.equal(designs.length, 12);
    for (const design of designs) for (const variant of ['desktop', 'mobile']) {
        const pages = scene(design.id).variants[variant];
        for (const page of pages) for (const region of page.sections) for (const layer of region.layers) {
            if (layer.kind === 'text') assert.ok(opaque(layer), `${design.id}:${variant}:${region.id}:${layer.binding || layer.text || layer.content?.field}: visible fill`);
            assert.doesNotMatch(layer.text || '', /@/, `${design.id}: sample contact is removed`);
        }
        const invitation = pages.find(page => page.view === 'invitation');
        const closing = invitation.sections.at(-1);
        assert.equal(closing.layers.filter(layer => layer.content?.field === 'contact').length, 1, `${design.id}:${variant}: saved contact`);
        assert.equal(closing.layers.filter(layer => layer.photo === 0 && !layer.src).length, 1, `${design.id}:${variant}: saved closing photo`);
        const photo = closing.layers.find(layer => layer.photo === 0);
        assert.equal(photo.rotate, 0, `${design.id}:${variant}: uploaded photo stays upright`);
        assert.equal(photo.flipY, false, `${design.id}:${variant}: uploaded photo stays unflipped`);
        for (const key of ['x', 'y', 'w', 'h']) assert.equal(photo[key], photo.clip[key], `${design.id}:${variant}: uploaded photo fills the closing frame`);
        const envelope = pages.find(page => page.view === 'envelope').sections.flatMap(region => region.layers);
        if (design.family === 'rose-and-sage') {
            assert.equal(envelope.filter(layer => layer.binding === 'initials').length, 1, 'authored overlay uses the saved monogram');
            assert.ok(!envelope.some(layer => ['initialOne', 'initialTwo'].includes(layer.binding)), 'covered obsolete monogram passes are removed');
            assert.ok(!envelope.some(layer => layer.text === 'AM'));
        } else if (envelope.some(layer => layer.binding === 'initialOne')) {
            assert.equal(envelope.filter(layer => layer.binding === 'initialOne').length, 1);
            assert.equal(envelope.filter(layer => layer.binding === 'initialTwo').length, 1);
        }
    }
});

test('Mocha renders one visible canonical date, time and venue slot without enlarged effect copies', () => {
    for (const variant of ['desktop', 'mobile']) {
        const region = scene('mocha-mousse').variants[variant].find(page => page.view === 'invitation').sections.find(region => region.id === 'reference-PBnVwKBzJxQZpBf8');
        for (const binding of ['time', 'venue', 'destination', 'day', 'month', 'year']) {
            const layers = region.layers.filter(layer => layer.binding === binding);
            assert.equal(layers.length, 1, `${variant}:${binding}: no duplicated glow/effect text`);
            assert.ok(opaque(layers[0]), `${variant}:${binding}: visible canonical fill`);
            assert.ok(layers[0].h <= 53, `${variant}:${binding}: source glyph box rather than enlarged effect box`);
            const rgb = layers[0].color.match(/\d+/g).map(Number);
            assert.ok(Math.min(...rgb) > 220, 'light ink contrasts with the dark cover artwork');
            assert.ok(Math.max(...rgb) - Math.min(...rgb) <= 25, 'neutral light ink survives custom motif color substitution');
        }
    }
});
