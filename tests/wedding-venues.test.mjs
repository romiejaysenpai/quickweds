import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, imports = {}) {
  const loaded = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module: loaded, exports: loaded.exports, URL, require(name) { assert.ok(name in imports, name); return imports[name]; } });
  return loaded.exports;
}
const venues = load('src/lib/wedding-venues.ts', { './url-safety': load('src/lib/url-safety.ts') });
const invitationContent = load('src/lib/invitation-content.ts', { './invitation-content-contracts.json': { default: JSON.parse(fs.readFileSync('src/lib/invitation-content-contracts.json', 'utf8')) } });
const reference = load('src/lib/canva-reference-content.ts', { './invitation-content': invitationContent, './wedding-venues': venues, './dress-code': load('src/lib/dress-code.ts') });
const blank = { venue_name: '', venue_address: '', wedding_time: '4:30 PM', faq_items: [] };

test('empty and whitespace venues stay hidden even with a wedding date/time', () => {
  assert.equal(venues.getWeddingVenues(blank).available.length, 0);
  assert.equal(venues.getWeddingVenues({ ...blank, venue_name: '  ', reception_venue_address: '\n', maps_link: 'javascript:alert(1)', faq_items: [{ question: 'Reception time', answer: '6 PM' }] }).available.length, 0);
});

test('partial venues, safe maps and stored photos independently count as supplied content', () => {
  for (const input of [{ venue_address: 'Our address' }, { maps_link: 'https://maps.google.com/?q=ours' }, { faq_items: [{ question: 'Ceremony photos', answer: '["https://example.test/chapel.jpg"]' }] }]) assert.equal(venues.getWeddingVenues({ ...blank, ...input }).ceremony.hasContent, true);
  for (const input of [{ reception_venue_name: 'Our hall' }, { reception_venue_address: 'Our reception address' }, { reception_maps_link: 'https://example.test/map' }, { reception_venue_photos: '["https://example.test/hall.jpg"]' }]) assert.equal(venues.getWeddingVenues({ ...blank, ...input }).reception.hasContent, true);
});

test('ceremony and reception names, times, photos and directions stay independent', () => {
  const value = venues.getWeddingVenues({ ...blank, venue_name: 'Our chapel', venue_address: 'Chapel road', reception_venue_name: 'Our hall', reception_venue_address: 'Hall road', reception_venue_photos: ['https://example.test/hall.jpg'], faq_items: JSON.stringify([{ question: 'Ceremony photos', answer: '["https://example.test/chapel.jpg"]' }, { question: 'Reception time', answer: '7 PM' }]) });
  assert.equal(value.ceremony.name, 'Our chapel'); assert.equal(value.reception.name, 'Our hall');
  assert.equal(value.ceremony.time, '4:30 PM'); assert.equal(value.reception.time, '7 PM');
  assert.match(value.ceremony.photos[0], /chapel/); assert.match(value.reception.photos[0], /hall/);
  assert.match(value.ceremony.directions, /Chapel%20road/); assert.match(value.reception.directions, /Hall%20road/);
  assert.equal(venues.getWeddingVenues({ ...blank, reception_venue_name: 'Our hall' }).reception.time, '');
});

test('venue note updates preserve guest notes and accept older array/string media formats', () => {
  let notes = venues.setVenueNote('[{"question":"Parking?","answer":"Free"}]', venues.CEREMONY_PHOTOS_NOTE, '["https://example.test/one.jpg"]');
  notes = venues.setVenueNote(notes, 'Ceremony photos', '[]');
  assert.equal(notes.length, 2); assert.equal(notes[0].answer, 'Free');
  assert.equal(venues.getWeddingVenues({ ...blank, faq_items: notes }).available.length, 0);
  assert.equal(venues.parseVenuePhotos('[broken').length, 0);
  assert.equal(venues.parseVenuePhotos('https://example.test/old.jpg')[0], 'https://example.test/old.jpg');
  assert.equal(venues.parseVenuePhotos(['', null, ' https://example.test/photo.jpg ']).length, 1);
});

test('all measured Canva location panels bind content beneath the correct headings and hide when blank', () => {
  let checked = 0;
  const wedding = { ...blank, venue_name: 'Our ceremony', venue_address: 'Our chapel road', reception_venue_name: 'Our reception', reception_venue_address: 'Our hall road' };
  for (const dir of fs.readdirSync('public/templates/canva-pages')) {
    const file = `public/templates/canva-pages/${dir}/layout.json`;
    if (!fs.existsSync(file)) continue;
    const scene = JSON.parse(fs.readFileSync(file));
    for (const variant of ['desktop', 'mobile']) for (const page of scene.variants[variant]) for (const region of page.sections) {
      if (!region.layers.some(layer => /^venue\./.test(layer.content?.field || ''))) continue;
      const fields = region.layers.flatMap(layer => layer.content ? [layer.content.field] : []);
      if (!fields.every(field => /^(venue|venueBlock|address)\./.test(field))) continue;
      checked++;
      assert.equal(reference.resolveReferenceVenueRegion(region, blank), null, `${dir}:${variant}`);
      const resolved = reference.resolveReferenceVenueRegion(region, wedding);
      const firstHeading = resolved.layers.find(layer => /^(CEREMONY|RECEPTION)$/i.test(layer.text || ''));
      if (firstHeading) {
        const next = resolved.layers.filter(layer => /^venue/.test(layer.content?.field || '') && layer.y > firstHeading.y).sort((a, b) => a.y - b.y)[0];
        if (next) assert.equal(next.content.field.split('.')[1], firstHeading.text.toLowerCase(), `${dir}:${variant}`);
      }
      const receptionOnly = reference.resolveReferenceVenueRegion(region, { ...blank, reception_venue_name: 'Our hall' });
      assert.ok(!receptionOnly.layers.some(layer => /^CEREMONY$/i.test(layer.text || '')));
    }
  }
  assert.ok(checked >= 28);
});

test('Canva venue blocks never show a time for an absent venue or expose internal photo storage in FAQs', () => {
  assert.equal(reference.referenceContent({ content: { field: 'venueBlock.ceremony' } }, blank), '');
  assert.equal(reference.referenceContent({ content: { field: 'faq.0.question' } }, { ...blank, faq_items: [{ question: 'Ceremony photos', answer: '["https://example.test/chapel.jpg"]' }, { question: 'Parking?', answer: 'Free' }] }), 'Parking?');
});
