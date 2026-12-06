import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import postcss from 'postcss';
import { cinematicRegistry } from './helpers/cinematic-registry.mjs';

const designs = JSON.parse(fs.readFileSync('src/lib/cinematic-world-designs.json'));
const media = JSON.parse(fs.readFileSync('src/lib/cinematic-world-media.json'));
const contracts = JSON.parse(fs.readFileSync('src/lib/invitation-content-contracts.json'));

test('cinematic browsing starts with Wisteria and ends with the twelve illustrated designs', () => {
  const registry = cinematicRegistry.CINEMATIC_INVITATIONS;
  assert.equal(registry[0].id, 'cinematic-wisteria');
  assert.deepEqual(Array.from(registry.slice(-designs.length), design => design.id), designs.map(design => design.id));
  assert.equal(new Set(registry.map(design => design.id)).size, registry.length);
});
const loadedModule = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/cinematic-worlds.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: loadedModule, exports: loadedModule.exports, require: () => ({ default: media }) });

test('the cinematic world collection includes exactly the twelve approved concepts', () => {
  assert.equal(designs.length, 12);
  assert.deepEqual(designs.map(row => row.slug).sort(), ['cloud-garden', 'petal-paper', 'enchanted-sketchbook', 'dune-and-moon', 'moonlit-rose', 'enchanted-forest', 'shadowbox-diorama', 'premiere-night', 'friendsgiving-table', 'wildflower-harvest', 'vineyard', 'winter-tale'].sort());
  for (const design of designs) {
    assert.ok(fs.existsSync(`public/templates/cinematic/previews/${design.slug}.webp`));
    assert.equal(cinematicRegistry.getCinematicInvitation({ template: design.templateId, template_style: design.id }).renderer, 'world');
    const contract = contracts.find(row => row.id === design.id);
    assert.ok(contract.sections.includes('rsvp') && contract.sections.includes('attire') && contract.sections.includes('venue'));
    assert.equal(contract.format, 'invitation');
  }
});

test('every cinematic film has its local opening, ambient loop and still-image fallback', () => {
  for (const design of designs) {
    const scene = loadedModule.exports.getCinematicWorld(design.slug);
    if (scene.kind === 'film') for (const key of ['opening', 'film', 'loop', 'hero']) {
      assert.ok(scene[key], `${design.slug}: ${key}`);
      assert.ok(fs.existsSync(`public${scene[key]}`), `${design.slug}: ${scene[key]}`);
    }
    if (scene.kind === 'stationery') assert.ok(fs.existsSync(`public${scene.hero}`));
  }
});

test('imported styles and media never depend on the source invitation hosts', () => {
  for (const design of designs) {
    for (const href of Object.values(media[design.slug])) assert.ok(fs.existsSync(`public${href}`));
    const css = postcss.parse(fs.readFileSync(`public/templates/cinematic/worlds/${design.slug}.css`, 'utf8'));
    css.walkDecls(declaration => {
      for (const match of declaration.value.matchAll(/url\(["']?([^)'"\s]+)/g)) {
        if (match[1].startsWith('data:')) continue;
        assert.ok(match[1].startsWith('/templates/cinematic/worlds/assets/'), `${design.slug}: ${match[1]}`);
        assert.ok(fs.existsSync(`public${match[1]}`));
      }
    });
  }
  const manifest = JSON.parse(fs.readFileSync('public/templates/cinematic/worlds/asset-manifest.json'));
  for (const asset of manifest.assets) {
    assert.ok(['image', 'video', 'font'].includes(asset.kind));
    assert.ok(!asset.source.includes('pexels.com') && !asset.source.includes('/brand/'));
  }
});
