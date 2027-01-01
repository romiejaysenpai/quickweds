import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const guestCounts = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/guest-counts.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: guestCounts });

const routeFile = 'src/app/api/planner/load/route.ts';
const request = { url: 'https://example.test/api/planner/load?weddingId=wedding' };
const owner = { id: 'owner', email: 'owner@example.test', email_confirmed_at: '2026-01-01' };
const wedding = {
  id: 'wedding', user_id: owner.id, deleted_at: null,
  stripe_payment_intent_id: 'synthetic-payment', stripe_checkout_session_id: 'synthetic-checkout',
  payment_amount: 123, planner_calendar_token: 'synthetic-calendar-token',
};
const listTables = [
  'planner_payment_milestones', 'planner_tasks', 'planner_budgets', 'planner_vendors', 'planner_events',
  'planner_food_drinks', 'planner_google_calendar_connections', 'planner_honeymoon_items', 'rsvps',
];
const privateReads = ['user_app_profiles', 'entourage_invitations', ...listTables, 'usage'];

function gate() {
  let release;
  const promise = new Promise(resolve => { release = resolve; });
  return { promise, release };
}

const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture({ user = owner, collaborator = { status: 'accepted', role: 'partner' },
  authGate, weddingGate, collaboratorGate, readGate, resultFor, usageError } = {}) {
  const queries = [];
  const started = [];
  const usage = { tasks: 4, guestEmailCount: 7 };
  const profile = { is_pro: true, plan_type: 'planner_pro', payment_status: 'paid' };
  const db = { from(table) {
    const entry = { table, filters: [], columns: '', limit: null };
    queries.push(entry);
    const execute = async () => {
      started.push(table);
      if (table === 'weddings') {
        await weddingGate?.promise;
        return { data: wedding, error: null };
      }
      if (table === 'wedding_collaborators') {
        await collaboratorGate?.promise;
        return { data: collaborator, error: null };
      }
      await readGate?.promise;
      const override = resultFor?.(entry);
      if (override) return override;
      const data = table === 'user_app_profiles' ? profile
        : table === 'planner_google_calendar_connections'
          ? { connected_at: 'connected', last_synced_at: 'synced', google_calendar_id: 'calendar' }
          : table === 'rsvps' ? [
            { num_guests: 2, rsvp_status: 'confirmed' },
            { num_guests: 3, rsvp_status: 'confirmed_manual' },
            { num_guests: 0, attendance: 'Yes' },
            { num_guests: 9, rsvp_status: 'declined', attendance: 'Yes' },
            { num_guests: 4, rsvp_status: 'pending', attendance: 'Yes' },
          ] : [{ id: table }];
      return { data, error: null };
    };
    const query = {
      select(columns) { entry.columns = columns; return query; },
      eq(key, value) { entry.filters.push(['eq', key, value]); return query; },
      is(key, value) { entry.filters.push(['is', key, value]); return query; },
      order(key, options) { entry.order = [key, options]; return query; },
      limit(value) { entry.limit = value; return query; },
      maybeSingle: execute,
      then(resolve, reject) { return execute().then(resolve, reject); },
    };
    return query;
  } };
  const mocks = {
    '@/lib/guest-counts': guestCounts,
    'next/server': { NextResponse: { json: (data, options) => Response.json(data, options) } },
    '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => { await authGate?.promise; return { user }; } },
    '@/lib/admin': { isKnownAdminEmail: () => false },
    '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
    '@/lib/planner-limits': { EMPTY_PLANNER_USAGE: {}, getPlannerUsage: async (client, weddingId) => {
      assert.equal(client, db);
      assert.equal(weddingId, wedding.id);
      started.push('usage');
      await readGate?.promise;
      if (usageError) throw usageError;
      return usage;
    } },
  };
  const compiled = ts.transpileModule(fs.readFileSync(routeFile, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = { exports: {} };
  const logs = [];
  vm.runInNewContext(compiled, {
    module: loaded, exports: loaded.exports, URL,
    console: { warn: (...args) => logs.push(args), error: (...args) => logs.push(args) },
    require(name) { assert.ok(name in mocks, `Unexpected dependency: ${name}`); return mocks[name]; },
  }, { filename: routeFile });
  return { GET: loaded.exports.GET, queries, started, usage, profile, logs };
}

test('independent planner reads launch together only after authentication and wedding access', async () => {
  const authGate = gate();
  const weddingGate = gate();
  const readGate = gate();
  const f = fixture({ authGate, weddingGate, readGate });
  const responsePromise = f.GET(request);
  try {
    await flush();
    assert.deepEqual(f.started, []);
    authGate.release();
    await flush();
    assert.deepEqual(f.started, ['weddings']);
    weddingGate.release();
    await flush();
    // None of these requests has completed: serial waves would launch only the profile.
    assert.deepEqual([...f.started].sort(), ['weddings', ...privateReads].sort());
  } finally {
    authGate.release();
    weddingGate.release();
    readGate.release();
    await responsePromise;
  }
  const response = await responsePromise;
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.accountProfile, f.profile);
  assert.deepEqual(body.planUsage, f.usage);
  assert.equal(body.confirmedGuests, 6);
  assert.equal(body.wedding.planner_calendar_token, wedding.planner_calendar_token);
  for (const [field, table] of [
    ['tasks', 'planner_tasks'], ['budgets', 'planner_budgets'], ['vendors', 'planner_vendors'],
    ['events', 'planner_events'], ['foodDrinks', 'planner_food_drinks'],
    ['honeymoonItems', 'planner_honeymoon_items'], ['entourageInvitations', 'entourage_invitations'],
  ]) assert.deepEqual(body[field], [{ id: table }]);
  assert.deepEqual(body.googleCalendar, { connected: true, connectedAt: 'connected', lastSyncedAt: 'synced', calendarId: 'calendar' });
  for (const query of f.queries.filter(q => listTables.includes(q.table) || q.table === 'entourage_invitations')) {
    assert.ok(query.filters.some(([op, key, value]) => op === 'eq' && key === 'wedding_id' && value === wedding.id));
  }
  assert.ok(f.queries.find(q => q.table === 'weddings').filters.some(([op, key, value]) => op === 'is' && key === 'deleted_at' && value === null));
});

test('collaborator reads wait for accepted access and keep owner profile and viewer calendar scopes', async () => {
  const collaboratorGate = gate();
  const readGate = gate();
  const user = { ...owner, id: 'partner', email: ' PARTNER@example.test ' };
  const f = fixture({ user, collaboratorGate, readGate });
  const responsePromise = f.GET(request);
  try {
    await flush();
    assert.deepEqual(f.started, ['weddings', 'wedding_collaborators']);
    collaboratorGate.release();
    await flush();
    assert.deepEqual([...f.started].sort(), ['weddings', 'wedding_collaborators', ...privateReads].sort());
  } finally {
    collaboratorGate.release();
    readGate.release();
    await responsePromise;
  }
  const body = await (await responsePromise).json();
  assert.equal(body.accessRole, 'partner');
  for (const key of ['stripe_payment_intent_id', 'stripe_checkout_session_id', 'payment_amount', 'planner_calendar_token']) {
    assert.ok(!(key in body.wedding));
    assert.ok(key in wedding, 'redaction must not mutate original wedding');
  }
  assert.ok(f.queries.find(q => q.table === 'user_app_profiles').filters.some(([, key, value]) => key === 'user_id' && value === 'owner'));
  assert.ok(f.queries.find(q => q.table === 'planner_google_calendar_connections').filters.some(([, key, value]) => key === 'user_id' && value === 'partner'));
  assert.ok(f.queries.find(q => q.table === 'wedding_collaborators').filters.some(([, key, value]) => key === 'email' && value === 'partner@example.test'));
});

test('unverified, pending and denied collaborators never start private reads', async () => {
  for (const [confirmed, collaborator, role] of [
    [null, { status: 'accepted', role: 'partner' }, 'denied'],
    ['2026-01-01', { status: 'pending', role: 'partner' }, 'pending'],
    ['2026-01-01', null, 'denied'],
  ]) {
    const f = fixture({ user: { ...owner, id: 'outsider', email_confirmed_at: confirmed }, collaborator });
    const response = await f.GET(request);
    assert.equal(response.status, 403);
    assert.equal((await response.json()).accessRole, role);
    assert.deepEqual(f.started, confirmed ? ['weddings', 'wedding_collaborators'] : ['weddings']);
  }
});

test('coordinators still cannot read entourage invitations', async () => {
  const f = fixture({ user: { ...owner, id: 'coordinator' }, collaborator: { status: 'accepted', role: 'coordinator' } });
  const response = await f.GET(request);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).entourageInvitations, []);
  assert.ok(!f.queries.some(q => q.table === 'entourage_invitations'));
});

test('parallel reads preserve optional-schema fallbacks and legacy entourage projection', async () => {
  const missing = { code: '42703', message: 'column does not exist' };
  const f = fixture({ resultFor: q => {
    if (q.table === 'user_app_profiles' || q.table === 'planner_tasks' || q.table === 'planner_google_calendar_connections') return { data: null, error: missing };
    if (q.table === 'entourage_invitations' && q.columns.includes('card_theme')) return { data: null, error: missing };
  } });
  const response = await f.GET(request);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.accountProfile, null);
  assert.deepEqual(body.tasks, []);
  assert.deepEqual(body.googleCalendar, { connected: false });
  assert.deepEqual(body.entourageInvitations, [{ id: 'entourage_invitations' }]);
  const invitations = f.queries.filter(q => q.table === 'entourage_invitations');
  assert.equal(invitations.length, 2);
  assert.ok(!invitations[1].columns.includes('card_theme'));
  assert.ok(invitations.every(q => q.limit === 500));
});

test('database and usage failures keep the existing safe 500 response', async () => {
  const failure = { code: '42501', message: 'synthetic private detail' };
  for (const options of [
    { resultFor: q => q.table === 'planner_budgets' ? { data: null, error: failure } : null },
    { usageError: failure },
  ]) {
    const f = fixture(options);
    const response = await f.GET(request);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      error: 'Unable to load planner data.', code: 'planner_load_failed', accessRole: 'denied',
    });
    assert.equal(f.logs.length, 1);
  }
});

test('coordinator finance grants control projections, budget and installment reads', async () => {
  for (const enabled of [undefined, false, true]) {
    const f = fixture({
      user: { ...owner, id: 'coordinator' },
      collaborator: { status: 'accepted', role: 'coordinator', can_manage_finances: enabled },
    });
    const body = await (await f.GET(request)).json();
    assert.equal(body.canManageFinances, enabled === true);
    assert.equal(f.queries.find(q => q.table === 'planner_vendors').columns, enabled ? '*' : 'id, role, name, email, phone');
    assert.equal(f.queries.some(q => q.table === 'planner_budgets'), enabled === true);
    assert.equal(f.queries.some(q => q.table === 'planner_payment_milestones'), enabled === true);
    assert.equal(body.milestones.length, enabled ? 1 : 0);
    assert.equal(body.budgets.length, enabled ? 1 : 0);
  }
});

test('a truncated installment result cannot be mistaken for a complete balance', async () => {
  const f = fixture({ resultFor: q => q.table === 'planner_payment_milestones' ? { data: [], count: 2 } : null });
  assert.equal((await (await f.GET(request)).json()).milestones, null);
});
