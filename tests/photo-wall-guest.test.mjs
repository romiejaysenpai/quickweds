import test from 'node:test';
import assert from 'node:assert/strict';
import { load, NextRequest } from './fixtures/photo-wall.mjs';

function fixture() {
    const portal = load('src/lib/photo-portal.ts');
    const access = load('src/lib/photo-upload-access.ts', { '@/lib/photo-portal': portal });
    const rate = load('src/lib/rate-limiter.ts');
    const settings = { disposable_camera_enabled: true, allow_anonymous_uploads: true, require_approval: false };
    const wall = { id: 'test-wall', wedding_id: 'first', expires_at: '2099-01-01T00:00:00Z', paused: false, prompt: 'table' };
    const day = { wedding_id: 'first', photo_upload_enabled: true };
    const sharing = { id: 'code-id', wedding_id: 'first', code: 'TABLE', is_active: true };
    const hearts = [];
    const reservations = [];
    const db = {
        from(table) {
            const row = {
                photo_walls: wall, wedding_day_settings: day, photo_sharing_codes: sharing,
            }[table];
            const filters = [];
            return {
                select() { return this; },
                eq(key, value) { filters.push(() => row[key] === value); return this; },
                gt(key, value) { filters.push(() => row[key] > value); return this; },
                order: async () => ({ data: [] }),
                maybeSingle: async () => ({
                    data: row && filters.every(filter => filter()) ? row : null,
                    error: table === 'photo_walls' ? wall.error : null,
                }),
            };
        },
        async rpc(name, args) {
            if (name === 'quickweds_wall_heart') {
                hearts.push({ ...args });
                return { data: !wall.endedDuringReaction };
            }
            if (name === 'quickweds_reserve_photo') {
                reservations.push(args.p_data);
                return { data: { state: 'reserved', id: 'reservation', object_path: args.p_path } };
            }
            assert.equal(name, 'quickweds_complete_photo');
            assert.equal(args.p_data, reservations.at(-1));
            return { data: 'test-photo' };
        },
        storage: { from: () => ({ upload: async () => ({}) }) },
    };
    const mocks = {
        '@/lib/photo-upload-access': access,
        '@/lib/photo-wall-server': load('src/lib/photo-wall-server.ts', { '@/lib/photo-portal': portal }),
        '@/lib/photo-portal': { ...portal, getPhotoPortalSettings: async () => settings },
        '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
        '@/lib/public-wedding-lookup': { resolvePublicWeddingByIdentifier: async () => ({ identifier: 'first', wedding: { id: 'first' } }) },
        '@/lib/dashboard-counters': { invalidateDashboardCounters: async () => {} },
        '@/lib/photo-recovery': {},
        '@/lib/photo-urls': { hydratePhotoUrls: async (_, photos) => photos },
        '@/lib/rate-limit': {
            ...rate, getClientIP: () => '127.0.0.1',
            createRateLimitMiddleware: key => ({
                check: async id => rate.checkRateLimit(id, key).allowed
                    ? { limited: false }
                    : { limited: true, response: new Response(null, { status: 429 }) },
            }),
        },
    };
    const { POST } = load('src/app/api/public/photos/upload/route.ts', mocks);
    const { POST: sendHeart } = load('src/app/api/public/photos/heart/route.ts', mocks);
    const { GET } = load('src/app/api/public/photos/[weddingId]/route.ts', mocks);
    const gallery = async (query = '') => {
        const response = await GET(new NextRequest('https://example.test/photos/first' + query), { params: { weddingId: 'first' } });
        assert.equal(response.status, 200);
        return response.json();
    };
    const session = (weddingId = 'first') => {
        const { token } = access.createPhotoPrincipal(weddingId, 'code-id');
        return access.photoCookieName(weddingId, 'code-id') + '=' + token;
    };
    const upload = async (version, cookie = session()) => {
        const body = new FormData();
        body.set('file', new File([Buffer.from('89504e470d0a1a0a00000000', 'hex')], 'photo.png', { type: 'image/png' }));
        body.set('weddingId', 'first');
        body.set('code', 'TABLE');
        body.set('editMetadata', JSON.stringify({ wall_consent: true, wall_id: 'forged' }));
        if (version) {
            body.set('wallConsent', 'true');
            body.set('wallVersion', version);
        }
        return POST(new NextRequest('https://example.test/photos/upload', { method: 'POST', body, headers: { cookie } }));
    };
    const heart = (wallVersion, cookie = session(), headers = {}) => sendHeart(
        new NextRequest('https://example.test/photos/heart', {
            method: 'POST',
            headers: { cookie, origin: 'https://example.test', 'content-type': 'application/json', ...headers },
            body: JSON.stringify({ weddingId: 'first', code: 'TABLE', wallVersion }),
        }),
    );
    return { upload, gallery, reservations, settings, wall, session, heart, hearts, day, sharing };
}

test('guest projection requires separate consent for the active wall, even with automatic gallery approval', async () => {
    const { upload, gallery, reservations, wall } = fixture();
    const { wallActive, wallVersion } = await gallery();
    assert.equal(wallActive, true);
    assert.match(wallVersion, /^[a-f0-9]{64}$/);
    assert.deepEqual(await gallery('?wall=1'), { wallActive, wallVersion, wallPaused: false, prompt: 'table' });
    assert.equal((await upload()).status, 200);
    assert.equal(reservations[0].is_approved, true);
    assert.equal(reservations[0].metadata.wall_consent, undefined);
    assert.equal((await (await upload(wallVersion)).json()).wallConsentSaved, true);
    assert.equal(reservations[1].metadata.wall_consent, true);
    assert.equal(reservations[1].metadata.wall_id, wall.id);
    assert.ok(Date.parse(reservations[1].metadata.wall_consent_at));
    wall.id = 'replacement';
    assert.equal((await (await upload(wallVersion)).json()).wallConsentSaved, false);
    assert.equal(reservations[2].metadata.wall_id, undefined);
});

test('anonymous hearts count once per signed browser cooldown and never include guest information', async () => {
    const { heart, gallery, session, hearts } = fixture();
    const { wallVersion } = await gallery();
    const cookie = session();
    assert.deepEqual(await (await heart(wallVersion, cookie)).json(), { success: true });
    assert.equal((await heart(wallVersion, cookie)).status, 429);
    assert.equal((await heart(wallVersion)).status, 200);
    assert.deepEqual(hearts, Array(2).fill({ p_wedding: 'first', p_wall: 'test-wall' }));
});

test('heart endpoint rejects stale, unverified, hidden, paused or cross-origin reactions', async () => {
    const { heart, gallery, session, hearts, wall, day, sharing, settings } = fixture();
    const { wallVersion } = await gallery();
    assert.equal((await heart(wallVersion, '')).status, 403);
    assert.equal((await heart(wallVersion, session('other'))).status, 403);
    assert.equal((await heart(wallVersion, session(), { origin: 'https://other.test' })).status, 403);
    assert.equal((await heart(wallVersion, session(), { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await heart('a'.repeat(64))).status, 409);
    sharing.is_active = false;
    assert.equal((await heart(wallVersion)).status, 403);
    sharing.is_active = true;
    sharing.expires_at = '2001-01-01';
    assert.equal((await heart(wallVersion)).status, 403);
    sharing.expires_at = null;
    settings.reveal_datetime = '2099-01-01';
    assert.equal((await heart(wallVersion)).status, 409);
    settings.reveal_datetime = null;
    day.photo_upload_enabled = false;
    assert.equal((await heart(wallVersion)).status, 409);
    day.photo_upload_enabled = true;
    wall.paused = true;
    assert.deepEqual(await gallery('?wall=1'), { wallActive: true, wallVersion, wallPaused: true, prompt: 'none' });
    assert.equal((await heart(wallVersion)).status, 409);
    assert.equal(hearts.length, 0);
    wall.paused = false;
    wall.endedDuringReaction = true;
    assert.equal((await heart(wallVersion)).status, 409);
});

test('admission fails closed across reveal, expiry, other weddings and missing migration while uploads keep working', async () => {
    const { upload, gallery, settings, wall, reservations } = fixture();
    const { wallVersion } = await gallery();
    for (const configure of [
        () => { settings.reveal_datetime = '2099-01-01'; },
        () => { settings.reveal_datetime = null; wall.expires_at = '2001-01-01'; },
        () => { wall.expires_at = '2099-01-01'; wall.wedding_id = 'other'; },
        () => { wall.wedding_id = 'first'; wall.error = { code: '42P01' }; },
    ]) {
        configure();
        assert.equal((await gallery()).wallActive, false);
        assert.equal((await upload(wallVersion)).status, 200);
        assert.equal(reservations.at(-1).metadata.wall_consent, undefined);
    }
});

test('shared IP admission allows 100 verified browsers and still limits each principal and unsigned traffic', async () => {
    const { session, upload, reservations } = fixture();
    for (let i = 0; i < 100; i++) assert.equal((await upload()).status, 200);
    const cookie = session();
    for (let i = 0; i < 20; i++) assert.equal((await upload(null, cookie)).status, 200);
    assert.equal((await upload(null, cookie)).status, 429);
    assert.equal((await upload(null, session('other'))).status, 403);
    for (let i = 0; i < 20; i++) assert.equal((await upload(null, 'qw_photo_bad=invalid')).status, 403);
    assert.equal((await upload(null, '')).status, 429);
    assert.equal(reservations.length, 120);
});
