import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP, sanitizeInput, sanitizeWeddingId } from '@/lib/rate-limit';
import { resolvePublicWeddingByIdentifier } from '@/lib/public-wedding-lookup';
import { activeWall, wallDigest } from '@/lib/photo-wall-server';
import { createPhotoPrincipal, readPhotoPrincipal } from '@/lib/photo-upload-access';

const GUEST_BOOK_COLUMNS = 'id, guest_name, message, photo_url, created_at';
const wishCookie = (id: string) => 'qw_wishes_' + id;
// A signed browser ID is only a rate-limit hint. This scope can never match a photo code UUID.
const wishScope = (wallId: string) => 'reception-wishes:' + wallDigest(wallId);

async function isGuestbookPausedByWeddingDayMode(db: SupabaseClient, weddingId: string): Promise<boolean> {
    const { data, error } = await db
        .from('wedding_day_settings')
        .select('is_enabled, guestbook_enabled')
        .eq('wedding_id', weddingId)
        .maybeSingle();
    // Older installations can lack Wedding Day Mode. A failed read must not reopen a closed book.
    if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error;
    return Boolean(data?.is_enabled && data?.guestbook_enabled === false);
}

export async function GET(req: NextRequest) {
    const rawIdentifier = (req.nextUrl.searchParams.get('weddingId') || '').trim();
    const weddingId = sanitizeWeddingId(rawIdentifier);
    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 100) : 50;
    const rawOffset = Number(req.nextUrl.searchParams.get('offset') || 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(Math.floor(rawOffset), 0) : 0;

    const reception = req.nextUrl.searchParams.get('reception') === '1';
    const key = `${getClientIP(req)}:${weddingId}:guest-book`;
    const limited = await createRateLimitMiddleware(reception ? 'RECEPTION_WISH_READ' : 'WEDDING_READ').check(key);
    if (limited.limited) return limited.response;

    try {
        const db: SupabaseClient = getSupabaseAdminClient();
        const { wedding, error: weddingError } = await resolvePublicWeddingByIdentifier(
            db,
            weddingId,
            'id, is_thank_you_mode, show_guestbook_in_thank_you_mode'
        );

        if (weddingError) throw weddingError;
        if (!wedding) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        if (
            (wedding.is_thank_you_mode && wedding.show_guestbook_in_thank_you_mode === false)
            || await isGuestbookPausedByWeddingDayMode(db, wedding.id)
        ) {
            return NextResponse.json(
                { entries: [], disabled: true, hasMore: false },
                { headers: { ...limited.headers, 'Cache-Control': 'no-store' } }
            );
        }

        // Issue the separate venue allowance only while the host is showing a wishes QR.
        const wall = reception && wedding.id === weddingId ? await activeWall(db, wedding.id, true) : null;
        const showing = wall?.screen_hash && !wall.paused && wall.screen_card?.qr === 'wishes'
            && !(wall.invite_code_id && Date.parse(wall.invite_until) > Date.now());
        if (reception && !showing) {
            const ordinary = await createRateLimitMiddleware('WEDDING_READ').check(key);
            if (ordinary.limited) return ordinary.response;
        }
        const { data, error } = await db
            .from('guest_book')
            .select(GUEST_BOOK_COLUMNS)
            .eq('wedding_id', wedding.id)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit);

        if (error) throw error;
        const rows = data || [];
        const hasMore = rows.length > limit;
        const entries = hasMore ? rows.slice(0, limit) : rows;
        const response = NextResponse.json(
            { entries, hasMore, nextOffset: hasMore ? offset + limit : null },
            { headers: { ...limited.headers, 'Cache-Control': 'no-store' } }
        );
        if (showing) {
            const name = wishCookie(wedding.id);
            const scope = wishScope(wall.id);
            if (!readPhotoPrincipal(req.cookies.get(name)?.value || '', wedding.id, scope)) {
                response.cookies.set(name, createPhotoPrincipal(wedding.id, scope).token, {
                    path: '/api/public/guest-book', httpOnly: true, sameSite: 'strict',
                    secure: process.env.NODE_ENV === 'production', expires: new Date(wall.expires_at),
                });
            }
        }
        return response;
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unable to load guest book.';
        console.error('Guest book load failed:', message);
        return NextResponse.json({ error: 'Unable to load guest book.' }, { status: 500 });
    }
}

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = sanitizeWeddingId(body.weddingId || '');
    const guestName = sanitizeInput(body.guestName || '', { maxLength: 120 });
    const message = sanitizeInput(body.message || '', { maxLength: 1000, allowNewlines: true });

    if (!weddingId || !guestName || !message) {
        return NextResponse.json({ error: 'Wedding ID, name, and message are required.' }, { status: 400 });
    }

    const key = `${getClientIP(req)}:${weddingId}`;
    const token = body.reception === true && req.cookies.get(wishCookie(weddingId))?.value;
    try {
        const db: SupabaseClient = getSupabaseAdminClient();
        let quotaKey = key;
        if (token) {
            const venue = await createRateLimitMiddleware('RECEPTION_WISH_WRITE').check(key);
            if (venue.limited) return venue.response;
            // Guests can finish typing after the host returns to photos. Ending the wall revokes the allowance.
            const wall = await activeWall(db, weddingId, true);
            const browser = wall && readPhotoPrincipal(token, weddingId, wishScope(wall.id));
            if (browser) quotaKey = `wishes:${weddingId}:${browser.principal}`;
        }
        const limited = await createRateLimitMiddleware('GUEST_BOOK').check(quotaKey);
        if (limited.limited) return limited.response;
        const { wedding, error: weddingError } = await resolvePublicWeddingByIdentifier(
            db,
            weddingId,
            'id, is_thank_you_mode, show_guestbook_in_thank_you_mode'
        );

        if (weddingError) throw weddingError;
        if (!wedding) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        if (
            (wedding.is_thank_you_mode && wedding.show_guestbook_in_thank_you_mode === false)
            || await isGuestbookPausedByWeddingDayMode(db, wedding.id)
        ) {
            return NextResponse.json(
                { error: 'The guest book is closed for this wedding.' },
                { status: 403, headers: limited.headers }
            );
        }

        const { data, error } = await db
            .from('guest_book')
            .insert({
                wedding_id: wedding.id,
                guest_name: guestName,
                message,
            })
            .select(GUEST_BOOK_COLUMNS)
            .single();

        if (error) throw error;
        return NextResponse.json({ entry: data }, { headers: limited.headers });
    } catch (error) {
        const detail = error instanceof Error ? error.message : 'Unable to sign guest book.';
        console.error('Guest book submit failed:', detail);
        return NextResponse.json({ error: 'Unable to sign guest book.' }, { status: 500 });
    }
}
