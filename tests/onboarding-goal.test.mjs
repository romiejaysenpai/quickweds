import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';

const require = createRequire(import.meta.url);
function load(file, mocks = {}, globals = {}) {
  const loadedModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module: loadedModule, exports: loadedModule.exports, process, console, URL, Headers, Request, Response, Intl,
    require: name => name in mocks ? mocks[name] : require(name), ...globals,
  });
  return loadedModule.exports;
}
const account = load('src/lib/account.ts', { '@/lib/template-use': { getTemplateUseIntent: () => null, hasTemplateUseIntent: () => false } });
const onboarding = load('src/lib/onboarding.ts', { '@/lib/account': account });
const countries = load('src/lib/countries.ts');
const jsonMock = { NextResponse: { json: (body, init = {}) => new Response(JSON.stringify(body), init) } };
const request = body => ({ headers: new Headers(), json: async () => body });

function profileHarness({ user = { id: 'owner' }, existing = {} } = {}) {
  const writes = [];
  let adminCalls = 0;
  const route = load('src/app/api/account/profile/route.ts', {
    'next/server': jsonMock,
    '@supabase/supabase-js': { createClient: () => { throw new Error('Unexpected fallback'); } },
    '@/lib/api-auth': { getRequestUser: async () => ({ user, error: user ? null : 'Unauthorized' }) },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => {
      adminCalls++;
      return { from: table => {
        assert.equal(table, 'user_app_profiles');
        return {
          select: () => ({ eq: (column, value) => {
            assert.equal(column, 'user_id'); assert.equal(value, 'owner');
            return { maybeSingle: async () => ({ data: existing, error: null }) };
          } }),
          upsert: payload => {
            writes.push(payload);
            return { select: () => ({ single: async () => ({ data: { ...existing, ...payload }, error: null }) }) };
          },
        };
      } };
    } },
    '@/lib/account': account,
    '@/lib/planner-limits': {},
    '@/lib/monetization-server': { getFreePlanLimits: async () => ({userTriggeredEmails:50}) },
    '@/lib/countries': countries,
    '@/lib/onboarding': onboarding,
  });
  return { route, writes, get adminCalls() { return adminCalls; } };
}

test('only supported onboarding goals validate', () => {
  for (const value of ['site', 'external', 'guests', 'planner']) assert.equal(onboarding.isOnboardingGoal(value), true);
  for (const value of ['SITE', 'external-site', 'unknown', '', null, undefined, {}, 1]) assert.equal(onboarding.isOnboardingGoal(value), false);
});

test('reload restores saved choice unless an explicit safe entry intent overrides it', () => {
  for (const value of ['site', 'external', 'guests', 'planner']) {
    assert.equal(onboarding.getInitialOnboardingGoal('/dashboard', value), value);
    assert.equal(onboarding.getInitialOnboardingGoal('', value), value);
  }
  assert.equal(onboarding.getInitialOnboardingGoal('/builder?template=romantic&style=soft', 'planner'), 'site');
  assert.equal(onboarding.getInitialOnboardingGoal('/planner?goal=external', 'site'), 'external');
  assert.equal(onboarding.getInitialOnboardingGoal('/planner?goal=guests', 'site'), 'guests');
  assert.equal(onboarding.getInitialOnboardingGoal('/planner', 'guests'), 'planner');
  assert.equal(onboarding.getInitialOnboardingGoal('/dashboard', 'unknown'), 'site');
  assert.equal(onboarding.getInitialOnboardingGoal('/builder/other', 'external'), 'external');
});

test('destinations preserve builder template and resume context only for site choice', () => {
  const builder = '/builder?template=cinematic&style=cloud-garden&resume=draft-123#preview';
  assert.equal(onboarding.getOnboardingDestination('site', builder), builder);
  assert.equal(onboarding.getOnboardingDestination('external', builder), '/planner?goal=external');
  assert.equal(onboarding.getOnboardingDestination('guests', builder), '/planner?goal=guests');
  assert.equal(onboarding.getOnboardingDestination('planner', builder), '/planner');
  assert.equal(onboarding.getOnboardingDestination('site', '/planner?goal=external'), '/builder');
  assert.equal(onboarding.getOnboardingDestination('site', '/builder/other'), '/builder');
});

test('unsafe or auth-loop paths never become onboarding redirects or override a saved goal', () => {
  for (const value of ['https://evil.test/builder', '//evil.test/builder', '/\\evil.test/builder', '/builder\nLocation: evil', '/login?next=/builder', '/api/builder', '/auth/callback', '/signup']) {
    assert.equal(onboarding.getOnboardingDestination('site', value), '/builder', value);
    assert.equal(onboarding.getInitialOnboardingGoal(value, 'guests'), 'guests', value);
  }
});

test('goal saves require auth and reject invalid values before any database access', async () => {
  const unauth = profileHarness({ user: null });
  assert.equal((await unauth.route.PATCH(request({ onboarding_goal: 'site' }))).status, 401);
  assert.equal(unauth.adminCalls, 0);
  for (const value of ['SITE', '', {}, 7, undefined]) {
    const harness = profileHarness();
    assert.equal((await harness.route.PATCH(request({ onboarding_goal: value }))).status, 400);
    assert.equal(harness.adminCalls, 0);
  }
});

test('each goal persists only for caller without completing onboarding or mass-assigning role/payment/country', async () => {
  for (const goal of ['site', 'external', 'guests', 'planner']) {
    const harness = profileHarness({ existing: { onboarding_completed: false, account_type: 'couple', residence_country_code: 'PH', is_pro: false } });
    const response = await harness.route.PATCH(request({ onboarding_goal: goal, user_id: 'other', is_pro: true, payment_status: 'paid' }));
    assert.equal(response.status, 200);
    assert.equal(harness.writes[0].user_id, 'owner');
    assert.equal(harness.writes[0].onboarding_goal, goal);
    for (const field of ['account_type', 'onboarding_completed', 'is_pro', 'payment_status', 'residence_country_code']) {
      assert.equal(field in harness.writes[0], false, field);
    }
    const profile = (await response.json()).profile;
    assert.equal(profile.onboarding_completed, false);
    assert.equal(profile.residence_country_code, 'PH');
  }
});

test('omission preserves saved goal, null clears it, and existing account-role guards remain', async () => {
  const omitted = profileHarness({ existing: { onboarding_goal: 'guests' } });
  assert.equal((await omitted.route.PATCH(request({ residence_country_code: 'JP' }))).status, 200);
  assert.equal('onboarding_goal' in omitted.writes[0], false);
  const clear = profileHarness({ existing: { onboarding_goal: 'guests' } });
  assert.equal((await clear.route.PATCH(request({ onboarding_goal: null }))).status, 200);
  assert.equal(clear.writes[0].onboarding_goal, null);
  const lockedRole = profileHarness({ existing: { account_type: 'couple', onboarding_completed: true } });
  assert.equal((await lockedRole.route.PATCH(request({ onboarding_goal: 'site', account_type: 'supplier' }))).status, 409);
  assert.equal(lockedRole.writes.length, 0);
});

test('client profile helper sends a goal-only PATCH with bearer auth', async () => {
  const calls = [];
  const client = load('src/lib/account.ts', { '@/lib/template-use': { getTemplateUseIntent: () => null, hasTemplateUseIntent: () => false } }, {
    fetch: async (path, options) => {
      calls.push({ path, options });
      return new Response(JSON.stringify({ profile: { user_id: 'owner', onboarding_goal: 'external', onboarding_completed: false } }));
    },
  });
  const result = await client.updateClientAccountProfile('token', { onboarding_goal: 'external' });
  assert.equal(result.onboarding_completed, false);
  assert.equal(calls[0].path, '/api/account/profile');
  assert.equal(calls[0].options.method, 'PATCH');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer token');
  assert.deepEqual(JSON.parse(calls[0].options.body), { onboarding_goal: 'external' });
});

test('additive migration preserves existing data and RLS policies while enforcing optional enum', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE authenticated;
      CREATE TABLE public.user_app_profiles(user_id text PRIMARY KEY, account_type text, onboarding_completed boolean, residence_country_code text, is_pro boolean);
      ALTER TABLE public.user_app_profiles ENABLE ROW LEVEL SECURITY;
      CREATE POLICY own_profile ON public.user_app_profiles FOR ALL TO authenticated USING (user_id = current_setting('app.uid',true)) WITH CHECK (user_id = current_setting('app.uid',true));
      GRANT SELECT,INSERT,UPDATE ON public.user_app_profiles TO authenticated;
      INSERT INTO public.user_app_profiles VALUES ('owner','couple',false,'PH',false),('other','supplier',true,NULL,true);
    `);
    const before = (await db.query('SELECT * FROM pg_policies WHERE tablename=\'user_app_profiles\'')).rows;
    const file = fs.readdirSync('supabase/migrations').find(name => name.endsWith('_account_onboarding_goal.sql'));
    const sql = fs.readFileSync(`supabase/migrations/${file}`, 'utf8');
    await db.exec(sql); await db.exec(sql);
    const after = (await db.query('SELECT * FROM pg_policies WHERE tablename=\'user_app_profiles\'')).rows;
    assert.deepEqual(after, before);
    const profiles = (await db.query('SELECT * FROM public.user_app_profiles ORDER BY user_id')).rows;
    assert.equal(profiles.length,2);
    const owner = profiles.find(profile => profile.user_id === 'owner');
    const other = profiles.find(profile => profile.user_id === 'other');
    assert.equal(owner.residence_country_code,'PH'); assert.equal(owner.onboarding_goal,null);
    assert.equal(other.is_pro,true); assert.equal(other.onboarding_completed,true);
    await db.exec("SET ROLE authenticated; SET app.uid='owner'");
    for (const goal of ['site','external','guests','planner',null]) {
      await db.query('UPDATE public.user_app_profiles SET onboarding_goal=$1 WHERE user_id=\'owner\'', [goal]);
      assert.equal((await db.query('SELECT onboarding_goal FROM public.user_app_profiles')).rows[0].onboarding_goal, goal);
    }
    await assert.rejects(db.exec("UPDATE public.user_app_profiles SET onboarding_goal='invalid' WHERE user_id='owner'"), /check constraint/);
    assert.equal((await db.query("UPDATE public.user_app_profiles SET onboarding_goal='site' WHERE user_id='other' RETURNING user_id")).rows.length,0);
    await assert.rejects(db.exec("INSERT INTO public.user_app_profiles(user_id,onboarding_goal) VALUES ('victim','site')"), /row-level security/);
  } finally { await db.close(); }
});
