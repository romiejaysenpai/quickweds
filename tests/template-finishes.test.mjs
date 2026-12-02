import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sharp from 'sharp';

const manifest = JSON.parse(fs.readFileSync('public/templates/elements/finishes/manifest.json', 'utf8'));
test('all new finish images have their declared dimensions and frames have empty centers', async () => {
  assert.equal(manifest.assets.length, 15);
  for (const asset of manifest.assets) {
    const file = 'public' + asset.src;
    const info = await sharp(file).metadata();
    assert.equal(info.width, asset.width, asset.asset);
    assert.equal(info.height, asset.height, asset.asset);
    assert.equal(fs.statSync(file).size, asset.bytes, asset.asset);
    if (asset.transparent) assert.equal(info.hasAlpha, true, asset.asset);
    if (['gildedFrame', 'decoFrame', 'inkFrame', 'tornSheet'].includes(asset.asset)) {
      const { data, info: raw } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alpha = data[(Math.floor(raw.height / 2) * raw.width + Math.floor(raw.width / 2)) * 4 + 3];
      if (asset.asset === 'tornSheet') assert.ok(alpha >= 250, 'paper masks preserve opaque content');
      else assert.equal(alpha, 0, `${asset.asset}: transparent center preserves wedding content`);
    }
  }
});

test('the complete template audit covers every renderer and records retained functional graphics', () => {
  const audit = JSON.parse(fs.readFileSync('docs/template-artwork-audit.json', 'utf8'));
  assert.equal(audit.templates.length, audit.scope.templateFamilies);
  assert.equal(audit.referenceDesigns.length, 62);
  assert.equal(new Set(audit.templates.map(template => template.id)).size, audit.templates.length);
  for (const template of audit.templates) {
    assert.ok(template.styles.length >= 5, template.id);
    assert.doesNotMatch(fs.readFileSync(template.source, 'utf8'), /<svg\b|data:image\/svg/i, template.id);
    for (const asset of template.assets) assert.ok(fs.existsSync('public' + asset), `${template.id}: ${asset}`);
  }
  assert.ok(audit.retainedCode.some(item => item.includes('focus indicators')));
});
