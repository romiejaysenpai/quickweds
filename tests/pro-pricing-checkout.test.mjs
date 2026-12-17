import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import Stripe from 'stripe';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';

const require = createRequire(import.meta.url);
function load(file, mocks = {}, globals = {}) {
  const loadedModule = { exports: {} };
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, { module: loadedModule, exports: loadedModule.exports, console, process, Buffer, Date, Intl, URL, Headers, Request, Response, AbortSignal,
    require: name => name in mocks ? mocks[name] : require(name), ...globals });
  return loadedModule.exports;
}
const currencies = load('src/lib/currency.ts');
const pricing = load('src/lib/pro-pricing.ts', { '@/lib/currency': currencies });
const config = { PLANNER_PRO_PRICE: 850, CURRENCY: 'php' };
const plans = load('src/lib/monetization.ts');
const monetization = { getMonetization: async () => ({ config: plans.DEFAULT_MONETIZATION, version: 1 }), recordMonetizationEvent: async () => {} };
function pricingServer(fetch = async () => { throw new Error('unavailable'); }) {
  return load('src/lib/pro-pricing-server.ts', { 'server-only': {}, '@/lib/currency': currencies, '@/lib/pro-pricing': pricing, '@/lib/stripe': { PRICING: config }, '@/lib/monetization': plans, '@/lib/monetization-server': monetization, '@/lib/redis': { redisJsonGet: async () => null, redisJsonSet: async () => false } }, { fetch });
}
const payment = load('src/lib/stripe-payment.ts', { 'server-only': {}, '@/lib/currency': currencies, '@/lib/pro-pricing': pricing, '@/lib/stripe': { PRICING: config } });
const next = { NextResponse: { json: (body, init = {}) => new Response(JSON.stringify(body), { ...init, headers: { 'content-type': 'application/json', ...init.headers } }) } };
const secret = 'whsec_isolated_test_only';
const actualStripe = new Stripe('sk_test_isolated_no_network');
const request = body => ({ json: async () => body, headers: new Headers(), nextUrl: new URL('https://quickweds.test/api/stripe/checkout') });
function sessionFor(currency = 'php', scope = 'account') {
  const amount = currency === 'jpy' ? 2200 : currency === 'usd' ? 1450 : 85000;
  return { id: 'cs_test_isolated', mode: 'payment', payment_status: 'paid', currency, amount_total: amount, payment_intent: 'pi_isolated',
    metadata: { userId: 'purchaser', ...(scope === 'wedding' ? { weddingId: 'wedding-1' } : {}), scope, plan: scope === 'account' ? 'account_pro' : 'planner_pro', expectedCurrency: currency, expectedAmount: String(amount) } };
}
function harness({ session = sessionFor(), current = 'paid', purchaser = 'purchaser', access = true, profile = null, profileError = null, wedding = { id: 'wedding-1', user_id: 'purchaser' }, failUpdate = false, intentError = false } = {}) {
  const writes = [], claimed = new Set(), checkoutCalls = [];
  let failNext = failUpdate;
  const stripe = {
    checkout: { sessions: { retrieve: async () => session, create: async (params, options) => { checkoutCalls.push({ params, options }); return { url: 'https://checkout.stripe.test/pay' }; } } },
    paymentIntents: { retrieve: async () => { if (intentError) throw new Error('stripe unavailable'); return { id: 'pi_isolated', status: current === 'unpaid' ? 'processing' : 'succeeded', currency: session.currency, amount: session.amount_total, amount_received: session.amount_total,
      latest_charge: { id: 'ch_isolated', paid: true, refunded: current === 'refunded', disputed: ['disputed', 'won'].includes(current) } }; } },
    disputes: { list: async () => ({ data: [{ status: current === 'won' ? 'won' : 'needs_response' }], has_more: false }) },
    webhooks: actualStripe.webhooks,
  };
  const db = { from(table) {
    let operation = 'select', payload, query = {};
    const chain = {
      select() { operation = 'select'; return chain; }, eq(key, value) { query[key] = value; return chain; }, is() { return chain; }, in() { return chain; },
      maybeSingle: async () => ({ data: table === 'user_app_profiles' ? profile : wedding, error: table === 'user_app_profiles' ? profileError : null }),
      update(value) { operation = 'update'; payload = value; return chain; },
      upsert(value) { operation = 'upsert'; payload = value; return chain; },
      insert(value) { operation = 'insert'; payload = value; return chain; },
      delete() { operation = 'delete'; return chain; },
      then(resolve, reject) { return Promise.resolve().then(() => {
        if (table === 'stripe_webhook_events') {
          if (operation === 'delete') { claimed.delete(query.event_id); return { error: null }; }
          if (claimed.has(payload.event_id)) return { error: { code: '23505' } };
          claimed.add(payload.event_id); return { error: null };
        }
        if (failNext) { failNext = false; return { error: { code: 'temporary_failure' } }; }
        writes.push({ table, operation, payload, query }); return { error: null };
      }).then(resolve, reject); },
    };
    return chain;
  } };
  const common = {
    '@/lib/monetization': plans, '@/lib/monetization-server': monetization,
    'next/server': next, '@/lib/stripe': { getStripe: () => stripe, PRICING: config }, '@/lib/stripe-payment': payment,
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
    '@/lib/api-auth': { getRequestUser: async () => ({ user: { id: purchaser, email: 'synthetic@example.test' } }) },
    '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => ({ user: { id: purchaser } }) },
    '@/lib/rate-limit': { sanitizeWeddingId: value => value, getClientIP: () => '127.0.0.1', createRateLimitMiddleware: () => ({ check: async () => ({ limited: false, headers: {} }) }) },
    '@/lib/wedding-access': { getWeddingAccess: async () => ({ wedding, canManage: access }) },
    '@/lib/validations': { checkoutSchema: {}, validateRequest: (_schema, data) => ({ success: true, data }) },
    '@/lib/pro-pricing-server': pricingServer(),
  };
  return { session, writes, claimed, checkoutCalls,
    verify: load('src/app/api/stripe/verify-session/route.ts', common),
    checkout: load('src/app/api/stripe/checkout/route.ts', common),
    webhook: load('src/app/api/stripe/webhook/route.ts', common),
    webhookRequest(type = 'checkout.session.completed', object = session, id = 'evt_isolated', invalidSignature = false) {
      const payload = JSON.stringify({ id, object: 'event', type, data: { object } });
      return { text: async () => payload, headers: new Headers({ 'stripe-signature': invalidSignature ? 'bad' : actualStripe.webhooks.generateTestHeaderString({ payload, secret }) }) };
    },
  };
}

const previousKey = process.env.STRIPE_SECRET_KEY;
const previousSecret = process.env.STRIPE_WEBHOOK_SECRET;
test.before(() => { process.env.STRIPE_SECRET_KEY = 'sk_test_quote_hmac_only'; process.env.STRIPE_WEBHOOK_SECRET = secret; });
test.after(() => { if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = previousKey; if (previousSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET; else process.env.STRIPE_WEBHOOK_SECRET = previousSecret; });

test('visitor country, explicit currency preference, and JPY decimal rules', () => {
  assert.equal(pricing.getVisitorCurrency('PH'), 'PHP'); assert.equal(pricing.getVisitorCurrency('JP'), 'JPY'); assert.equal(pricing.getVisitorCurrency('US'), 'USD');
  assert.equal(pricing.getVisitorCurrency('JP', 'PHP'), 'PHP'); assert.equal(pricing.getVisitorCurrency('ZZ'), 'PHP');
  assert.equal(pricing.formatProPrice('JPY', 2200).replaceAll(',', ''), '￥2200');
  assert.match(pricing.formatProPrice('USD', 1450), /14\.5/);
});
test('signed quote rejects tampering, expiry and invalid rates while retaining issued price after config changes', () => {
  const server = pricingServer(); const quote = server.createPriceQuote('JPY', 2.6);
  assert.equal(quote.amountMinor, 2210); assert.equal(server.verifyPriceQuote(quote.token).currency, 'JPY');
  assert.equal(server.verifyPriceQuote(quote.token + 'x'), null);
  assert.equal(server.verifyPriceQuote(quote.token, quote.expiresAt), null);
  const encoded = Buffer.from(JSON.stringify({ ...quote, amountMinor: 1 })).toString('base64url');
  assert.equal(server.verifyPriceQuote(encoded + '.' + quote.token.split('.')[1]), null);
  assert.throws(() => server.createPriceQuote('USD', NaN));
  config.PLANNER_PRO_PRICE = 900; assert.equal(server.verifyPriceQuote(quote.token).baseAmountMinor, 85000); config.PLANNER_PRO_PRICE = 850;
});
test('fresh FX converts PHP base; stale, missing, invalid, failed FX visibly falls back to PHP', async () => {
  const rates = { result: 'success', base_code: 'PHP', time_last_update_unix: Date.now() / 1000, rates: { JPY: 2.6 } };
  const server = pricingServer(async (_url, options) => { assert.equal(options.next.revalidate, 86400); return { ok: true, json: async () => rates }; });
  assert.equal((await server.getPriceQuote('JPY')).amountMinor, 2210);
  rates.time_last_update_unix -= 60 * 60 * 49;
  assert.equal((await server.getPriceQuote('JPY')).fallback, true);
  assert.equal((await pricingServer().getPriceQuote('USD')).currency, 'PHP');
  rates.time_last_update_unix = Date.now() / 1000; rates.rates.JPY = -1;
  assert.equal((await server.getPriceQuote('JPY')).fallback, true);
});
test('pricing API resolves country and never publicly caches personal currency', async () => {
  const route = load('src/app/api/pricing/route.ts', { 'next/server': next, '@/lib/pro-pricing': pricing, '@/lib/pro-pricing-server': { getPriceQuote: async currency => ({ currency }) } });
  const req = { headers: new Headers({ 'x-vercel-ip-country': 'JP' }), nextUrl: new URL('https://quickweds.test/api/pricing') };
  const response = await route.GET(req); assert.equal((await response.json()).currency, 'JPY'); assert.match(response.headers.get('cache-control'), /no-store/);
});
for (const currency of ['php', 'jpy', 'usd']) for (const scope of ['account', 'wedding']) {
  test(`paid ${currency} ${scope} unlocks Pro with currency-correct amount through verification and signed webhook`, async () => {
    const h = harness({ session: sessionFor(currency, scope) });
    const verified = await h.verify.POST(request({ sessionId: h.session.id }));
    assert.equal((await verified.json()).verified, true);
    assert.equal(h.writes[0].payload.payment_currency, currency);
    assert.equal(h.writes[0].payload.payment_amount, h.session.amount_total / (currency === 'jpy' ? 1 : 100));
    assert.equal(h.writes[0].payload[scope === 'account' ? 'is_pro' : 'is_premium'], true);
    h.writes.length = 0;
    assert.equal((await h.webhook.POST(h.webhookRequest())).status, 200); assert.equal(h.writes.length, 1);
    assert.equal((await h.webhook.POST(h.webhookRequest())).status, 200); assert.equal(h.writes.length, 1, 'duplicate event must not grant twice');
  });
}
for (const state of ['unpaid', 'refunded', 'disputed']) test(`${state} current payment never unlocks from verification or delayed completion`, async () => {
  const h = harness({ current: state, profile: { payment_status: state, stripe_checkout_session_id: 'cs_test_isolated' } });
  assert.equal((await (await h.verify.POST(request({ sessionId: h.session.id }))).json()).verified, false);
  assert.equal((await h.webhook.POST(h.webhookRequest())).status, 200); assert.equal(h.writes.length, 0);
});
test('won dispute with current paid charge can verify again; network failure fails closed', async () => {
  const won = harness({ current: 'won' }); assert.equal((await (await won.verify.POST(request({ sessionId: won.session.id }))).json()).verified, true);
  const failure = harness({ intentError: true }); assert.equal((await failure.verify.POST(request({ sessionId: failure.session.id }))).status, 500); assert.equal(failure.writes.length, 0);
});
for (const defect of ['unpaid', 'underpaid', 'wrongCurrency', 'unknownScope']) test(`${defect} session cannot grant Pro`, async () => {
  const session = sessionFor();
  if (defect === 'unpaid') session.payment_status = 'unpaid';
  if (defect === 'underpaid') session.amount_total--;
  if (defect === 'wrongCurrency') session.currency = 'usd';
  if (defect === 'unknownScope') session.metadata.scope = 'owner';
  const h = harness({ session }); assert.equal((await (await h.verify.POST(request({ sessionId: session.id }))).json()).verified, false);
  await h.webhook.POST(h.webhookRequest()); assert.equal(h.writes.length, 0);
});
test('another user cannot verify; purchaser partner may verify only while access remains accepted', async () => {
  const wrong = harness({ purchaser: 'intruder' }); assert.equal((await wrong.verify.POST(request({ sessionId: wrong.session.id }))).status, 403); assert.equal(wrong.writes.length, 0);
  const partner = harness({ session: sessionFor('php', 'wedding'), wedding: { id: 'wedding-1', user_id: 'other-owner' } });
  assert.equal((await (await partner.verify.POST(request({ sessionId: partner.session.id }))).json()).verified, true);
  const removed = harness({ session: sessionFor('php', 'wedding'), access: false }); assert.equal((await removed.verify.POST(request({ sessionId: removed.session.id }))).status, 403); assert.equal(removed.writes.length, 0);
});
test('rejected Stripe signatures never log the SDK error containing the request body and header', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const h = harness();
  const response = await h.webhook.POST(h.webhookRequest(undefined, undefined, 'evt_private_fixture', true));
  assert.equal(response.status, 400);
  assert.deepEqual(Array.from(log.mock.calls, call => Array.from(call.arguments)), [['Stripe webhook signature verification failed.']]);
});
test('real Stripe signature rejection occurs before database writes; transient DB failure releases claim for retry', async () => {
  const h = harness({ failUpdate: true });
  assert.equal((await h.webhook.POST(h.webhookRequest(undefined, undefined, undefined, true))).status, 400); assert.equal(h.claimed.size, 0); assert.equal(h.writes.length, 0);
  assert.equal((await h.webhook.POST(h.webhookRequest())).status, 500); assert.equal(h.claimed.size, 0);
  assert.equal((await h.webhook.POST(h.webhookRequest())).status, 200); assert.equal(h.writes.length, 1);
});
test('late dispute-created delivery cannot revoke a dispute already won; active dispute revokes both scopes', async () => {
  const won = harness({ current: 'won' });
  await won.webhook.POST(won.webhookRequest('charge.dispute.created', { id: 'dp_old', payment_intent: 'pi_isolated' }));
  assert.equal(won.writes.length, 0);
  const active = harness({ current: 'disputed' });
  await active.webhook.POST(active.webhookRequest('charge.dispute.created', { id: 'dp_active', payment_intent: 'pi_isolated' }));
  assert.equal(active.writes.length, 2);
  assert.equal(active.writes[0].payload.payment_status, 'disputed');
  assert.equal(active.writes[1].payload.is_pro, false);
});
test('checkout uses signed minor amount and currency, disables Adaptive Pricing, rejects tampered quote', async () => {
  const server = pricingServer(); const quote = server.createPriceQuote('JPY', 2.6);
  const h = harness(); const response = await h.checkout.POST(request({ scope: 'account', priceQuote: quote.token, amount: 1 }));
  assert.equal(response.status, 200); const params = h.checkoutCalls[0].params;
  assert.equal(params.line_items[0].price_data.currency, 'jpy'); assert.equal(params.line_items[0].price_data.unit_amount, 2210);
  assert.equal(params.metadata.expectedCurrency, 'jpy'); assert.equal(params.adaptive_pricing.enabled, false); assert.match(h.checkoutCalls[0].options.idempotencyKey, /:jpy:2210:/);
  assert.equal((await h.checkout.POST(request({ scope: 'account', priceQuote: quote.token + 'x' }))).status, 409);
  assert.equal(h.checkoutCalls.length, 1);
});
test('currency migration preserves old PHP amounts and prevents user edits on both billing tables', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE FUNCTION public.is_service_role_caller() RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.service', true) = 'true' $$;
      CREATE TABLE public.weddings(id text PRIMARY KEY, payment_amount numeric); CREATE TABLE public.user_app_profiles(id text PRIMARY KEY, payment_amount numeric);
      INSERT INTO public.weddings VALUES ('old',850); INSERT INTO public.user_app_profiles VALUES ('old',850);`);
    const migration = fs.readdirSync('supabase/migrations').find(name => name.endsWith('_pro_payment_currency.sql'));
    await db.exec(fs.readFileSync(`supabase/migrations/${migration}`, 'utf8'));
    for (const table of ['weddings','user_app_profiles']) {
      assert.equal((await db.query(`SELECT payment_currency FROM public.${table} WHERE id='old'`)).rows[0].payment_currency, 'php');
      await assert.rejects(db.exec(`UPDATE public.${table} SET payment_currency='jpy' WHERE id='old'`), /server-side verification/);
      await db.exec(`SET test.service='true'; UPDATE public.${table} SET payment_currency='jpy',payment_amount=2200 WHERE id='old'; SET test.service='false';`);
      assert.equal((await db.query(`SELECT payment_currency FROM public.${table} WHERE id='old'`)).rows[0].payment_currency,'jpy');
      await db.exec(`INSERT INTO public.${table}(id,payment_amount,payment_currency) VALUES ('client',850,'usd')`);
      assert.equal((await db.query(`SELECT payment_currency FROM public.${table} WHERE id='client'`)).rows[0].payment_currency, 'php');
    }
  } finally { await db.close(); }
});

for (const code of ['42P01', 'PGRST205']) test(`missing account profile storage (${code}) blocks checkout before Stripe`, async () => {
  const h = harness({ profileError: { code } });
  assert.equal((await h.checkout.POST(request({ scope: 'account' }))).status, 500);
  assert.equal(h.checkoutCalls.length, 0);
});

for (const scope of ['account', 'wedding']) {
  test(`${scope} checkout metadata survives delayed payment, replay and full refund`, async () => {
    const session = sessionFor('jpy', scope);
    const h = harness({ session });
    const quote = pricingServer().createPriceQuote('JPY', 2.6);
    const checkout = await h.checkout.POST(request({ scope, weddingId: session.metadata.weddingId, priceQuote: quote.token }));
    assert.equal(checkout.status, 200);
    const { metadata, line_items, success_url } = h.checkoutCalls[0].params;
    assert.match(success_url, /session_id=\{CHECKOUT_SESSION_ID\}/);
    const { currency, unit_amount } = line_items[0].price_data;
    Object.assign(session, { metadata, currency, amount_total: unit_amount, payment_status: 'unpaid' });
    const dispatch = async (type, object, id) => {
      const res = await h.webhook.POST(h.webhookRequest(type, object, id));
      assert.equal(res.status, 200);
    };
    await dispatch('checkout.session.completed', session, 'evt_pending');
    assert.equal(h.writes.length, 0);
    session.payment_status = 'paid';
    await dispatch('checkout.session.async_payment_succeeded', session, 'evt_success');
    await dispatch('checkout.session.async_payment_succeeded', session, 'evt_success');
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].table, scope === 'account' ? 'user_app_profiles' : 'weddings');
    assert.equal(h.writes[0].payload.stripe_payment_intent_id, session.payment_intent);
    const charge = { payment_intent: session.payment_intent, refunded: false };
    await dispatch('charge.refunded', charge, 'evt_partial');
    assert.equal(h.writes.length, 1);
    charge.refunded = true;
    await dispatch('charge.refunded', charge, 'evt_full');
    await dispatch('charge.refunded', charge, 'evt_full');
    assert.equal(h.writes.length, 3);
    for (const write of h.writes.slice(1)) {
      assert.equal(write.query.stripe_payment_intent_id, session.payment_intent);
      assert.equal(write.payload.payment_status, 'refunded');
      assert.equal(write.payload[write.table === 'weddings' ? 'is_premium' : 'is_pro'], false);
    }
  });
}
