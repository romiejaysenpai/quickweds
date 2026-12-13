import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cinematicRegistry } from './helpers/cinematic-registry.mjs';

const designs = JSON.parse(fs.readFileSync('src/lib/editorial-cinematic-designs.json', 'utf8'));
const contracts = JSON.parse(fs.readFileSync('src/lib/invitation-content-contracts.json', 'utf8'));

test('editorial cinematic collection includes the 9 approved human-crafted designs', () => {
  assert.equal(designs.length, 9);
  assert.deepEqual(
    designs.map(d => d.slug).sort(),
    ['como-noir', 'siena-script', 'cedar-verse', 'crimson-seal', 'sorrento-sun', 'cotswold-manor', 'travertine', 'garnet-suite', 'noir-edition'].sort(),
  );
  for (const design of designs) {
    assert.equal(design.renderer, 'editorial', design.id);
    assert.equal(design.format, 'invitation', design.id);
    assert.notEqual(design.templateId, 'minimal', design.id);
    assert.ok(fs.existsSync(`public/templates/cinematic/previews/${design.slug}.webp`), design.slug);
    assert.ok(fs.existsSync(`public/templates/cinematic/editorial/${design.slug}.json`), `${design.slug}.json`);
    assert.ok(fs.existsSync(`public/templates/cinematic/editorial/${design.slug}.css`), `${design.slug}.css`);
    const resolved = cinematicRegistry.getCinematicInvitation({ template: design.templateId, template_style: design.id });
    assert.equal(resolved?.id, design.id);
    assert.equal(resolved?.renderer, 'editorial');
    const contract = contracts.find(row => row.id === design.id);
    assert.ok(contract, `missing content contract for ${design.id}`);
    assert.equal(contract.renderer, 'editorial');
    assert.ok(contract.sections.includes('rsvp') && contract.sections.includes('attire') && contract.sections.includes('venue'));
  }
});

test('editorial cinematic scenes and stylesheets are locally hosted with no executable markup', () => {
  const shellCss = fs.readFileSync('src/components/templates/EditorialCinematicTemplate.css', 'utf8');
  assert.ok(!/https?:\/\//i.test(shellCss), 'EditorialCinematicTemplate.css must not depend on remote URLs');
  const assetFiles = fs.readdirSync('public/templates/cinematic/editorial/assets');
  for (const file of assetFiles) {
    assert.match(file, /\.(woff2?|ttf|otf|eot)$/i, `reference media asset should be stripped, found ${file}`);
  }
  const ornamentFiles = fs.readdirSync('public/templates/cinematic/editorial/ornaments');
  assert.ok(ornamentFiles.length > 0 && ornamentFiles.length <= 20, `unexpected ornament count: ${ornamentFiles.length}`);
  for (const file of ornamentFiles) {
    assert.match(file, /\.webp$/i, `ornament asset must be localized webp, found ${file}`);
  }
  for (const design of designs) {
    const css = fs.readFileSync(`public/templates/cinematic/editorial/${design.slug}.css`, 'utf8');
    assert.ok(!css.includes('framerusercontent.com'), `${design.slug}.css has remote framerusercontent URL`);
    assert.ok(!css.includes('fonts.gstatic.com'), `${design.slug}.css has remote fonts.gstatic URL`);
    const json = fs.readFileSync(`public/templates/cinematic/editorial/${design.slug}.json`, 'utf8');
    assert.ok(!json.includes('framerusercontent.com'), `${design.slug}.json has remote framerusercontent URL`);
    assert.ok(!json.includes('/editorial/assets/'), `${design.slug}.json still references stripped editorial image/video asset`);
    assert.ok(json.includes('"data-border":"true"'), `${design.slug}.json must preserve Framer data-border attributes`);
    assert.ok(!/"tag":"script"/i.test(json), `${design.slug}.json contains script tag`);
    assert.ok(!/"tag":"video"/i.test(json), `${design.slug}.json still contains reference video tag`);
    for (const leaked of [
      'Villa Bellariva',
      'Villa Serrano',
      'Wildwood Oak',
      'Emily & James',
      'CRESCENT VISTA EVENT PAVILION',
      'Villa Marisa',
      'Sudeley Castle',
      'LU23456723450023FD34',
      'Villa Aurelia',
      'Gulshan, Dhaka',
      'Hudson Garden Estate',
      'contact@email.com',
      '+1 929 420 1011',
      '000 0000 000',
      'hello@vowcine.com',
      'Vowciné',
      'hello@claraandtheo.com',
      'hello@emmaandjames.com',
      'Hotel Aurora',
      'Casa del Lago',
      'Hotel Lario',
      'Hotel Corallo',
      'Naples Airport',
      'Milan Malpensa',
      'Circumvesuviana',
      'Capri, 2020',
      '27 august, 2027',
      'June 14–15, 2027',
      '22:40 to Zürich',
      'June 14 & 15, 2027',
      'under the lemon trees',
      'heart of Rome',
      'Pimm’s',
      'Boat to the villa',
      'Last boat home',
      'A missed ferry',
      'From €210',
      'in the lodge',
      'Italian canapés',
      'South Terrace',
      'Aperitivo & Garden Stroll',
      'Designed by Flo',
      'Bellagio, Varenna',
      'Napoli Garibaldi',
      'Molo Beverello',
      'Marina Piccola',
      'Marina di Puolo',
      'RSVP by May 1st',
      '27.02.27',
      'See you in June',
      'on the lake',
      'between tastings',
      'bookshop in Cambridge',
      'Ceremony in the garden',
      'cliffs of',
      'the pretty way',
      'Stone and grass',
      'breeze off the sea',
      'villa accessible',
      'Elena and Julian',
      'Clara and Theo',
      'designbyflor.art',
      'trenord.it',
      'honeyfund.com',
      'zola.com',
      'airbnb.ru',
    ]) {
      assert.ok(!json.includes(leaked), `${design.slug}.json leaked sample detail: ${leaked}`);
    }
    assert.ok(!/"bgPhotoIndex":/i.test(json), `${design.slug}.json must not hijack repeating paper/grain backgrounds as couple photos`);
    assert.ok(!/\d{1,3}\s+days\s+\d{1,2}\s+hrs/i.test(json), `${design.slug}.json has frozen inline countdown`);
    assert.ok(!/\d+\s+days,\s+\d+\s+hours\s+and\s+\d+\s+minutes\s+to\s+go/i.test(json), `${design.slug}.json has frozen countdown aria-label`);
    const scene = JSON.parse(json);
    const textOf = n => !n ? '' : typeof n === 'string' ? n : (n.children || []).map(textOf).join('');
    for (const vName of ['desktop', 'mobile']) {
      const openTree = scene.variants[vName]?.open;
      const renderedText = textOf(openTree).replace(/\s+/g, ' ');
      const renderedCompact = renderedText.replace(/\s+/g, '').toLowerCase();
      for (const pair of ['elena&julian', 'emily&james', 'charlotte&oliver', 'jamie&veronica', 'clara&matteo', 'victoria&robert']) {
        assert.ok(!renderedCompact.includes(pair), `${design.slug}.json (${vName}) leaked split-letter couple name: ${pair}`);
      }
      assert.ok(!renderedCompact.includes('27.02.27'), `${design.slug}.json (${vName}) leaked split date 27.02.27`);
      assert.ok(!/\b(June|April|August|September|October|Friday|Saturday|Sunday|2025|2026|2027|Riviera)\b/i.test(renderedText), `${design.slug}.json (${vName}) still contains hardcoded reference date/month/weekday/style`);
      assert.ok(!/\b\d{1,4}\s*:\s*\d{1,2}\s*:\s*\d{1,2}\s*:\s*\d{1,2}\b/.test(renderedText), `${design.slug}.json (${vName}) has frozen colon countdown`);
    }
    if (design.slug === 'siena-script') {
      for (const vName of ['desktop', 'mobile']) {
        const txt = textOf(scene.variants[vName]?.open).replace(/\s+/g, ' ');
        assert.ok(txt.includes('See you in {{month}}'), `siena-script (${vName}) footer must bind dynamic {{month}}`);
        assert.ok(txt.includes('{{count.days}}') && txt.includes('{{count.seconds}}'), `siena-script (${vName}) countdown must be live`);
      }
    }
    if (design.slug === 'sorrento-sun') {
      assert.ok(json.includes('feTurbulence'), 'sorrento-sun must preserve its subtle fractalNoise paper grain background');
      assert.ok(json.includes('{{dressCode}}'), 'sorrento-sun dress code heading must bind {{dressCode}}');
      assert.ok(json.includes('data-ed-frame-reveal'), 'sorrento-sun must enable frame scroll animations');
      for (const vName of ['desktop', 'mobile']) {
        const txt = textOf(scene.variants[vName]?.open);
        assert.ok(txt.includes('{{faq.0.q}}') && txt.includes('{{faq.5.q}}'), `sorrento-sun (${vName}) must bind all 6 FAQ questions`);
        assert.ok(txt.includes('{{stay.0.title}}'), `sorrento-sun (${vName}) must bind dynamic accommodation cards`);
      }
    }
  }
});
