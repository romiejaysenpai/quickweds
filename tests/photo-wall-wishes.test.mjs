import test from 'node:test';
import assert from 'node:assert/strict';
import { load, NextRequest } from './fixtures/photo-wall.mjs';

function fixture() {
    const wall = { id: 'wall-one', wedding_id: 'first', paused: false, screen_hash: 'paired',
        expires_at: '2099-01-01T00:00:00Z', screen_card: { qr: 'wishes' } };
    const day = { wedding_id: 'first', is_enabled: true, guestbook_enabled: true };
    const db = {
        from(table) {
            const row = { photo_walls: wall, wedding_day_settings: day }[table];
            const filters = [];
            let entry;
            return {
                select() { return this; },
                eq(key, value) { filters.push(() => row[key] === value); return this; },
                gt(key, value) { filters.push(() => row[key] > value); return this; },
                maybeSingle: async () => ({ data: filters.every(check => check()) ? row : null, error: row.error }),
                order() { return this; },
                range: async () => ({ data: [] }),
                insert(value) { entry = value; return this; },
                single: async () => ({ data: entry }),
            };
        },
    };
    const rate = load('src/lib/rate-limit.ts', { '@/lib/redis': { getRedisClient: () => null } });
    const { GET, POST } = load('src/app/api/public/guest-book/route.ts', {
        '@/lib/rate-limit': { ...rate, getClientIP: () => '192.0.2.1' },
        '@/lib/supabase-admin': { getSupabaseAdminClient: () => db },
        '@/lib/public-wedding-lookup': { resolvePublicWeddingByIdentifier: async () => ({ wedding: { id: 'first' } }) },
    });
    const url = 'https://example.test/api/public/guest-book';
    const read = (cookie = '', reception = true) => GET(new NextRequest(
        url + '?weddingId=first' + (reception ? '&reception=1' : ''), { headers: { cookie } },
    ));
    const write = (cookie = '', reception = true) => POST(new NextRequest(url, {
        method: 'POST', headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ guestName: 'Sample', message: 'Cheers!', weddingId: 'first', reception }),
    }));
    return { wall, day, read, write };
}

test('120 guests can sign on one venue IP while each browser and the whole venue stay limited', async () => {
    const { read, write, wall } = fixture();
    const guests = new Set();
    for (let i = 0; i < 120; i++) {
        const response = await read();
        assert.equal(response.status, 200);
        const issued = response.headers.get('set-cookie');
        assert.match(issued, /HttpOnly/i);
        assert.match(issued, /SameSite=strict/i);
        assert.match(issued, /Path=\/api\/public\/guest-book/);
        const cookie = issued.split(';')[0];
        guests.add(cookie);
        assert.equal((await write(cookie)).status, 200);
    }
    assert.equal(guests.size, 120);
    const [first, second] = guests;
    assert.equal((await read(first)).headers.get('set-cookie'), null);
    wall.screen_card = null;
    for (let i = 1; i < 12; i++) assert.equal((await write(first)).status, 200);
    assert.equal((await write(first)).status, 429);
    assert.equal((await write(second)).status, 200);
    // 120 initial submissions plus 13 attempts above. The venue ceiling still applies.
    for (const cookie of [...guests].slice(2)) {
        for (let i = 0; i < 2; i++) {
            const response = await write(cookie);
            if (response.status === 429) {
                assert.equal(response.headers.get('X-RateLimit-Limit'), '300');
                return;
            }
            assert.equal(response.status, 200);
        }
    }
    assert.fail('Expected a shared ceiling on reception writes');
});

test('ordinary posts, invalid cookies and old screens keep the public IP limit', async () => {
    const { read, write, wall } = fixture();
    assert.equal((await read('', false)).headers.get('set-cookie'), null);
    const cookie = (await read()).headers.get('set-cookie').split(';')[0];
    for (let i = 0; i < 12; i++) assert.equal((await write('', false)).status, 200);
    assert.equal((await write(cookie, false)).status, 429);
    assert.equal((await write(cookie + 'invalid')).status, 429);
    assert.equal((await write(cookie)).status, 200);
    wall.id = 'replacement';
    assert.equal((await write(cookie)).status, 429);
    wall.expires_at = '2000-01-01';
    assert.equal((await read()).headers.get('set-cookie'), null);
    assert.equal((await write(cookie)).status, 429);
});

test('only a paired wishes QR grants the venue allowance and a closed guest book stays closed', async () => {
    const { read, write, wall, day } = fixture();
    for (const patch of [{ paused: true }, { screen_hash: null }, { screen_card: { qr: 'photos' } },
        { invite_until: '2099-01-01', invite_code_id: 'temp' }]) {
        const previous = { ...wall };
        Object.assign(wall, patch);
        assert.equal((await read()).headers.get('set-cookie'), null);
        Object.assign(wall, previous, { invite_code_id: null });
    }
    const cookie = (await read()).headers.get('set-cookie').split(';')[0];
    day.guestbook_enabled = false;
    const closed = await read();
    assert.equal((await closed.json()).disabled, true);
    assert.equal(closed.headers.get('set-cookie'), null);
    assert.equal((await write(cookie)).status, 403);
    day.error = { code: '57014' };
    assert.equal((await write(cookie)).status, 500);
    assert.equal((await read()).status, 500);
});
