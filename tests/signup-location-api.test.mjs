import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';

const require = createRequire(import.meta.url);
const load = (file, mocks = {}) => {
  const loadedModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module: loadedModule, exports: loadedModule.exports, process, console, URL, Headers, Request, Response, Intl,
    require: name => name in mocks ? mocks[name] : require(name),
  });
  return loadedModule.exports;
};
const nextMock = { NextResponse: { json: (body, init = {}) => new Response(JSON.stringify(body), {
  ...init, headers: { 'content-type': 'application/json', ...init.headers },
}) } };
const countries = load('src/lib/countries.ts');
const request = (body = {}, search = '') => ({
  headers: new Headers(), nextUrl: new URL(`https://quickweds.test/api/test${search}`), json: async () => body,
});

function profileHarness({ user = { id: 'own-user' }, existing = {}, upsertError = null } = {}) {
  const writes = [];
  let databaseCalls = 0;
  const db = { from(table) {
    assert.equal(table, 'user_app_profiles');
    return {
      select() { return { eq(column, value) {
        assert.equal(column, 'user_id'); assert.equal(value, 'own-user');
        return { maybeSingle: async () => ({ data: existing, error: null }) };
      } }; },
      upsert(payload) { writes.push(payload); return { select() { return { single: async () => ({ data: payload, error: upsertError }) }; } }; },
    };
  } };
  const route = load('src/app/api/account/profile/route.ts', {
    'next/server': nextMock,
    '@supabase/supabase-js': { createClient: () => { throw new Error('Unexpected fallback'); } },
    '@/lib/api-auth': { getRequestUser: async () => ({ user, error: user ? null : 'Unauthorized' }) },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => { databaseCalls++; return db; } },
    '@/lib/account': { isAccountType: value => value === 'couple' || value === 'supplier' },
    '@/lib/planner-limits': {},
    '@/lib/monetization-server': { getFreePlanLimits: async () => ({userTriggeredEmails:50}) },
    '@/lib/countries': countries,
    '@/lib/onboarding': { isOnboardingGoal: value => ['site', 'external', 'guests', 'planner'].includes(value) },
  });
  return { route, writes, get databaseCalls() { return databaseCalls; } };
}

function reportHarness({ user = { id: 'admin', email: 'admin@test.invalid', email_confirmed_at: 'yes' }, error = null, throws = false, limited = false } = {}) {
  const calls = [];
  let adminCalls = 0;
  const route = load('src/app/api/admin/signup-locations/route.ts', {
    'next/server': nextMock,
    '@/lib/api-auth': { getRequestUser: async () => ({ user }) },
    '@/lib/admin': { isKnownAdminEmail: email => email === 'admin@test.invalid' },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => {
      adminCalls++;
      if (throws) throw new Error('secret configuration details');
      return { rpc: async (name, args) => { calls.push({ name, args }); return { data: [{ signup_month: '2026-12', country_code: 'PH', signup_count: 2 }], error }; } };
    } },
    '@/lib/rate-limit': { createRateLimitMiddleware: () => ({ check: async () => ({
      limited, headers: {}, response: new Response('{}', { status: 429 }),
    }) }) },
  });
  return { route, calls, get adminCalls() { return adminCalls; } };
}

const noStore = response => assert.match(response.headers.get('cache-control'), /no-store/);

test('country allowlist accepts ISO2 only and exposes sorted region labels', () => {
  assert.equal(countries.COUNTRY_OPTIONS.length, 249);
  assert.equal(new Set(countries.COUNTRY_OPTIONS.map(item => item.code)).size, 249);
  assert.equal(countries.normalizeResidenceCountry(' ph '), 'PH');
  assert.equal(countries.normalizeResidenceCountry(null), null);
  for (const value of ['', 'ZZ', 'UK', 'USA', 123, {}, undefined]) assert.equal(countries.normalizeResidenceCountry(value), undefined);
  assert.equal(countries.getCountryName('PH'), 'Philippines');
  assert.equal(countries.getCountryName(null), 'Unknown');
});

test('profile requires auth and validates location before any database access', async () => {
  const unauth = profileHarness({ user: null });
  assert.equal((await unauth.route.PATCH(request({ residence_country_code: 'PH' }))).status, 401);
  assert.equal(unauth.databaseCalls, 0);
  for (const body of [null, [], { residence_country_code: 'ZZ' }, { residence_country_code: '' }, { residence_country_code: 1 }]) {
    const harness = profileHarness();
    assert.equal((await harness.route.PATCH(request(body))).status, 400);
    assert.equal(harness.databaseCalls, 0);
  }
});

test('profile saves only caller country and server timestamp; ignores client IDs and billing fields', async () => {
  const harness = profileHarness({ existing: { residence_country_code: null } });
  const response = await harness.route.PATCH(request({
    residence_country_code: 'ph', user_id: 'victim', is_pro: true, residence_country_updated_at: '1900-01-01',
  }));
  assert.equal(response.status, 200);
  const payload = harness.writes[0];
  assert.equal(payload.user_id, 'own-user');
  assert.equal(payload.residence_country_code, 'PH');
  assert.equal('is_pro' in payload, false);
  assert.ok(Date.parse(payload.residence_country_updated_at) > Date.parse('2020-01-01'));
});

test('country null clears; unchanged country preserves location timestamp; omission does not erase it', async () => {
  const clear = profileHarness({ existing: { residence_country_code: 'PH' } });
  assert.equal((await clear.route.PATCH(request({ residence_country_code: null }))).status, 200);
  assert.equal(clear.writes[0].residence_country_code, null);
  assert.ok(clear.writes[0].residence_country_updated_at);
  const unchanged = profileHarness({ existing: { residence_country_code: 'PH' } });
  assert.equal((await unchanged.route.PATCH(request({ residence_country_code: 'PH' }))).status, 200);
  assert.equal('residence_country_updated_at' in unchanged.writes[0], false);
  const omit = profileHarness({ existing: { residence_country_code: 'PH', account_type: 'couple' } });
  assert.equal((await omit.route.PATCH(request({ onboarding_completed: true }))).status, 200);
  assert.equal('residence_country_code' in omit.writes[0], false);
  assert.equal('residence_country_updated_at' in omit.writes[0], false);
});

test('country updates preserve supplier onboarding and account type restrictions', async () => {
  const typeChange = profileHarness({ existing: { account_type: 'couple', onboarding_completed: true } });
  assert.equal((await typeChange.route.PATCH(request({ account_type: 'supplier', residence_country_code: 'JP' }))).status, 409);
  assert.equal(typeChange.writes.length, 0);
  const supplier = profileHarness({ existing: { account_type: 'supplier' } });
  assert.equal((await supplier.route.PATCH(request({ onboarding_completed: true, residence_country_code: 'JP' }))).status, 400);
  assert.equal(supplier.writes.length, 0);
});

test('admin location report rejects anonymous, unverified, and non-admin requests without privileged client', async () => {
  for (const [user, status] of [[null, 401], [{ id: 'one', email: 'other@test.invalid', email_confirmed_at: 'yes' }, 403], [{ id: 'two', email: 'admin@test.invalid' }, 403]]) {
    const harness = reportHarness({ user });
    const response = await harness.route.GET(request());
    assert.equal(response.status, status); noStore(response);
    assert.equal(harness.adminCalls, 0);
  }
});

test('admin location report bounds months and excludes privileged calls for invalid/rate-limited requests', async () => {
  for (const value of ['0', '25', '-1', '1.5', '', 'NaN', '1e1', '12junk']) {
    const harness = reportHarness();
    const response = await harness.route.GET(request({}, `?months=${value}`));
    assert.equal(response.status, 400, value); noStore(response); assert.equal(harness.adminCalls, 0);
  }
  const harness = reportHarness({ limited: true });
  const response = await harness.route.GET(request());
  assert.equal(response.status, 429); noStore(response); assert.equal(harness.adminCalls, 0);
});

test('admin location report returns only aggregates with correct RPC bounds and no-store on successes/errors', async () => {
  const harness = reportHarness();
  const response = await harness.route.GET(request()); noStore(response);
  assert.equal(response.status, 200);
  assert.equal(harness.calls[0].name, 'signup_country_report');
  assert.equal(harness.calls[0].args.p_months, 12);
  const body = await response.json();
  assert.equal(body.months, 12); assert.equal(body.source, 'self_reported'); assert.equal(body.monthTimezone, 'UTC');
  assert.deepEqual(body.rows, [{ signup_month: '2026-12', country_code: 'PH', signup_count: 2 }]);
  for (const options of [{ error: { code: 'XX', message: 'private error' } }, { throws: true }]) {
    const failed = await reportHarness(options).route.GET(request({}, '?months=24'));
    assert.equal(failed.status, 500); noStore(failed);
    assert.equal(JSON.stringify(await failed.json()).includes('private error'), false);
  }
});

const migrationPath = fs.readdirSync('supabase/migrations').find(name => name.endsWith('_signup_residence_country_report.sql'));

test('SQL report uses UTC auth signup cohorts, unknown locations, filtering, restricted invoker permissions, and no row cap', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
      CREATE SCHEMA auth;
      GRANT USAGE ON SCHEMA auth TO service_role;
      CREATE TABLE auth.users(id text PRIMARY KEY, created_at timestamptz, deleted_at timestamptz, is_anonymous boolean DEFAULT false, email text);
      CREATE TABLE public.user_app_profiles(user_id text PRIMARY KEY REFERENCES auth.users(id));
      GRANT SELECT ON public.user_app_profiles TO service_role;
    `);
    const sql = fs.readFileSync(`supabase/migrations/${migrationPath}`, 'utf8');
    await db.exec(sql); await db.exec(sql);
    await db.exec(`
      SET TIME ZONE 'Pacific/Honolulu';
      INSERT INTO auth.users(id, created_at, deleted_at, is_anonymous) VALUES
        ('ph', date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', NULL, false),
        ('jp', date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', NULL, false),
        ('no-profile', date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', NULL, false),
        ('no-country', date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', NULL, false),
        ('previous', (date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC') - interval '1 minute', NULL, false),
        ('anonymous', now(), NULL, true), ('deleted', now(), now(), false),
        ('old', now() - interval '3 years', NULL, false), ('future', now() + interval '2 months', NULL, false);
      INSERT INTO public.user_app_profiles(user_id,residence_country_code) VALUES ('ph','PH'),('jp','JP'),('no-country',NULL),('previous','PH');
    `);
    await assert.rejects(db.exec("UPDATE public.user_app_profiles SET residence_country_code='ZZ' WHERE user_id='ph'"), /check constraint/);
    const privileges = (await db.query(`SELECT
      has_function_privilege('anon','public.signup_country_report(integer)','EXECUTE') AS anon,
      has_function_privilege('authenticated','public.signup_country_report(integer)','EXECUTE') AS authenticated,
      has_function_privilege('service_role','public.signup_country_report(integer)','EXECUTE') AS service,
      has_column_privilege('service_role','auth.users','email','SELECT') AS email,
      (SELECT prosecdef FROM pg_proc WHERE oid='public.signup_country_report(integer)'::regprocedure) AS definer
    `)).rows[0];
    assert.deepEqual(privileges, { anon: false, authenticated: false, service: true, email: false, definer: false });
    await db.exec('SET ROLE anon');
    await assert.rejects(db.query('SELECT public.signup_country_report(2)'), /permission denied/);
    await db.exec('RESET ROLE; SET ROLE service_role');
    const rows = (await db.query('SELECT public.signup_country_report(2) AS report')).rows[0].report;
    assert.equal(rows.reduce((sum, row) => sum + row.signup_count, 0), 5);
    const current = (await db.query("SELECT to_char(now() AT TIME ZONE 'UTC','YYYY-MM') AS month")).rows[0].month;
    assert.equal(rows.find(row => row.signup_month === current && row.country_code === null).signup_count, 2);
    assert.equal(rows.find(row => row.signup_month === current && row.country_code === 'PH').signup_count, 1);
    assert.equal(rows.find(row => row.signup_month !== current).signup_count, 1);
    for (const months of [0,25]) await assert.rejects(db.query('SELECT public.signup_country_report($1)', [months]), /Months must/);
    const oneMonth = (await db.query('SELECT public.signup_country_report(1) AS report')).rows[0].report;
    assert.equal(oneMonth.reduce((sum,row) => sum + row.signup_count,0),4);
    await assert.rejects(db.query('SELECT email FROM auth.users'), /permission denied/);
    await db.exec('RESET ROLE');
    const bulkCodes = countries.COUNTRY_OPTIONS.slice(0, 60).map(item => `'${item.code}'`).join(',');
    await db.exec(`
      INSERT INTO auth.users(id,created_at)
      SELECT 'bulk-' || month_offset || '-' || code,
        (date_trunc('month', now() AT TIME ZONE 'UTC') - make_interval(months => month_offset)) AT TIME ZONE 'UTC'
      FROM generate_series(0,23) AS month_offset CROSS JOIN unnest(ARRAY[${bulkCodes}]) AS code;
      INSERT INTO public.user_app_profiles(user_id,residence_country_code)
      SELECT id, split_part(id,'-',3) FROM auth.users WHERE id LIKE 'bulk-%';
      SET ROLE service_role;
    `);
    const fullReport = (await db.query('SELECT public.signup_country_report(24) AS report')).rows[0].report;
    assert.ok(fullReport.length > 1000, 'single scalar JSON array preserves more than 1,000 aggregate groups');
  } finally { await db.close(); }
});
