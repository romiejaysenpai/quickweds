import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
// Never inherit production email credentials or load a live Supabase client.
const testProcess = { env: { RSVP_ACCESS_SECRET: 'external-rsvp-synthetic-secret', NEXT_PUBLIC_APP_URL: 'https://example.test' } };
function load(file, mocks) {
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    }).outputText;
    const loadedModule = { exports: {} };
    vm.runInNewContext(source, {
        module: loadedModule, exports: loadedModule.exports, Buffer, console, process: testProcess, URL, URLSearchParams, Response,
        require(name) {
            if (name in mocks) return mocks[name];
            if (name === 'server-only') return {};
            if (name.startsWith('@/')) return load(`src/${name.slice(2)}.ts`, mocks);
            return require(name);
        },
    }, { filename: file });
    return loadedModule.exports;
}

const privateWedding = {
    id: 'external-wedding', user_id: 'synthetic-owner', bride_name: 'Alexandra', groom_name: 'Christopher',
    planner_only: true, rsvp_page_enabled: true, deleted_at: null,
    external_website_url: 'https://couple.example.test/', wedding_date: '2099-12-18', rsvp_deadline: '2099-11-18',
    rsvp_events: [], rsvp_allow_plus_ones: false, rsvp_allow_children: false, rsvp_search_guest_list: true,
};
const submission = { weddingId: privateWedding.id, guestName: 'Synthetic Guest', guestEmail: 'guest@example.test', attendance: 'Yes', numGuests: 1 };
const request = body => ({ json: async () => body });

// This stub applies the resolver's actual publication/deletion filters and SELECT
// projection. RSVP writes persist between requests and enforce update predicates.
function database(overrides = {}, guests = []) {
    const state = { wedding: { ...privateWedding, ...overrides }, guests: guests.map(row => ({ ...row })), writes: [], reads: [] };
    const project = (row, columns) => !row ? null : columns === '*' ? { ...row } : Object.fromEntries(columns.split(',').map(key => key.trim()).filter(key => key in row).map(key => [key, row[key]]));
    return {
        state,
        from(table) {
            let columns = '*', mode = 'read', payload, cap = Infinity, start = 0;
            const predicates = [];
            function execute() {
                const source = table === 'weddings' ? [state.wedding] : table === 'rsvps' ? state.guests : table === 'user_app_profiles' ? [{ user_id: 'synthetic-owner', is_pro: true }] : [];
                const rows = source.filter(row => predicates.every(predicate => predicate(row))).slice(start, cap);
                if (mode === 'insert') {
                    const row = { id: `synthetic-rsvp-${state.guests.length + 1}`, ...payload };
                    if (table === 'rsvps') state.guests.push(row);
                    state.writes.push({ table, mode, payload: { ...payload } });
                    return [project(row, columns)];
                }
                if (mode === 'update') {
                    for (const row of rows) Object.assign(row, payload);
                    if (rows.length) state.writes.push({ table, mode, payload: { ...payload } });
                    return rows.map(row => project(row, columns));
                }
                state.reads.push(table);
                return rows.map(row => project(row, columns));
            }
            const q = {
                select(value = '*') { columns = value; return q; },
                eq(key, value) { predicates.push(row => row[key] === value); return q; },
                is(key, value) { predicates.push(row => (row[key] ?? null) === value); return q; },
                ilike(key, value) { predicates.push(row => String(row[key] || '').toLowerCase() === value.toLowerCase()); return q; },
                or() { predicates.push(row => String(row.guest_name || '').includes('Synthetic')); return q; },
                order() { return q; },
                range(first, last) { start = first; cap = last + 1; return q; },
                limit(value) { cap = value; return q; },
                insert(value) { mode = 'insert'; payload = value; return q; },
                update(value) { mode = 'update'; payload = value; return q; },
                maybeSingle: async () => ({ data: execute()[0] || null, error: null }),
                single: async () => ({ data: execute()[0] || null, error: null }),
                then(resolve, reject) { return Promise.resolve({ data: execute(), error: null }).then(resolve, reject); },
            };
            return q;
        },
    };
}

function integration(db) {
    const cache = new Map();
    const invalidations = [];
    let authorized = true;
    const redis = {
        redisJsonGet: async key => cache.get(key) || null,
        redisJsonSet: async (key, value) => { cache.set(key, value); },
        redisDel: async key => { invalidations.push(key); cache.delete(key); },
    };
    const counters = load('src/lib/dashboard-counters.ts', { '@/lib/redis': redis });
    const mocks = {
        'next/server': { NextResponse: { json: (data, options) => Response.json(data, options) } },
        '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
        '@/lib/rate-limit': { createRateLimitMiddleware: () => ({ check: async () => ({ limited: false, headers: {} }) }), getClientIP: () => 'synthetic-ip', sanitizeWeddingId: value => value, sanitizeInput: value => String(value || ''), sanitizeEmail: value => String(value || '').trim().toLowerCase() },
        '@/lib/rate-limiter': { sanitizeWeddingId: value => value },
        '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => ({ user: { id: 'synthetic-owner' }, rateLimitHeaders: {} }) },
        '@/lib/wedding-access': { getWeddingAccess: async (_db, _user, id) => ({ wedding: id === db.state.wedding.id ? db.state.wedding : null, canManage: authorized }) },
        '@/lib/dashboard-counters': counters,
        '@/lib/seat-finder': { makeSeatLookupToken: () => 'synthetic-seat', makeGuestCode: () => 'SYNTHETIC' },
        '@/lib/rsvp-notifications': { sendRsvpNotifications: async () => ({ success: true }) },
    };
    const dashboard = load('src/app/api/dashboard/counters/route.ts', mocks).GET;
    return {
        submit: load('src/app/api/public/rsvp/route.ts', mocks).POST,
        dashboard: id => dashboard({ nextUrl: new URL(`https://example.test/api/dashboard/counters?weddingId=${id || db.state.wedding.id}`) }),
        denyAccess() { authorized = false; },
        invalidations,
    };
}

test('saved RSVP flows from submission into owner counters and a verified decline clears stale cached counts', async () => {
    const db = database({}, [{ id: 'other-party', wedding_id: 'other-wedding', attendance: 'Yes', num_guests: 20 }]);
    const app = integration(db);
    const before = await (await app.dashboard()).json();
    assert.equal(before.counters.totalRsvps, 0);
    const response = await app.submit(request(submission));
    assert.equal(response.status, 200);
    const receipt = await response.json();
    assert.equal(db.state.guests.filter(row => row.wedding_id === privateWedding.id).length, 1);
    assert.equal(app.invalidations.length, 1);
    const confirmed = await (await app.dashboard()).json();
    assert.equal(confirmed.counters.confirmed, 1);
    assert.equal(confirmed.counters.totalGuests, 1);
    assert.equal(confirmed.counters.pending, 0);
    const decline = await app.submit(request({ ...submission, rsvpId: receipt.rsvpId, accessToken: receipt.accessToken, attendance: 'No', numGuests: 0 }));
    assert.equal(decline.status, 200);
    assert.equal(app.invalidations.length, 2);
    const updated = await (await app.dashboard()).json();
    assert.equal(updated.counters.confirmed, 0);
    assert.equal(updated.counters.declined, 1);
    assert.equal(updated.counters.totalGuests, 0);
    assert.equal(updated.counters.totalRsvps, 1);
    assert.equal(db.state.guests.find(row => row.id === 'other-party').num_guests, 20);
});

test('dashboard denies non-managers and unknown weddings before reading private counters', async () => {
    const db = database();
    const app = integration(db);
    app.denyAccess();
    assert.equal((await app.dashboard()).status, 403);
    assert.equal((await app.dashboard('foreign-wedding')).status, 404);
    assert.equal(db.state.reads.includes('rsvps'), false);
});

test('dashboard separates 74 confirmed guests from 68 confirmed invitations on fresh and cached reads', async () => {
    const rows = [
        ...Array.from({ length: 68 }, (_, i) => ({
            rsvp_status: 'confirmed', attendance: 'Yes', num_guests: i < 6 ? 2 : 1,
        })),
        { rsvp_status: 'pending', attendance: 'Yes', num_guests: 1 },
        { rsvp_status: 'declined', attendance: 'No', num_guests: 1 },
    ];
    const db = database({}, rows.map(row => ({ ...row, wedding_id: privateWedding.id })));
    const app = integration(db);
    for (let read = 0; read < 2; read++) {
        const { counters } = await (await app.dashboard()).json();
        assert.equal(counters.totalGuests, 74);
        assert.equal(counters.confirmed, 68);
        assert.equal(counters.pending, 1);
        assert.equal(counters.declined, 1);
        assert.equal(counters.totalRsvps, 70);
        assert.equal(counters.mealChoices['No Preference'], 74);
    }
    assert.equal(db.state.writes.length, 0);
});

test('manual, legacy and named plus-ones count once and conflicting declines stay out', () => {
    const { summarizeDashboardRsvps } = load('src/lib/guest-counts.ts', {});
    const pair = { plus_one_allowed: true, plus_one_name: 'Companion', plus_one_rsvp_status: 'confirmed' };
    const counts = summarizeDashboardRsvps([
        { ...pair, num_guests: 2, rsvp_status: 'confirmed_manual' },
        { ...pair, num_guests: 1, attendance: 'Yes' },
        { ...pair, num_guests: 1, attendance: 'Yes', plus_one_rsvp_status: 'declined' },
        { rsvp_status: 'declined', attendance: 'Yes', num_guests: 4 },
        { rsvp_status: 'confirmed', attendance: 'No', num_guests: 5 },
    ]);
    assert.equal(counts.totalGuests, 5);
    assert.equal(counts.confirmed, 3);
    assert.equal(counts.declined, 2);
});
