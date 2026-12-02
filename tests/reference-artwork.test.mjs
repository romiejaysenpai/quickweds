import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';

function load(file, imports = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const loaded = { exports: {} };
  vm.runInNewContext(code, { module: loaded, exports: loaded.exports, require: name => {
    assert.ok(Object.hasOwn(imports, name), `unexpected dependency ${name}`);
    return imports[name];
  } });
  return loaded.exports;
}

const { REFERENCE_INVITATIONS } = load('src/lib/reference-invitations.ts');
const { REFERENCE_ARTWORK, getReferenceArtwork } = load('src/lib/reference-artwork.ts');
const accents = load('src/lib/decorative-assets.ts');
const { TEMPLATE_ILLUSTRATIONS } = load('src/lib/template-illustrations.ts', { '@/lib/decorative-assets': accents });

test('all illustrated references have artwork while intentionally minimal designs remain clean', () => {
  assert.equal(Object.keys(REFERENCE_ARTWORK).length, 46);
  assert.equal(REFERENCE_INVITATIONS.filter(item => item.artwork).length, 10);
  assert.equal(REFERENCE_INVITATIONS.filter(item => item.decoration === 'none').length, 6);
  for (const reference of REFERENCE_INVITATIONS) {
    const selected = getReferenceArtwork(reference.id);
    if (reference.artwork || reference.decoration === 'none') assert.equal(selected, undefined, reference.id);
    else assert.ok(TEMPLATE_ILLUSTRATIONS[selected], reference.id);
  }
  for (const style of [undefined, '', 'unknown', '__proto__', 'constructor', 'toString']) {
    assert.equal(getReferenceArtwork(style), undefined);
  }
});

test('every selected illustration exists locally with the declared canvas dimensions', async () => {
  for (const asset of new Set(Object.values(REFERENCE_ARTWORK))) {
    const image = TEMPLATE_ILLUSTRATIONS[asset];
    assert.ok(image.src.startsWith('/templates/'), asset);
    const metadata = await sharp(`public${image.src}`).metadata();
    // Legacy accents intentionally reserve a wider layout canvas around square images.
    if (image.src.includes('/references/')) {
      assert.equal(metadata.width, image.width, asset);
      assert.equal(metadata.height, image.height, asset);
      assert.equal(metadata.hasAlpha, true, asset);
      const { data, info } = await sharp(`public${image.src}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (const pixel of [0, info.width - 1, (info.height - 1) * info.width, info.width * info.height - 1]) {
        assert.equal(data[pixel * info.channels + 3], 0, `${asset} has a transparent corner`);
      }
    }
  }
});
