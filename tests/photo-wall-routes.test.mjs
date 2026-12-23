import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { load, NextRequest } from './fixtures/photo-wall.mjs';

function fixture() {
    const wedding = { id: 'wed1', user_id: 'owner', deleted_at: null, planner_only: false };
    const user = { id: 'owner' };
    const account = { user_id: wedding.user_id, is_pro: false };
    const day = { wedding_id: wedding.id, photo_upload_enabled: true };
    const sharing = { wedding_id: wedding.id, code: 'TABLE1', id: randomUUID(), is_active: true };
    const wish = { wedding_id: wedding.id, id: randomUUID() };
    const wall = { id: randomUUID(), wedding_id: wedding.id, expires_at: '2099-01-01', paused: false };
    const settings = { disposable_camera_enabled: true, reveal_datetime: null, pro: true };
    const slides = [
        { id: randomUUID(), path: 'guest-uploads/wed1/a.jpg', featured: true, caption: 'private' },
        { id: randomUUID(), path: 'guest-uploads/wed2/b.jpg', featured: false },
    ];
    const downloads = [];
    const db = {
        from(table) {
            const row = { photo_walls: wall, weddings: wedding, user_app_profiles: account, wedding_day_settings: day, photo_sharing_codes: sharing, guest_book: wish }[table];
            assert.ok(row, table);
            const filters = [];
            let patch;
            return {
                select() { return this; },
                update(fields) { patch = fields; return this; },
                upsert(fields) { patch = fields; return this; },
                single() { return this.maybeSingle(); },
                eq(key, value) { filters.push(() => row[key] === value); return this; },
                async in(key, values) { return { data: filters.every(check => check()) && values.includes(row[key]) ? [row] : [] }; },
                is(key, value) { return this.eq(key, value); },
                not(key, _, value) { filters.push(() => row[key] !== value); return this; },
                gt(key, value) { filters.push(() => row[key] > value); return this; },
                or() { return this; },
                order() { return this; },
                async limit() { return { data: filters.every(check => check()) ? [row] : [] }; },
                async maybeSingle() {
                    if (!filters.every(check => check())) return { data: null };
                    if (patch) Object.assign(row, patch);
                    return { data: row };
                },
            };
        },
        async rpc(name, args) {
            if (name === 'quickweds_plan_status') {
                assert.equal(args.p_wedding, wedding.id);
                return settings.planError ? { error: settings.planError } : { data: { hasPro: settings.pro, premiumFeatures: settings.legacy } };
            }
            if (name === 'quickweds_wall_website') return { data: null };
            assert.equal(name, 'quickweds_wall_frame');
            if (args.p_screen !== wall.screen_hash) return { data: null };
            return { data: {
                ...wall, photos: slides, bride: 'A', groom: 'B',
                screen_card: wall.screen_card && { ...wall.screen_card, wishes: [], wishes_enabled: true,
                    upload_code: wall.screen_code_id === sharing.id ? sharing.code : null },
                invite_code: wall.invite_code_id === sharing.id ? sharing.code : null,
            } };
        },
        storage: { from: bucket => ({ async download(path) {
            downloads.push([bucket, path]);
            const source = await sharp({ create: { width: 2400, height: 600, channels: 3, background: '#aff' } })
                .withMetadata({ exif: { IFD0: { Artist: 'Guest' } } }).jpeg().toBuffer();
            return { data: new Blob([source]) };
        } }) },
    };
    const portal = load('src/lib/photo-portal.ts');
    const api = load('src/lib/photo-wall-server.ts', { '@/lib/photo-portal': portal });
    const mocks = {
        '@/lib/photo-wall': load('src/lib/photo-wall.ts'),
        '@/lib/photo-wall-server': api,
        '@/lib/photo-portal': { ...portal, getPhotoPortalSettings: async () => settings },
        '@/lib/photo-path': load('src/lib/photo-path.ts'),
        '@/lib/photo-urls': {},
        '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
        '@/lib/monetization': {},
        '@/lib/redis': {},
        '@/lib/api-auth': { getRequestUser: async () => ({ user }) },
        '@/lib/admin': { isKnownAdminEmail: email => email === 'admin@example.test' },
        '@/lib/api-rate-limit': { getAuthenticatedRequest: async () => user.id ? { user } : { response: new Response(null, { status: 401 }) } },
        '@/lib/rate-limit': { ...load('src/lib/rate-limiter.ts'), createRateLimitMiddleware: () => ({ check: async () => ({ limited: false }) }) },
    };
    const hostRoute = load('src/app/api/photos/wall/route.ts', mocks);
    const weddingDay = load('src/app/api/wedding-day/settings/route.ts', mocks);
    const venue = load('src/app/api/public/photo-wall/route.ts', mocks);
    const post = body => new NextRequest('https://example.test/api', {
        method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' },
    });
    const host = (action, other = {}) => hostRoute.POST(post({ weddingId: wedding.id, action, wallId: wall.id, ...other }));
    const pair = code => venue.POST(post({ code }));
    const get = (cookie = '', photo = '') => venue.GET(new NextRequest(
        'https://example.test/api/public/photo-wall' + (photo ? '?photo=' + photo : ''), { headers: { cookie } },
    ));
    const dashboard = () => hostRoute.GET(new NextRequest('https://example.test/api/photos/wall?weddingId=wed1'));
    const summary = () => weddingDay.GET(new NextRequest('https://example.test/api/wedding-day/settings?weddingId=wed1&summaryOnly=1'));
    const enableDay = () => weddingDay.PATCH(post({ weddingId: wedding.id, is_enabled: true }));
    return { host, dashboard, summary, enableDay, pair, get, wall, user, settings, wedding, account, slides, day, sharing, downloads, api, wish };
}

test('verified admins can host a free wedding without changing the owner’s access', async () => {
    const { dashboard, host, pair, wall, user, settings, wedding, account } = fixture();
    settings.pro = false;
    wall.expires_at = '2000-01-01';
    user.email = 'admin@example.test';
    assert.equal((await (await dashboard()).json()).hasPro, false);
    assert.equal((await host('start', { role: 'admin', isAdmin: true, hasPro: true })).status, 402);
    user.email_confirmed_at = '2026-01-01';
    assert.equal((await (await dashboard()).json()).hasPro, true);

    // The same permission applies when a verified QuickWeds admin is not the wedding owner.
    user.id = 'site-admin';
    settings.planError = { code: '42501' };
    assert.equal((await (await dashboard()).json()).hasPro, true);
    wall.expires_at = '2099-01-01';
    const invitation = await host('pair');
    assert.equal(invitation.status, 200);
    assert.equal((await pair((await invitation.json()).pairingCode)).status, 200);
    assert.equal((await host('invite', { uploadCode: 'TABLE1' })).status, 200);
    settings.reveal_datetime = '2099-01-01';
    assert.equal((await host('pair')).status, 409);
    settings.reveal_datetime = null;
    wedding.planner_only = true;
    assert.equal((await host('pair')).status, 403);
    wedding.planner_only = false;

    user.email_confirmed_at = null;
    assert.equal((await host('pair')).status, 403);
    user.id = wedding.user_id;
    user.email = 'owner@example.test';
    user.email_confirmed_at = '2026-01-01';
    settings.planError = null;
    assert.equal((await host('pair', { role: 'admin', isAdmin: true })).status, 402);
    assert.equal(account.is_pro, false);
    assert.equal(wedding.is_premium, undefined);
    wedding.deleted_at = '2026-02-01';
    user.email = 'admin@example.test';
    assert.equal((await host('pair')).status, 403);
});

test('without the plan RPC, non-admin hosts need a paid wedding or owner to present', async () => {
    const { dashboard, host, wall, settings, wedding, account, enableDay, day } = fixture();
    settings.planError = { code: 'PGRST202', message: 'Could not find the function public.quickweds_plan_status(p_wedding)' };
    wall.expires_at = '2000-01-01';
    const free = await dashboard();
    assert.equal(free.status, 200);
    assert.equal((await free.json()).hasPro, false);
    assert.equal((await enableDay()).status, 402);
    assert.equal(day.is_enabled, undefined);
    wedding.payment_status = 'paid';
    const paid = await (await dashboard()).json();
    assert.equal(paid.hasPro, true);
    assert.equal('payment_status' in paid, false);
    wall.expires_at = '2099-01-01';
    assert.equal((await host('pair')).status, 200);
    wedding.payment_status = 'unpaid';
    assert.equal((await host('pair')).status, 402);
    account.is_pro = true;
    assert.equal((await host('pair')).status, 200);
    assert.equal((await enableDay()).status, 200);
    assert.equal(day.is_enabled, true);
    account.user_id = 'different-owner';
    assert.equal((await host('pair')).status, 402);
});

test('the QR Kit and wall follow Wedding Day switches, active codes and manager access', async () => {
    const { dashboard, wall, summary, user, day, sharing, wedding } = fixture();
    const kit = async () => (await (await summary()).json()).wedding;
    wedding.public_seat_finder_token = 'SEAT1';
    day.coordinator_notes = 'Private notes';
    const ready = await kit();
    assert.equal(ready.wallUploadCode, sharing.code);
    assert.equal(ready.public_seat_finder_token, 'SEAT1');
    assert.equal('coordinator_notes' in ready, false);
    day.is_enabled = true;
    day.seat_finder_enabled = false;
    day.photo_upload_enabled = false;
    const disabled = await kit();
    assert.equal(disabled.photo_upload_enabled, false);
    assert.equal(disabled.wallUploadCode, null);
    assert.equal(disabled.public_seat_finder_token, null);
    day.is_enabled = false;
    assert.equal((await kit()).public_seat_finder_token, 'SEAT1');
    day.photo_upload_enabled = true;
    sharing.current_uploads = sharing.max_uploads = 5;
    assert.equal((await kit()).wallUploadCode, null);
    sharing.current_uploads = 0;
    wall.expires_at = '2000-01-01';
    assert.equal((await kit()).wallUploadCode, null);
    day.photo_upload_enabled = false;
    wedding.seat_finder_enabled = false;
    const state = await (await dashboard()).json();
    assert.equal(state.uploadCode, null);
    assert.equal(state.seatToken, null);
    user.id = 'outsider';
    assert.equal((await summary()).status, 403);
});

test('the plan RPC takes precedence and permission failures never grant wall access', async () => {
    const { host, settings, wedding } = fixture();
    wedding.is_premium = true;
    settings.pro = false;
    assert.equal((await host('pair')).status, 402);
    settings.legacy = true;
    assert.equal((await host('pair')).status, 200);
    settings.planError = { code: '42501' };
    assert.equal((await host('pair')).status, 503);
    settings.planError = { code: 'PGRST202', message: 'Missing some_other_function' };
    assert.equal((await host('pair')).status, 503);
});

test('only a manager can display a validated reception card with active wedding links and selected wishes', async () => {
    const { host, pair, get, wall, settings, day, slides, sharing, user, wish } = fixture();
    const { screenPreset } = load('src/lib/reception-screen.ts');
    const screen = screenPreset('table');
    const paired = await pair((await (await host('pair')).json()).pairingCode);
    const cookie = paired.headers.get('set-cookie').split(';')[0];
    user.id = 'someone-else';
    assert.equal((await host('screen', { screen })).status, 403);
    user.id = 'owner';
    settings.pro = false;
    assert.equal((await host('screen', { screen })).status, 402);
    settings.pro = true;
    for (const patch of [{ path: 'https://example.org' }, { qr: 'custom' }, { seconds: -1 }, { title: 'a'.repeat(55) },
        { message: 'a\nb\nc\nd\ne\nf' }, { wishIds: [wish.id] }]) {
        assert.equal((await host('screen', { screen: { ...screen, ...patch } })).status, 400);
    }
    assert.equal((await host('screen', { screen, uploadCode: 'OTHER' })).status, 409);
    day.photo_upload_enabled = false;
    assert.equal((await host('screen', { screen, uploadCode: sharing.code })).status, 409);
    day.photo_upload_enabled = true;
    assert.equal((await host('screen', { screen: screenPreset('seats') })).status, 409);
    day.is_enabled = true;
    day.guestbook_enabled = false;
    const wishes = { ...screenPreset('wishes'), wishIds: [wish.id] };
    assert.equal((await host('screen', { screen: wishes })).status, 409);
    day.guestbook_enabled = true;
    wish.wedding_id = 'wed2';
    assert.equal((await host('screen', { screen: wishes })).status, 409);
    wish.wedding_id = 'wed1';
    assert.equal((await host('screen', { screen: wishes })).status, 200);
    const notes = await (await get(cookie)).json();
    assert.equal(notes.screen.path, '/w/wed1/wishes');
    assert.ok(!JSON.stringify(notes).includes(wish.id));
    assert.equal((await host('screen', { screen, uploadCode: sharing.code })).status, 200);
    const frame = await (await get(cookie)).json();
    assert.equal(frame.screen.path, '/w/wed1/photos?code=TABLE1');
    assert.ok(Date.parse(frame.screen.endsAt) > Date.now());
    assert.deepEqual(frame.photos, []);
    assert.equal((await get(cookie, slides[0].id)).status, 404);
    assert.equal((await host('slideshow')).status, 200);
    assert.equal(wall.screen_code_id, null);
    const normal = await (await get(cookie)).json();
    assert.equal(normal.screen, null);
    assert.equal(normal.photos.length, 1);
});

test('host actions check management, entitlement, reveal, session and allowed design values', async () => {
    const { host, user, settings, wedding, wall } = fixture();
    user.id = '';
    assert.equal((await host('pair')).status, 401);
    user.id = 'outsider';
    assert.equal((await host('pause')).status, 403);
    user.id = 'owner';
    wedding.planner_only = true;
    assert.equal((await host('pair')).status, 403);
    wedding.planner_only = false;
    settings.pro = false;
    assert.equal((await host('pair')).status, 402);
    assert.equal((await host('pause')).status, 200);
    assert.equal(wall.paused, true);
    settings.pro = true;
    settings.reveal_datetime = '2099-01-01';
    assert.equal((await host('resume')).status, 409);
    settings.reveal_datetime = null;
    assert.equal((await host('resume', { wallId: randomUUID() })).status, 409);
    const design = { theme: 'film', layout: 'cinema', prompt: 'smiles', seconds: 5 };
    assert.equal((await host('design', { design: { ...design, seconds: 1 } })).status, 400);
    assert.equal((await host('design', { design: { ...design, paused: false } })).status, 200);
    assert.equal(wall.theme, 'film');
    assert.equal(wall.paused, true);
    assert.equal(wall.motion, 'fade');
    assert.equal((await host('design', { design: { ...design, motion: 'custom' } })).status, 400);
    assert.equal((await host('design', { design: { ...design, frame: 'url' } })).status, 400);
    assert.equal((await host('design', { design: { ...design, continuous: true } })).status, 400);
    assert.equal((await host('design', { design: {
        ...design, motion: 'down', continuous: true, theme: 'website', frame: 'social', website: { motif: 'forged' },
    } })).status, 200);
    assert.equal(wall.frame, 'social');
    assert.equal(wall.continuous, true);
    assert.equal(wall.website, undefined);
});

test('website matching uses builder colors, approved fonts and local artwork only', () => {
    const { resolveWallWebsite } = load('src/lib/photo-wall-website.ts');
    const style = resolveWallWebsite({ template: 'watercolor-meadow', template_style: 'reference-05',
        font_style: 'Calligraphy', motif_color: '#123', section_title_font_style: 'romantic-script', private_note: 'hidden' });
    assert.equal(style.motif, '#112233');
    assert.equal(style.paper, '#f7f7ea');
    assert.equal(style.titleFont, 'var(--font-script)');
    assert.match(style.ornament, /^\/templates\/elements\//);
    assert.equal(style.private_note, undefined);
    const invalid = resolveWallWebsite({ template: 'garden', font_style: 'url(bad)', motif_color: 'url(bad)', background_style: 'url(bad)' });
    assert.ok(!JSON.stringify(invalid).includes('bad'));
    assert.equal(resolveWallWebsite(null), null);
    assert.equal(resolveWallWebsite({ template: 'midnight' }).paper, '#151315');
    assert.equal(resolveWallWebsite({ template: 'garden', template_style: 'azzurra' }).paper, '#f9f8f5');
});

test('a short-lived pairing code is consumed once and replacing it disconnects the first venue', async () => {
    const { host, pair, get, wall, api } = fixture();
    assert.equal((await get()).status, 401);
    const { pairingCode, pairingExpiresAt } = await (await host('pair')).json();
    assert.equal(pairingExpiresAt, wall.pair_until);
    assert.ok(Date.parse(pairingExpiresAt) > Date.now());
    assert.equal(api.wallDigest(pairingCode), wall.pair_hash);
    const paired = await pair(pairingCode.toLowerCase());
    assert.equal(paired.status, 200);
    assert.deepEqual(await paired.json(), { success: true });
    assert.equal((await pair(pairingCode)).status, 403);
    const cookie = paired.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=strict/i);
    assert.match(cookie, /Path=\/api\/public\/photo-wall/);
    assert.equal((await get(cookie.split(';')[0])).status, 200);
    const next = await (await host('pair')).json();
    assert.equal((await get(cookie.split(';')[0])).status, 401);
    wall.pair_until = '2000-01-01';
    assert.equal((await pair(next.pairingCode)).status, 403);
});

test('projection returns only authorized metadata-free stills and a host-requested guest invite', async () => {
    const { get, pair, host, slides, downloads, sharing, day } = fixture();
    const paired = await pair((await (await host('pair')).json()).pairingCode);
    const cookie = paired.headers.get('set-cookie').split(';')[0];
    const feed = await (await get(cookie)).json();
    assert.deepEqual(feed.photos, [{ id: slides[0].id, featured: true }]);
    assert.equal(feed.invite, null);
    assert.equal((await get(cookie, slides[1].id)).status, 404);
    const response = await get(cookie, slides[0].id);
    assert.equal(response.headers.get('content-type'), 'image/jpeg');
    assert.match(response.headers.get('cache-control'), /no-store/);
    const info = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.equal(info.width, 1920);
    assert.equal(info.exif, undefined);
    assert.equal((await host('invite', { uploadCode: 'WRONG' })).status, 409);
    const invite = () => host('invite', { uploadCode: sharing.code });
    day.photo_upload_enabled = false;
    assert.equal((await invite()).status, 409);
    day.photo_upload_enabled = true;
    assert.equal((await invite()).status, 200);
    assert.equal((await (await get(cookie)).json()).invite, '/w/wed1/photos?code=TABLE1');
    assert.equal((await get(cookie, slides[0].id)).status, 404);
    await host('pause');
    assert.equal((await (await get(cookie)).json()).invite, null);
    assert.equal((await get(cookie, slides[0].id)).status, 404);
    assert.deepEqual(downloads, [['quickweds-guest-photos', slides[0].path]]);
});
