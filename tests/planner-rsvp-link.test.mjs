import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
const require = createRequire(import.meta.url);
function load(file, mocks = {}) {
    const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    const loadedModule = { exports: {} };
    vm.runInNewContext(code, { module: loadedModule, exports: loadedModule.exports, Buffer, URL, URLSearchParams, Response, console,
        process: { env: { RSVP_ACCESS_SECRET: 'test-only-private-key', NEXT_PUBLIC_APP_URL: 'https://example.test' } },
        require(name) { if (name in mocks) return mocks[name]; if (name === 'server-only') return {}; return require(name); } });
    return loadedModule.exports;
}
const capability = load('src/lib/rsvp-access.ts');
function setup({ authenticated = true, canManage = true, found = true, email = null } = {}) {
    const filters = [];
    let reads = 0;
    const db = { from(table) {
        assert.equal(table, 'rsvps'); reads++;
        const query = { select: () => query, eq(k, v) { filters.push([k,v]); return query; }, maybeSingle: async () => ({ data: found ? { id: 'guest1', guest_email: email } : null, error: null }) };
        return query;
    } };
    const route = load('src/app/api/planner/guests/access/route.ts', {
        'next/server': { NextResponse: { json: (body, options) => Response.json(body, options) } },
        '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => authenticated ? { user: { id: 'user1' } } : { response: Response.json({}, { status: 401 }) } },
        '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
        '@/lib/wedding-access': { getWeddingAccess: async (_, user, weddingId, options) => { assert.equal(user.id, 'user1'); assert.equal(weddingId, 'wedding1'); assert.deepEqual(Array.from(options.collaboratorRoles), ['partner', 'coordinator']); return { wedding: { id: weddingId }, canManage }; } },
        '@/lib/rate-limiter': { sanitizeWeddingId: value => value },
        '@/lib/rsvp-access': capability,
    });
    return { route, filters, reads: () => reads };
}
const request = (patch = {}) => ({ json: async () => ({ weddingId: 'wedding1', id: 'guest1', ...patch }) });
test('planner creates private RSVP capability without email and scopes guest lookup to wedding', async () => {
    const { route, filters } = setup();
    const response = await route.POST(request());
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const body = await response.json();
    assert.equal(body.expiresIn, 1800);
    const url = new URL(body.manageRsvpUrl);
    assert.equal(url.search, '');
    const token = new URLSearchParams(url.hash.slice(1)).get('token');
    assert.equal(capability.verifyRsvpAccessToken(token, 'wedding1', 'guest1', ''), true);
    assert.equal(capability.verifyRsvpAccessToken(token, 'other-wedding', 'guest1', ''), false);
    assert.equal(capability.verifyRsvpAccessToken(token, 'wedding1', 'guest1', 'changed@example.test'), false);
    assert.deepEqual(filters, [['id', 'guest1'], ['wedding_id', 'wedding1']]);
});
test('unauthenticated and non-managing callers cannot read guest data or obtain capabilities', async () => {
    for (const options of [{ authenticated: false }, { canManage: false }]) {
        const { route, reads } = setup(options);
        const response = await route.POST(request());
        assert.equal(response.status, options.authenticated === false ? 401 : 403);
        assert.equal(reads(), 0);
        assert.equal((await response.json()).manageRsvpUrl, undefined);
    }
});
test('missing or cross-wedding guest cannot obtain capability', async () => {
    const { route } = setup({ found: false });
    const response = await route.POST(request());
    assert.equal(response.status, 404);
    assert.equal((await response.json()).manageRsvpUrl, undefined);
});
test('custom group migration preserves existing rows and accepts bounded custom labels', async () => {
    const { PGlite } = require('@electric-sql/pglite');
    const db = new PGlite();
    try {
        await db.exec("create table rsvps(id int primary key, guest_group text constraint rsvps_guest_group_check check(guest_group in ('vip'))); insert into rsvps values(1,'vip')");
        await db.exec(fs.readFileSync('supabase/migrations/20261207171613_allow_custom_guest_groups.sql', 'utf8'));
        await db.query('insert into rsvps values(2,$1)', ['Bridesmaid / Groomsmen']);
        assert.equal((await db.query('select guest_group from rsvps where id=1')).rows[0].guest_group, 'vip');
        await assert.rejects(db.query('insert into rsvps values(3,$1)', ['x'.repeat(81)]));
        await db.exec('insert into rsvps values(4,null)');
    } finally { await db.close(); }
});
