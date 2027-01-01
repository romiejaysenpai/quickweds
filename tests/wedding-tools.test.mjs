import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(name, imports = {}) {
  const source = fs.readFileSync(`src/lib/${name}.ts`, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    URL, exports,
    require: (id) => {
      assert.ok(id in imports, id);
      return imports[id];
    },
  });
  return exports;
}

const catalog = load('wedding-tools');
const tools = load('wedding-tools-logic', {
  './url-safety': load('url-safety'),
  './wedding-tools': catalog,
});

test('all eight tools have distinct paths and working related tools', () => {
  const slugs = new Set(catalog.WEDDING_TOOLS.map((item) => item.slug));
  assert.equal(slugs.size, 8);
  for (const item of catalog.WEDDING_TOOLS) {
    assert.ok(slugs.has(item.related));
    assert.notEqual(item.slug, item.related);
    assert.ok(item.faqs.length > 0);
  }
});

test('budget rounds in whole pesos without overspending or losing money', () => {
  assert.equal(catalog.BUDGET_SHARES.reduce((sum, item) => sum + item.percent, 0), 100);
  for (const budget of [1, 77, 99, 975, 150_000, 300_000, 500_000, 1_000_000, 999_999_999]) {
    const split = tools.splitWeddingBudget(budget);
    assert.equal(split.reduce((sum, item) => sum + item.amount, 0), budget);
    for (const { percent, amount } of split) {
      assert.ok(Number.isInteger(amount) && amount >= 0);
      assert.ok(Math.abs(amount - budget * percent / 100) < 1);
    }
  }
  assert.equal(tools.splitWeddingBudget(300_000).at(-1).amount, 30_000);
  assert.equal(tools.splitWeddingBudget(300_000)[0].amount, 126_000);
});

test('strict count fields reject blank, negative, decimal, scientific and out of range input', () => {
  for (const invalid of ['', '-1', ' ', '1.5', '1e1', 'NaN', '1001']) {
    assert.equal(tools.wholeNumber(invalid, 0, 1000), null);
  }
  assert.equal(tools.wholeNumber('0', 0, 1000), 0);
  assert.equal(tools.wholeNumber('0005', 1, 1000), 5);
});

test('guest calculator separates companions and balances tables without exceeding seats', () => {
  const plan = tools.guestPlan(90, 5, 10, 10, 100);
  assert.equal(plan.guests, 105);
  assert.equal(plan.available, -5);
  assert.equal(plan.tables, 11);
  assert.equal(plan.groups.reduce((sum, item) => sum + item.tables * item.seats, 0), 105);
  assert.ok(plan.groups.every((item) => item.seats <= 10));
  assert.equal(tools.guestPlan(10, 0, 0, 10, 10).groups.length, 1);
});

test('countdown respects the local calendar, leap years and month boundaries', () => {
  const start = new Date(2028, 1, 28, 23, 59);
  assert.equal(tools.daysUntil(tools.calendarDay('2028-03-01'), start), 2);
  assert.equal(tools.daysUntil(tools.calendarDay('2028-02-28'), start), 0);
  assert.equal(tools.daysUntil(tools.calendarDay('2028-02-27'), start), -1);
  assert.equal(tools.calendarDay('2027-02-29'), null);
  assert.equal(tools.calendarDay('invalid'), null);
});

test('RSVP messages are specific about seats, deadlines and follow-up language', () => {
  const invitation = tools.rsvpWording('English', false, 1, tools.calendarDay('2029-04-05'));
  assert.match(invitation, /1 seat for you/);
  assert.match(invitation, /2029/);
  const reminder = tools.rsvpWording('Tagalog', true, 2, null);
  assert.match(reminder, /Kinukumpirma/);
  assert.match(reminder, /2 puwesto/);
  assert.match(reminder, /\[petsa\]/);
});

test('hashtag generator handles compound names and accents and rejects missing values', () => {
  assert.equal(tools.weddingHashtags('  ma-ría ', 'de la Cruz', '2028')[0], '#MaRíaAndDeLaCruz2028');
  assert.equal(tools.weddingHashtags('Lea', '---', '2028').length, 0);
  assert.equal(tools.weddingHashtags('Mel', 'Lee', '202x').length, 0);
});

test('QR generator accepts public HTTPS formats and limits the encoded size', () => {
  for (const invalid of ['data:text/html,x', 'javascript:void(0)', 'https://user:pass@example.org', 'https://example.org/a b', 'http://example.org', 'https://example.org/' + '文'.repeat(100)]) {
    assert.equal(tools.weddingQrUrl(invalid), null);
  }
  const address = 'https://example.org/w/our-day?lang=tl#rsvp';
  assert.equal(tools.weddingQrUrl(address), address);
});

test('palette returns five hex swatches, preserves chosen color and changes with mood', () => {
  const garden = tools.weddingPalette('#aa12ff', 'Garden');
  assert.equal(garden.length, 5);
  assert.equal(garden[1].hex, '#AA12FF');
  assert.notEqual(garden[2].hex, tools.weddingPalette('#aa12ff', 'Coastal')[2].hex);
  for (const swatch of garden) assert.match(swatch.hex, /^#[0-9A-F]{6}$/);
  assert.equal(tools.weddingPalette('red', 'Candlelight').length, 0);
});

test('wedding schedule handles noon, midnight and travel-free events', () => {
  const early = tools.weddingSchedule('00:30', 45, 15, 0);
  assert.equal(early[0].time, '9:30 PM (day before)');
  assert.equal(early[1].time, '12:00 AM');
  assert.ok(!early.some((event) => event.label.includes('Leave')));
  const evening = tools.weddingSchedule('23:30', 30, 30, 15);
  assert.equal(evening[3].time, '12:00 AM (next day)');
  assert.equal(evening[5].time, '12:45 AM (next day)');
  assert.equal(tools.weddingSchedule('12:00', 60, 30, 30)[2].time, '12:00 PM');
  assert.equal(tools.weddingSchedule('24:00', 60, 30, 30).length, 0);
});
