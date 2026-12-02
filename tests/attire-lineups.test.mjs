import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import sharp from 'sharp';

const loaded = { exports: {} };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/dress-code.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: loaded, exports: loaded.exports, URL });
const { parseDressCodeValue, serializeDressCodeValue } = loaded.exports;
const baseSettings = { guests: { attire: 'Garden formal', color: '#D16C78' }, sponsors: { attire: 'Formal', color: '#657A54' } };

test('legacy and existing dress-code records do not gain an optional groomsmen section', () => {
  for (const value of ['', 'Garden formal||#657A54', JSON.stringify({ v: 2, ...baseSettings }), JSON.stringify({ v: 3, ...baseSettings, bridesmaids: { attire: 'Silk gowns', color: '#8B5575' } })]) {
    const parsed = parseDressCodeValue(value);
    assert.equal(parsed.groomsmen, undefined);
    assert.equal(JSON.parse(serializeDressCodeValue(parsed)).groomsmen, undefined);
  }
});

test('groomsmen settings round-trip independently and normalize suit-only and invalid colors', () => {
  const value = serializeDressCodeValue({ ...baseSettings, groomsmen: { attire: 'Three-piece suits', suitColor: '#2D4D38', notes: 'White shirts and dark shoes' } });
  const parsed = parseDressCodeValue(value);
  assert.equal(parsed.guests.color, '#D16C78');
  assert.equal(parsed.groomsmen.color, '#2D4D38');
  assert.equal(parsed.groomsmen.suitColor, '#2D4D38');
  assert.equal(parsed.groomsmen.colors[0], '#2D4D38');
  assert.equal(parsed.groomsmen.notes, 'White shirts and dark shoes');
  const invalid = parseDressCodeValue(JSON.stringify({ ...baseSettings, groomsmen: { attire: 'Suit', color: 'red', suitColor: 'url(unsafe)' } }));
  assert.equal(invalid.groomsmen.suitColor, '#1D2330');
  assert.equal(parseDressCodeValue(JSON.stringify({ ...baseSettings, groomsmen: null })).groomsmen, undefined);
});

function dressCodeExpression(file) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression;
  const visit = node => {
    if (ts.isPropertyAssignment(node) && node.name.getText(source) === 'dress_code' && ts.isCallExpression(node.initializer) && node.initializer.expression.getText(source) === 'serializeDressCodeValue') expression = node.initializer.getText(source);
    ts.forEachChild(node, visit);
  };
  visit(source);
  assert.ok(expression, file);
  return new Function('formData', 'serializeDressCodeValue', 'attireReferenceUrls = {}', `return (${expression});`);
}

test('the actual builder save and live-preview expressions agree when groomsmen are enabled or disabled', () => {
  const save = dressCodeExpression('src/components/BuilderForm.tsx');
  const preview = dressCodeExpression('src/components/LivePreview.tsx');
  const formData = { dressCode: 'Garden formal', dressCodeColor: '#D16C78', sponsorDressCode: 'Formal', sponsorDressCodeColor: '#657A54', includeBridesmaidAttire: true, bridesmaidDressCode: 'Silk gowns', bridesmaidDressCodeColor: '#8B5575', groomsmenDressCode: 'Three-piece suits', groomsmenSuitColor: '#2D4D38', groomsmenDressCodeNotes: 'White shirts and dark shoes' };
  for (const includeGroomsmenAttire of [false, true]) {
    const input = { ...formData, includeGroomsmenAttire };
    const actual = save(input, serializeDressCodeValue);
    assert.equal(actual, preview(input, serializeDressCodeValue));
    const parsed = parseDressCodeValue(actual);
    assert.equal(Boolean(parsed.groomsmen), includeGroomsmenAttire);
    assert.equal(parsed.bridesmaids.attire, 'Silk gowns');
  }
});

test('lineup assets have matching dimensions and garment masks exclude the background and faces', async () => {
  const manifest = JSON.parse(fs.readFileSync('public/templates/elements/attire/lineups-manifest.json', 'utf8'));
  assert.equal(manifest.assets.length, 5);
  const raw = new Map();
  for (const asset of manifest.assets) {
    const file = 'public' + asset.src;
    const metadata = await sharp(file).metadata();
    assert.equal(metadata.width, 960);
    assert.equal(metadata.height, 480);
    assert.equal(metadata.hasAlpha, true);
    assert.equal(fs.statSync(file).size, asset.bytes);
    raw.set(asset.src, (await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data);
  }
  for (const asset of manifest.assets.filter(item => item.src.includes('-mask-'))) {
    const mask = raw.get(asset.src);
    const base = raw.get(asset.src.replace(/-(?:dress|suit)-mask-/, '-base-'));
    let painted = 0;
    let outside = 0;
    for (let i = 0; i < 960 * 480; i++) {
      const alpha = mask[i * 4 + 3];
      if (alpha > 16) painted++;
      if (alpha > base[i * 4 + 3] + 16) outside++;
      if (i < 960 * 60) assert.equal(alpha, 0, 'faces stay outside garment masks');
    }
    assert.ok(painted > 20_000, asset.src);
    assert.ok(painted < 240_000, asset.src);
    assert.ok(outside < 30, `${asset.src}: ${outside} pixels outside the base`);
  }
  const dress = raw.get('/templates/elements/attire/attire-guests-dress-mask-v3.webp');
  const suit = raw.get('/templates/elements/attire/attire-guests-suit-mask-v3.webp');
  for (let i = 3; i < dress.length; i += 4) assert.ok(dress[i] < 16 || suit[i] < 16, 'guest dress and suit masks stay independent');
});
