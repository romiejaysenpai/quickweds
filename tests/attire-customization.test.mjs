import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';

function load(file) {
    const loaded = { exports: {} };
    const require = name => load(path.resolve(path.dirname(file), `${name}.ts`));
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: loaded, exports: loaded.exports, require, URL });
    return loaded.exports;
}
const { parseDressCodeValue, serializeDressCodeValue, safeAttireReference } = load('src/lib/dress-code.ts');
const { parseDecorationSettings, serializeDecorationSettings } = load('src/lib/decoration-settings.ts');
const { ATTIRE_COLOR_REGIONS } = load('src/lib/attire-color-regions.ts');

test('artwork style, per-person colors and published reference survive a save and reload', () => {
    const preference = { attire: 'Barong & Filipiniana', color: '#657A54', artwork: { style: 'filipino', dressColors: ['#657A54', '#A65572', '#6B8EAA'], suitColors: ['#F1E7D1', '#D8C5A6', '#FFFFFF'], referenceImage: 'https://example.test/fabric.webp', referenceCaption: 'Ivory embroidery' } };
    const saved = serializeDressCodeValue({ sponsors: preference, guests: preference, bridesmaids: preference, groomsmen: preference });
    for (const group of Object.values(parseDressCodeValue(saved))) {
        assert.equal(group.artwork.style, 'filipino');
        assert.equal(group.artwork.dressColors[2], '#6B8EAA');
        assert.equal(group.artwork.suitColors[1], '#D8C5A6');
        assert.equal(group.artwork.referenceImage, 'https://example.test/fabric.webp');
        assert.equal(group.artwork.referenceCaption, 'Ivory embroidery');
    }
});

test('preview blob references never leak into normal saved settings and unsafe URLs are omitted', () => {
    const preference = { attire: 'Formal', color: '#657A54', artwork: { referenceImage: 'blob:https://example.test/preview' } };
    const settings = { sponsors: preference, guests: preference };
    assert.equal(parseDressCodeValue(serializeDressCodeValue(settings)).guests.artwork.referenceImage, undefined);
    assert.equal(parseDressCodeValue(serializeDressCodeValue(settings, { allowLocalReferences: true })).guests.artwork.referenceImage, preference.artwork.referenceImage);
    for (const url of ['javascript:alert(1)', 'data:image/svg+xml,test', '//example.test/a', '/\\example.test/a', 'http://example.test/a']) assert.equal(safeAttireReference(url), undefined);
    assert.equal(safeAttireReference('/templates/reference.webp'), '/templates/reference.webp');
});

test('old accent values round-trip, controls clamp, and reset retains plain legacy format', () => {
    for (const accent of ['none', 'clean', 'sakura', 'olive']) assert.equal(serializeDecorationSettings(parseDecorationSettings(accent)), accent);
    assert.equal(parseDecorationSettings('floral').accent, 'sakura');
    const result = parseDecorationSettings(serializeDecorationSettings({ accent: 'olive', size: 135, opacity: 35, placement: 'bottom-left' }));
    assert.equal(result.size, 135); assert.equal(result.opacity, 35); assert.equal(result.placement, 'bottom-left');
    const invalid = parseDecorationSettings('{"accent":"unknown","size":999,"opacity":-2,"placement":"outside"}');
    assert.equal(invalid.size, 140); assert.equal(invalid.opacity, 0); assert.equal(invalid.accent, 'none'); assert.equal(invalid.placement, 'template');
    assert.equal(parseDecorationSettings('{broken').size, 100);
});

test('new outfit sheets and measured regions are aligned, transparent, bounded WebP exports', async () => {
    const manifest = JSON.parse(fs.readFileSync('public/templates/elements/attire/artwork-manifest.json', 'utf8'));
    assert.equal(manifest.assets.length, 12);
    assert.ok(manifest.assets.reduce((sum, asset) => sum + asset.bytes, 0) < 1_200_000);
    for (const asset of manifest.assets) {
        const file = `public${asset.src}`;
        const meta = await sharp(file).metadata();
        assert.equal(meta.width, 960); assert.equal(meta.height, 480); assert.equal(meta.hasAlpha, true); assert.equal(fs.statSync(file).size, asset.bytes);
        if (!asset.src.includes('-mask-')) continue;
        const regions = ATTIRE_COLOR_REGIONS[asset.src];
        assert.ok(regions.length === 4 || regions.length === 7);
        assert.equal(regions[0], 0); assert.equal(regions.at(-1), 1);
        regions.forEach((value, i) => { if (i) assert.ok(value > regions[i - 1]); });
        const mask = await sharp(file).ensureAlpha().raw().toBuffer();
        const base = await sharp(`public${asset.src.replace(/-(?:dress|suit)-mask-/, '-base-')}`).ensureAlpha().raw().toBuffer();
        let count = 0, outside = 0;
        for (let i = 3; i < mask.length; i += 4) { if (mask[i] > 32) count++; if (mask[i] > base[i] + 20) outside++; }
        assert.ok(count > 8_000, asset.src); assert.ok(outside < 60, `${asset.src}: ${outside} outside pixels`);
    }
});
