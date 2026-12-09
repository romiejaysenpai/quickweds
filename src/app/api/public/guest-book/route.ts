import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP, sanitizeInput, sanitizeWeddingId } from '@/lib/rate-limit';
import { resolvePublicWeddingByIdentifier } from '@/lib/public-wedding-lookup';

const GUEST_BOOK_COLUMNS = 'id, guest_name, message, photo_url, created_at';

async function isGuestbookPausedByWeddingDayMode(db: any, weddingId: string): Promise<boolean> {
    try {
        const { data } = await db
            .from('wedding_day_settings')
            .select('is_enabled, guestbook_enabled')
            .eq('wedding_id', weddingId)
            .maybeSingle();
        return Boolean(data?.is_enabled && data?.guestbook_enabled === false);
    } catch {
        return false;
    }
}

export async function GET(req: NextRequest) {
    const rawIdentifier = (req.nextUrl.searchParams.get('weddingId') || '').trim();
    const weddingId = sanitizeWeddingId(rawIdentifier);
    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    const rawLimit = Number(req.nextUrl.searchParams.get('limit') || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.floor(rawLimit), 1), 100) : 50;
    const rawOffset = Number(req.nextUrl.searchParams.get('offset') || 0);
    const offset = Number.isFinite(rawOffset) ? Math.max(Math.floor(rawOffset), 0) : 0;

    const rateLimit = createRateLimitMiddleware('WEDDING_READ');
    const limited = await rateLimit.check(`${getClientIP(req)}:${weddingId}:guest-book`);
    if (limited.limited) return limited.response;

    try {
        const db = getSupabaseAdminClient() as any;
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
        return NextResponse.json(
            { entries, hasMore, nextOffset: hasMore ? offset + limit : null },
            { headers: { ...limited.headers, 'Cache-Control': 'no-store' } }
        );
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

    const rateLimit = createRateLimitMiddleware('GUEST_BOOK');
    const limited = await rateLimit.check(`${getClientIP(req)}:${weddingId}`);
    if (limited.limited) return limited.response;

    try {
        const db = getSupabaseAdminClient() as any;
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
