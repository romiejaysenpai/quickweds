import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import ts from 'typescript';
import { PGlite } from '@electric-sql/pglite';

const designs = JSON.parse(fs.readFileSync('src/lib/istudio-designs.json', 'utf8'));
const additionalSql = fs.readFileSync('supabase/migrations/20270101193829_invitation_style_access.sql', 'utf8');
const additionalStyles = Array.from(additionalSql.matchAll(/'([a-z0-9-]+)'/g), match => match[1]);
function serverModule(name, mocks) {
    const file = new URL('../src/lib/' + name + '.ts', import.meta.url);
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
    }).outputText;
    const exports = {}, require = createRequire(file);
    vm.runInNewContext(source, {
        exports, console, process: { env: {} },
        require(id) {
            if (id === 'server-only') return {};
            if (Object.hasOwn(mocks, id)) return mocks[id];
            if (id === 'crypto' || id === './istudio-designs.json') return require(id);
            throw Error('Unexpected dependency ' + id);
        },
    });
    return exports;
}

function planDb(error, wedding = {}, profile = {}) {
    return {
        rpc: async () => ({ error, data: error ? null : { hasPro: false } }),
        from(table) {
            const filters = {};
            return {
                select() { return this; },
                eq(k, v) { filters[k] = v; return this; },
                is(k, v) { filters[k] = v; return this; },
                async maybeSingle() {
                    if (table === 'weddings') {
                        assert.deepEqual(filters, { id: 'site', deleted_at: null });
                        return { data: { user_id: 'owner', template_style: designs[0].id, ...wedding } };
                    }
                    assert.equal(table, 'user_app_profiles');
                    assert.deepEqual(filters, { user_id: 'owner' });
                    return { data: profile };
                },
            };
        },
    };
}

test('Only a missing plan RPC permits stored Signature purchases for edits and check-in', async () => {
    const { getWeddingFeatureAccess, requireProFeature } = serverModule('monetization-server', {
        '@/lib/supabase-admin': {}, '@/lib/monetization': {}, '@/lib/planner-limits': {}, '@/lib/redis': {},
    });
    const publish = { feature: 'publish', style: designs[0].id };
    for (const err of [
        { code: 'PGRST202', message: 'Could not find the function public.quickweds_plan_status(p_wedding) in the schema cache' },
        { code: '42883', message: 'function public.quickweds_plan_status(text) does not exist' },
    ]) {
        const paid = planDb(err, {}, { is_pro: true });
        assert.equal(new Set(additionalStyles).size, 21);
        for (const style of additionalStyles) {
            assert.equal((await getWeddingFeatureAccess(paid, 'site', { ...publish, style })).hasPro, true);
            assert.equal((await getWeddingFeatureAccess(planDb(err), 'site', { ...publish, style })).hasPro, false);
        }
        assert.equal((await getWeddingFeatureAccess(paid, 'site', publish)).hasPro, true);
        assert.equal(await requireProFeature(paid, 'site', 'check-in'), true);
        assert.equal(await requireProFeature(planDb(err, { payment_status: 'paid' }), 'site', 'check-in'), true);
        assert.equal(await requireProFeature(planDb(err), 'site', 'check-in'), false);
        assert.equal(await requireProFeature(planDb(err, { deleted_at: 'removed', is_premium: true }), 'site', 'check-in'), false);
        await assert.rejects(requireProFeature(paid, 'site'), err);
        await assert.rejects(requireProFeature(planDb(err, { template_style: 'other', is_premium: true }), 'site', 'check-in'), err);
        await assert.rejects(getWeddingFeatureAccess(paid, 'site', { ...publish, style: 'cinematic-istudio-unknown' }), err);
    }
    assert.equal(await requireProFeature(planDb(null, { is_premium: true }), 'site', 'check-in'), false);
    for (const err of [
        { code: '42501', message: 'permission denied for function public.quickweds_plan_status(text)' },
        { code: '42883', message: 'function public.helper(text) does not exist' },
    ]) {
        await assert.rejects(requireProFeature(planDb(err, { is_premium: true }), 'site', 'check-in'), err);
    }
});

test('QR pass requires attendance, seat finder and both saved credentials, preserving the RSVP edit link', async () => {
    const messages = [];
    const { sendRsvpNotifications } = serverModule('rsvp-notifications', {
        '@/lib/email': { sendEmail: async email => { messages.push(email.react); return { success: true }; } },
        '@/emails/quickweds-transactional': { getGuestConfirmationReact: values => values },
        '@/lib/rate-limiter': { sanitizeEmail: v => v }, '@/lib/url-safety': {},
        '@/lib/site-url': { getPublicAppUrl: () => 'https://example.test' },
        '@/lib/wedding-slugs': { getWeddingPublicUrl: () => 'https://example.test/site' },
    });
    for (const patch of [{}, { wedding: { seat_finder_enabled: false } }, { attendance: 'No' }, { guestCode: '' }, { seatLookupToken: '' }]) {
        await sendRsvpNotifications({}, {
            weddingId: 'site', wedding: {}, attendance: 'Yes', guestName: 'Test', guestEmail: 'guest@example.test',
            guestCode: 'ABC-123456', seatLookupToken: 'synthetic', manageRsvpUrl: '/edit', ...patch,
        });
    }
    assert.equal(messages.length, 5);
    assert.equal(messages[0].checkInUrl, 'https://example.test/seat/synthetic');
    assert.ok(messages.slice(1).every(message => !message.checkInUrl));
    assert.ok(messages.every(message => message.manageRsvpUrl === '/edit'));
});

test('Legacy Signature guard protects public styles, including transfers, and leaves private drafts and refunds usable', async () => {
    const db = new PGlite();
    try {
        await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated;
            CREATE FUNCTION public.is_service_role_caller() RETURNS boolean LANGUAGE sql AS 'SELECT false';
            CREATE TABLE user_app_profiles(user_id text PRIMARY KEY, is_pro boolean, payment_status text);
            CREATE TABLE weddings(id text PRIMARY KEY, user_id text, template text, template_style text,
                planner_only boolean, deleted_at timestamptz, is_published boolean, is_premium boolean, payment_status text);
            INSERT INTO weddings(id,user_id,is_published) VALUES ('draft','owner',false),('existing','owner',true);
            UPDATE weddings SET is_premium=true WHERE id='existing';`);
        const sql = fs.readFileSync('supabase/migrations/20261222201528_istudio_invitation_styles.sql', 'utf8');
        await db.exec(sql);
        await db.exec(sql);
        await db.exec(additionalSql);
        await db.exec(additionalSql);
        for (const id of [...designs.map(design => design.id), ...additionalStyles]) {
            await assert.rejects(db.query("UPDATE weddings SET template_style=$1,is_premium=true WHERE id='draft'", [id]), /premium_template_required/);
        }
        await db.query("UPDATE weddings SET template_style=$1,planner_only=true WHERE id='draft'", [designs[0].id]);
        await assert.rejects(db.exec("UPDATE weddings SET planner_only=false WHERE id='draft'"), /premium_template_required/);
        await db.exec("INSERT INTO user_app_profiles VALUES ('owner',false,'paid'); UPDATE weddings SET planner_only=false WHERE id='draft'");
        await db.query("UPDATE weddings SET template_style=$1 WHERE id='existing'", [designs[0].id]);
        await assert.rejects(db.exec("UPDATE weddings SET user_id='new-owner' WHERE id='existing'"), /premium_template_required/);
        await db.exec("UPDATE user_app_profiles SET payment_status='refunded'; UPDATE weddings SET is_premium=false,payment_status='refunded'");
        await assert.rejects(db.query("UPDATE weddings SET template_style=$1 WHERE id='existing'", [designs[1].id]), /premium_template_required/);
    } finally {
        await db.close();
    }
});
