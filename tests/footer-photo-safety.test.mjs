import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const loaded = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/invitation-content.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
  module: loaded, exports: loaded.exports, require: () => ({ default: [] }),
});
const { getInvitationCouplePhoto } = loaded.exports;

test('personal photo slots use only saved couple, hero or gallery media and respect hidden photos', () => {
  assert.equal(getInvitationCouplePhoto({ couple_photo: ' own-couple ', hero_image: 'own-hero' }, ['own-gallery']), 'own-couple');
  assert.equal(getInvitationCouplePhoto({ couple_photo: ' ', hero_image: 'own-hero' }, ['own-gallery']), 'own-hero');
  assert.equal(getInvitationCouplePhoto({}, ['', 'own-gallery']), 'own-gallery');
  assert.equal(getInvitationCouplePhoto({}, []), undefined);
  assert.equal(getInvitationCouplePhoto({ couple_photo: 'own-couple', is_thank_you_mode: true, show_photos_in_thank_you_mode: false }, ['own-gallery']), undefined);
});

test('reference closing portraits are personal photo slots in every cached manifest variant', () => {
  for (const [slug, portraitClass] of [['ivory-seal', 'is-close-img'], ['rose-gate', 'rg-close-img']]) {
    const scene = JSON.parse(fs.readFileSync(`public/templates/cinematic/expanded/${slug}.json`, 'utf8'));
    let photos = 0;
    function walk(node) {
      if (!node || typeof node === 'string') return;
      if (node.className.split(/\s+/).includes(portraitClass)) { assert.equal(node.photo, 'couple'); photos++; }
      for (const child of node.children) walk(child);
    }
    for (const variant of Object.values(scene.variants)) for (const tree of Object.values(variant)) walk(tree);
    assert.equal(photos, 4, `${slug}: mobile and desktop, closed and opened`);
  }
});

test('Rose Gate floral closing ornaments remain decorative in every variant', () => {
  const scene = JSON.parse(fs.readFileSync('public/templates/cinematic/expanded/rose-gate.json', 'utf8'));
  let ornaments = 0;
  const flowerAssets = ['d48a506fd5e2dfba0bc3311f', '55d74263280ce1a5eef07035', '3dfcdc7dbe581ac865298bd0'];
  function walk(node, section = '') {
    if (!node || typeof node === 'string') return;
    section = node.section || section;
    if (section === 'closing' && flowerAssets.some(asset => node.attrs.src?.includes(asset))) { assert.equal(node.photo, undefined); ornaments++; }
    for (const child of node.children) walk(child, section);
  }
  for (const variant of Object.values(scene.variants)) for (const tree of Object.values(variant)) walk(tree);
  assert.equal(ornaments, 12);
});
