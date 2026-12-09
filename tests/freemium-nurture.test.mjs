import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
  const output = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  vm.runInNewContext(source, { module: output, exports: output.exports, console, process, Date, Intl, URL, URLSearchParams, Buffer, crypto, require: name => {
    if (name in mocks) return mocks[name];
    if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
    if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'), mocks);
    return require(name);
  } });
  return output.exports;
}
const plans = load('src/lib/monetization.ts');
const strategy = load('src/lib/nurture-strategy.ts');
const base = { weddingId: 'wedding-test', published: true, weddingDate: '2099-01-01', guestLimit: 50, photoLimit: 20 };
test('nurture matches planning intent, households usage, photos and wedding stage; suppresses past weddings', () => {
  assert.equal(strategy.selectNurtureStage({}), 'publish');
  assert.equal(strategy.selectNurtureStage({ ...base, published: false }), 'publish');
  assert.equal(strategy.selectNurtureStage({ ...base, guests: 40 }), 'guests');
  assert.equal(strategy.selectNurtureStage({ ...base, tables: 2 }), 'seating');
  assert.equal(strategy.selectNurtureStage({ ...base, photos: 16 }), 'photos');
  assert.equal(strategy.selectNurtureStage({ ...base, recentFeature: 'seating' }), 'seating');
  assert.equal(strategy.selectNurtureStage({ ...base, weddingDate: new Date(Date.now() + 10 * 86400000).toISOString() }), 'wedding-day');
  assert.equal(strategy.selectNurtureStage({ ...base, weddingDate: '2000-01-01' }), null);
});
test('proposed promo stays disabled; active date window is authoritative; schema refuses misleading campaigns', () => {
  const config = structuredClone(plans.DEFAULT_MONETIZATION);
  assert.equal(plans.activeOffer(config, 90000).amountMinor, 90000);
  config.pricing = { ...config.pricing, enabled: true, promoEnabled: true, startsAt: '2026-12-01T00:00:00.000Z', endsAt: '2026-12-10T00:00:00.000Z' };
  const offer = plans.activeOffer(config, 90000, Date.parse('2026-12-09T00:00:00Z'));
  assert.equal(offer.amountMinor, 59900); assert.equal(offer.regularAmountMinor, 85000);
  assert.equal(plans.activeOffer(config, 90000, Date.parse(config.pricing.endsAt)).campaignId, null);
  assert.equal(plans.activeOffer(config, 90000, Date.parse(config.pricing.endsAt)).amountMinor, 85000);
  config.pricing.endsAt = null; assert.equal(plans.monetizationSchema.safeParse(config).success, false);
  config.pricing.promoAmountMinor = 99000; assert.equal(plans.monetizationSchema.safeParse(config).success, false);
});
test('emails use contextual real destinations, approved offer and escaped customer content', () => {
  const templates = load('src/lib/email-templates.ts');
  const input = { userName: '<script>alert(1)</script>', appUrl: 'https://quickweds.test', unsubscribeUrl: 'https://quickweds.test/unsubscribe?token=test', price: '₱850', weddingId: 'wedding-test' };
  const guests = templates.getStageNurtureEmail({ ...input, stage: 'guests' });
  assert.match(guests.html, /\/dashboard\/wedding-test\?/); assert.match(guests.html, /tab=guests/); assert.doesNotMatch(guests.html, /\/planner\?/);
  const publish = templates.getStageNurtureEmail({ ...input, stage: 'publish' });
  assert.match(publish.html, /edit=wedding-test/); assert.doesNotMatch(publish.html, /₱850/);
  for (const stage of Object.keys(strategy.NURTURE_COPY)) {
    const email = templates.getStageNurtureEmail({ ...input, stage });
    assert.doesNotMatch(email.html, /<script>|\$15|\$29|Limited-time|text-decoration:line-through/);
    assert.match(email.html, /unsubscribe\?token=test/);
  }
  const promotion = templates.getStageNurtureEmail({ ...input, stage: 'photos', price: '₱599', regularPrice: '₱850', campaignId: 'approved-campaign', campaignLabel: 'Wedding offer', endsAt: '2027-01-01T00:00:00Z' });
  assert.match(promotion.html, /₱599/); assert.match(promotion.html, /₱850/); assert.match(promotion.html, /campaign=approved-campaign/);
});
function nurtureHarness(options = {}) {
  const writes = [], sends = [];
  const subscriber = { user_id: 'owner', email: 'synthetic@example.test', unsubscribe_token: 'test-token', sequence_step: 0, status: 'active', ...options.subscriber };
  const wedding = options.wedding === null ? null : { id: 'wedding-test', is_published: true, wedding_date: '2099-01-01', ...options.wedding };
  const profile = { user_id: 'owner', ...options.profile };
  const db = { auth: { admin: { listUsers: async () => ({ data: { users: [{ id: 'owner', email: subscriber.email }] } }), getUserById: async () => ({ data: { user: { email: subscriber.email } } }) } }, from(table) {
    let op = 'select', payload; const filters = {};
    const chain = { select() { return chain; }, eq(key,value) { filters[key] = value; return chain; }, in() { return chain; }, lte() { return chain; }, gte() { return chain; }, is() { return chain; }, order() { return chain; }, limit() { return chain; },
      upsert(value) { op = 'upsert'; payload=value; return chain; }, update(value) { op='update';payload=value;return chain; }, insert(value) {op='insert';payload=value;return chain;},
      maybeSingle: async () => ({ data: { status: options.unsubscribe ? 'unsubscribed' : 'active', sequence_step: 0 } }),
      then(resolve,reject) { let data=[];
        if (op !== 'select') writes.push({ table, op, payload });
        else if (table === 'user_app_profiles') data=[profile];
        else if (table === 'marketing_nurture_subscribers') data=[subscriber];
        else if (table === 'weddings') data=wedding ? [wedding] : [];
        else if (table === 'marketing_nurture_events') data=options.previousStage ? [{stage: options.previousStage}] : [];
        return Promise.resolve({ data, error: null }).then(resolve,reject);
      } }; return chain;
  } };
  const nurtureModule = load('src/lib/marketing-nurture.ts', {
    '@/lib/email': { getMarketingNurtureStepCount: () => 6, sendEmail: async value => { sends.push(value); return { success: true, id: 'synthetic-id' }; } },
    '@/lib/email-templates': { getStageNurtureEmail: value => ({ subject: value.stage, html: value.stage }) },
    '@/lib/stripe': { PRICING: { PLANNER_PRO_PRICE: 850 } },
    '@/lib/monetization-server': { getMonetization: async () => ({ version: 1, config: plans.DEFAULT_MONETIZATION }), getWeddingPlanStatus: async () => ({ hasPro: false, usage: { plannedGuests: 45, seatingTables: 0, guestPhotos: 0 }, limits: { plannedGuests: 50, guestPhotos: 20 } }) },
  });
  return { run: options => nurtureModule.runMarketingNurture(db, options), writes, sends };
}
test('scheduled nurture sends one relevant stage, keeps existing idempotency key and logs attribution', async () => {
  const h = nurtureHarness(); await h.run();
  assert.equal(h.sends.length, 1); assert.equal(h.sends[0].subject, 'guests'); assert.equal(h.sends[0].tracking.key, 'nurture:v1:owner:0');
  const event=h.writes.find(row => row.table === 'marketing_nurture_events'); assert.equal(event.payload.stage, 'guests'); assert.equal(event.payload.config_version, 1);
});
test('paid/past/cooldown/stage suppression advances queue; unsubscribe and dry run never send', async () => {
  for (const options of [{ wedding: { is_premium: true } }, { wedding: { wedding_date: '2000-01-01' } }, { subscriber: {last_sent_at: new Date().toISOString()} }, { previousStage: 'guests' }]) {
    const h=nurtureHarness(options); await h.run(); assert.equal(h.sends.length,0);
    const updated=h.writes.find(row => row.op==='update' && row.table==='marketing_nurture_subscribers'); assert.ok(updated, 'suppression must release queue position');
    assert.ok(updated.payload.next_send_at || ['converted','completed'].includes(updated.payload.status));
  }
  const unsub=nurtureHarness({unsubscribe:true}); await unsub.run(); assert.equal(unsub.sends.length,0);
  const dry=nurtureHarness();await dry.run({dryRun:true});assert.equal(dry.sends.length,0);assert.equal(dry.writes.length,0);
});
