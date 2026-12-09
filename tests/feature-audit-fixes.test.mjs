import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function load(file, mocks = {}) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const loadedModule = { exports: {} };
  vm.runInNewContext(code, {
    module: loadedModule,
    exports: loadedModule.exports,
    console,
    process,
    URL,
    URLSearchParams,
    Buffer,
    Response,
    Request,
    Headers,
    Uint8Array,
    setTimeout,
    clearTimeout,
    fetch: mocks.fetch,
    require: (name) => (name in mocks ? mocks[name] : require(name)),
  });
  return loadedModule.exports;
}

const nextMock = {
  NextResponse: {
    json: (body, init = {}) => ({
      status: init.status || 200,
      headers: new Headers(init.headers || {}),
      json: async () => body,
      body,
    }),
  },
};

test('getSafeAppPath blocks protocol-relative, backslash, control-char, and auth-loop paths; suppliers can open settings/profile/legal', () => {
  const { getSafeAppPath, isPathAllowedForAccountType } = load('src/lib/account.ts', { '@/lib/template-use': { getTemplateUseIntent: () => null, hasTemplateUseIntent: () => false } });

  assert.equal(getSafeAppPath('/\\evil.com'), '/dashboard');
  assert.equal(getSafeAppPath('//evil.com/path'), '/dashboard');
  assert.equal(getSafeAppPath('https://evil.com'), '/dashboard');
  assert.equal(getSafeAppPath('/dashboard\r\nSet-Cookie: a=1'), '/dashboard');
  assert.equal(getSafeAppPath('/login?next=/dashboard'), '/dashboard');
  assert.equal(getSafeAppPath('/signup'), '/dashboard');
  assert.equal(getSafeAppPath('/auth/callback?code=123'), '/dashboard');
  assert.equal(getSafeAppPath('/api/stripe/checkout'), '/dashboard');
  assert.equal(getSafeAppPath('/dashboard/wed-1/planner?tab=budget'), '/dashboard/wed-1/planner?tab=budget');
  assert.equal(getSafeAppPath('/settings'), '/settings');

  assert.equal(isPathAllowedForAccountType('/settings', 'supplier'), true);
  assert.equal(isPathAllowedForAccountType('/profile', 'supplier'), true);
  assert.equal(isPathAllowedForAccountType('/support', 'supplier'), true);
  assert.equal(isPathAllowedForAccountType('/privacy', 'supplier'), true);
  assert.equal(isPathAllowedForAccountType('/terms', 'supplier'), true);
  assert.equal(isPathAllowedForAccountType('/dashboard', 'supplier'), false);
  assert.equal(isPathAllowedForAccountType('/supplier/dashboard', 'supplier'), true);
});

test('guest-list CSV neutralizes spreadsheet formulas and strips UTF-8 BOM on import', () => {
  const { escapeCsvCell, parseCsv } = load('src/lib/guest-list.ts', {
    '@/lib/guest-counts': load('src/lib/guest-counts.ts'),
  });

  assert.equal(escapeCsvCell('=HYPERLINK("https://evil.test","Click")'), '"\'=HYPERLINK(""https://evil.test"",""Click"")"');
  assert.equal(escapeCsvCell('+evil@example.com'), '"\'+evil@example.com"');
  assert.equal(escapeCsvCell('-VIP'), '"\'-VIP"');
  assert.equal(escapeCsvCell('@Table1'), '"\'@Table1"');
  assert.equal(escapeCsvCell('Ana Reyes'), '"Ana Reyes"');

  const parsed = parseCsv('\uFEFFGuest Name,Email\nAna Reyes,ana@example.com');
  assert.deepEqual(Array.from(parsed[0]), ['Guest Name', 'Email']);
  assert.deepEqual(Array.from(parsed[1]), ['Ana Reyes', 'ana@example.com']);
});

test('classifySupportTicket does not misclassify planning/problem/profile as Payment', () => {
  const { classifySupportTicket } = load('src/lib/support-agent.ts', {
    'server-only': {},
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => ({}) },
  });

  assert.notEqual(
    classifySupportTicket({
      id: 't1',
      subject: 'Wedding planning problem',
      message: 'My guest list is not loading when I open my profile.',
    }),
    'Payment',
  );
  assert.equal(
    classifySupportTicket({
      id: 't2',
      subject: 'Stripe checkout charge issue',
      message: 'I paid for Planner Pro but need an invoice receipt.',
    }),
    'Payment',
  );
  assert.equal(
    classifySupportTicket({
      id: 't3',
      subject: 'Refund request',
      message: 'Please refund my duplicate billing charge.',
    }),
    'Payment',
  );
});

test('google-calendar fails closed in encryptGoogleToken without key, clamps reminders, and recreates deleted events on 404/410', async () => {
  const prevEnc = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
  const prevState = process.env.GOOGLE_OAUTH_STATE_SECRET;
  const prevNextAuth = process.env.NEXTAUTH_SECRET;
  try {
    delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
    delete process.env.GOOGLE_OAUTH_STATE_SECRET;
    delete process.env.NEXTAUTH_SECRET;

    const requests = [];
    const mod = load('src/lib/google-calendar.ts', {
      '@/lib/site-url': { getPublicAppUrl: () => 'https://www.quickweds.site' },
      fetch: async (url, opts) => {
        requests.push({ url, method: opts.method, body: JSON.parse(opts.body) });
        if (requests.length === 1) {
          return new Response(JSON.stringify({ error: { message: 'Not Found' } }), { status: 404 });
        }
        return new Response(JSON.stringify({ id: 'recreated-id', updated: '2026-11-30T00:00:00Z' }), { status: 200 });
      },
    });

    assert.throws(() => mod.encryptGoogleToken('ya29.live-access-token'));
    assert.equal(mod.decryptGoogleToken('legacy-plaintext-token'), 'legacy-plaintext-token');

    const synced = await mod.upsertGoogleCalendarEvent('token-123', 'primary', {
      id: 'evt-1',
      title: 'Cake Tasting',
      starts_at: '2026-12-01T10:00:00Z',
      reminder_minutes: 999999,
      google_event_id: 'stale-google-id',
    });

    assert.equal(synced.id, 'recreated-id');
    assert.equal(requests.length, 2);
    assert.equal(requests[0].method, 'PUT');
    assert.equal(requests[1].method, 'POST');
    assert.equal(requests[0].body.reminders.overrides[0].minutes, 40320);
    assert.equal('id' in requests[1].body, false);
  } finally {
    if (prevEnc === undefined) delete process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;
    else process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = prevEnc;
    if (prevState === undefined) delete process.env.GOOGLE_OAUTH_STATE_SECRET;
    else process.env.GOOGLE_OAUTH_STATE_SECRET = prevState;
    if (prevNextAuth === undefined) delete process.env.NEXTAUTH_SECRET;
    else process.env.NEXTAUTH_SECRET = prevNextAuth;
  }
});

test('supplier-review requires 32+ char secret and parseSupplierUrlList preserves comma-containing CDN URLs', () => {
  const prev = process.env.SUPPLIER_REVIEW_SECRET;
  try {
    process.env.SUPPLIER_REVIEW_SECRET = 'too-short';
    const reviewMod = load('src/lib/supplier-review.ts', {
      '@/lib/site-url': { getPublicAppUrl: () => 'https://www.quickweds.site' },
    });
    assert.throws(() => reviewMod.signSupplierReviewAction('sup-1', 'approve', String(Date.now() + 60000)));
    assert.equal(reviewMod.verifySupplierReviewAction('sup-1', 'approve', String(Date.now() + 60000), 'a'.repeat(64)), false);

    process.env.SUPPLIER_REVIEW_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef';
    const exp = String(Date.now() + 60000);
    const sig = reviewMod.signSupplierReviewAction('sup-1', 'approve', exp);
    assert.equal(reviewMod.verifySupplierReviewAction('sup-1', 'approve', exp, sig), true);
    assert.equal(reviewMod.verifySupplierReviewAction('sup-1', 'reject', exp, sig), false);
  } finally {
    if (prev === undefined) delete process.env.SUPPLIER_REVIEW_SECRET;
    else process.env.SUPPLIER_REVIEW_SECRET = prev;
  }

  const suppliersMod = load('src/lib/suppliers.ts');
  const cloudinaryUrl = 'https://res.cloudinary.com/demo/image/upload/c_fill,w_800,q_auto/sample.jpg';
  const normalized = suppliersMod.normalizeSupplierProfileInput({
    business_name: 'Studio',
    category: 'Photography',
    city: 'Manila',
    province: 'Metro Manila',
    gallery_images: `${cloudinaryUrl}\nhttps://example.com/2.jpg`,
  });
  assert.deepEqual(Array.from(normalized.gallery_images), [cloudinaryUrl, 'https://example.com/2.jpg']);
});

test('rsvp/search rejects empty-after-escaping quote payloads (?q="") instead of dumping guests', async () => {
  let queriedRsvps = false;
  const db = {
    from(table) {
      if (table === 'rsvps') queriedRsvps = true;
      const q = {
        select: () => q,
        eq: () => q,
        is: () => q,
        or: () => q,
        limit: () => q,
        maybeSingle: async () => ({ data: { id: 'wed-1', rsvp_search_guest_list: true }, error: null }),
        then: (resolve) => Promise.resolve({ data: [], error: null }).then(resolve),
      };
      return q;
    },
  };

  const searchRoute = load('src/app/api/public/rsvp/search/route.ts', {
    'next/server': nextMock,
    '@/lib/rate-limit': {
      createRateLimitMiddleware: () => ({ check: async () => ({ limited: false, headers: {} }) }),
      getClientIP: () => '127.0.0.1',
      sanitizeWeddingId: (v) => v,
    },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
    '@/lib/sql-like': load('src/lib/sql-like.ts'),
    '@/lib/rsvp-wedding': {
      resolveRsvpWeddingById: async () => ({ wedding: { id: 'wed-1', rsvp_search_guest_list: true }, error: null }),
    },
  });

  const res = await searchRoute.GET({ url: 'https://example.test/api/public/rsvp/search?weddingId=wed-1&q=%22%22' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(Array.from(body.guests), []);
  assert.equal(queriedRsvps, false);
});

test('stripe webhook releases claimed event ID on transient processing failure so retries succeed', async () => {
  const prevSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const prevKey = process.env.STRIPE_SECRET_KEY;
  try {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_123';
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';

    const claimed = new Set();
    let failNextWeddingUpdate = true;
    let upgradedWedding = false;

    const db = {
      from(table) {
        if (table === 'stripe_webhook_events') {
          return {
            insert(row) {
              if (claimed.has(row.event_id)) {
                return Promise.resolve({ error: { code: '23505', message: 'duplicate key' } });
              }
              claimed.add(row.event_id);
              return Promise.resolve({ error: null });
            },
            delete() {
              return {
                eq(_col, val) {
                  claimed.delete(val);
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        }
        if (table === 'weddings') {
          return {
            select() {
              return {
                eq() {
                  return {
                    maybeSingle: async () => ({ data: { id: 'wed-1', user_id: 'user-1' }, error: null }),
                  };
                },
              };
            },
            update() {
              return {
                eq() {
                  if (failNextWeddingUpdate) {
                    failNextWeddingUpdate = false;
                    return Promise.resolve({ error: { message: 'transient db timeout' } });
                  }
                  upgradedWedding = true;
                  return Promise.resolve({ error: null });
                },
              };
            },
          };
        }
        return {
          update: () => ({ eq: async () => ({ error: null }) }),
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
        };
      },
    };

    const stripeEvent = {
      id: 'evt_transient_retry_1',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_1',
          mode: 'payment',
          payment_status: 'paid',
          currency: 'php',
          amount_total: 85000,
          payment_intent: 'pi_test_1',
          metadata: {
            weddingId: 'wed-1',
            scope: 'wedding',
            expectedAmount: '85000',
          },
        },
      },
    };

    const webhookRoute = load('src/app/api/stripe/webhook/route.ts', {
      '@/lib/monetization-server': { recordMonetizationEvent: async () => {} },
      'next/server': nextMock,
      stripe: {},
      '@/lib/stripe': {
        getStripe: () => ({ webhooks: { constructEvent: () => stripeEvent }, paymentIntents: { retrieve: async () => ({ status: 'succeeded', currency: 'php', amount_received: 85000, latest_charge: { paid: true, refunded: false, disputed: false } }) } }),
        PRICING: { PLANNER_PRO_PRICE: 850, CURRENCY: 'php' },
      },
      '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
      '@/lib/stripe-payment': load('src/lib/stripe-payment.ts', {
        'server-only': {},
        '@/lib/currency': { getSupportedCurrencyCode: value => value === 'php' ? 'PHP' : null },
        '@/lib/pro-pricing': { currencyDivisor: () => 100 },
        '@/lib/stripe': { PRICING: { PLANNER_PRO_PRICE: 850, CURRENCY: 'php' } },
      }),
    });

    const req = {
      text: async () => JSON.stringify(stripeEvent),
      headers: new Headers({ 'stripe-signature': 't=1,v1=sig' }),
    };

    const first = await webhookRoute.POST(req);
    assert.equal(first.status, 500);
    assert.equal(claimed.has('evt_transient_retry_1'), false, 'Failed webhook must release claim for Stripe retry');
    assert.equal(upgradedWedding, false);

    const retry = await webhookRoute.POST(req);
    assert.equal(retry.status, 200);
    assert.equal(upgradedWedding, true, 'Retried webhook must upgrade wedding to Pro');
    assert.equal(claimed.has('evt_transient_retry_1'), true);
  } finally {
    if (prevSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = prevSecret;
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
  }
});

test('entourage respond route blocks draft responses (403) and blocks flipping recorded status (409)', async () => {
  let currentStatus = 'draft';
  const db = {
    from() {
      const q = {
        select: () => q,
        update: () => q,
        eq: () => q,
        is: () => q,
        maybeSingle: async () => ({
          data: {
            id: 'inv-1',
            name: 'Jamie',
            role: 'Best Man',
            status: currentStatus,
            weddings: { bride_name: 'A', groom_name: 'B', wedding_party: [] },
          },
          error: null,
        }),
      };
      return q;
    },
  };

  const { POST } = load('src/app/api/entourage/invitations/respond/route.ts', {
    'next/server': nextMock,
    '@/lib/rate-limit': {
      createRateLimitMiddleware: () => ({ check: async () => ({ limited: false, headers: {} }) }),
      getClientIP: () => '127.0.0.1',
      sanitizeInput: (v) => String(v || '').trim(),
    },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
  });

  const token = 'valid-token-with-at-least-twenty-chars';
  const draftRes = await POST({ json: async () => ({ token, response: 'accepted' }) });
  assert.equal(draftRes.status, 403);

  currentStatus = 'accepted';
  const flipRes = await POST({ json: async () => ({ token, response: 'declined' }) });
  assert.equal(flipRes.status, 409);

  const sameRes = await POST({ json: async () => ({ token, response: 'accepted' }) });
  assert.equal(sameRes.status, 200);
});
