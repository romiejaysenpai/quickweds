import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const assetRoot = new URL('../public/templates/cinematic/', import.meta.url);
test('cinematic artwork and video are complete local files with matching provenance hashes', () => {
  const manifest = JSON.parse(fs.readFileSync(new URL('assets.json', assetRoot), 'utf8'));
  assert.ok(manifest.some(asset => asset.local.endsWith('.mp4')));
  for (const asset of manifest) {
    const content = fs.readFileSync(new URL(asset.local.replace('/templates/cinematic/', ''), assetRoot));
    assert.equal(content.length, asset.bytes, asset.local);
    assert.equal(crypto.createHash('sha256').update(content).digest('hex'), asset.sha256, asset.local);
  }
});
test('presentation manifests contain no executable markup or remote media', () => {
  for (const slug of ['wisteria', 'amalfi', 'emerald-lace', 'emerald-lace-mobile']) {
    const tree = JSON.parse(fs.readFileSync(new URL(`${slug}.json`, assetRoot), 'utf8'));
    const visit = node => {
      if (typeof node === 'string') return;
      assert.ok(!['script', 'iframe', 'object', 'embed'].includes(node.tag));
      for (const [key, value] of Object.entries(node.attrs)) {
        assert.ok(!/^on/i.test(key));
        if (['src', 'poster'].includes(key)) assert.match(value, /^\/templates\/cinematic\/assets\//);
      }
      assert.ok(!JSON.stringify(node.style).includes('https://framerusercontent.com'));
      node.children.forEach(visit);
    };
    visit(tree);
  }
});
