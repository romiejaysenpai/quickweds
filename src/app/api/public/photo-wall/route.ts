import type { SupabaseClient } from '@supabase/supabase-js';
import { randomBytes } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import type { WallDesign } from '@/lib/photo-wall';
import { resolveWallWebsite } from '@/lib/photo-wall-website';
import type { Wedding } from '@/types/wedding';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP } from '@/lib/rate-limit';
import { isWeddingPhotoPath } from '@/lib/photo-path';
import { wallDigest, wallError, wallFailure, wallHeaders, wallJson } from '@/lib/photo-wall-server';
import { screenPath, type ScreenDisplay } from '@/lib/reception-screen';

const COOKIE = 'qw_wall_screen';
const cookieOptions = {
    path: '/api/public/photo-wall', httpOnly: true, sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
};

type Frame = {
    wedding_id: string;
    bride: string | null;
    groom: string | null;
    paused: boolean;
    design: WallDesign;
    website: Partial<Wedding> | null;
    hearts: number;
    invite_code: string | null;
    screen_card?: (Omit<ScreenDisplay, 'path'> & {
        seat_token: string | null; upload_code: string | null; wishes_enabled: boolean;
    }) | null;
    expires_at: string;
    photos: Array<{ id: string; path: string; featured: boolean }>;
};

export async function POST(req: NextRequest) {
    try {
        const limited = await createRateLimitMiddleware('PHOTO_WALL_PAIR').check(getClientIP(req));
        if (limited.limited) return limited.response;
        if (!req.headers.get('content-type')?.startsWith('application/json')) return wallError('Enter the pairing code.', 400);
        const body = await req.json().catch(() => null);
        const code = typeof body?.code === 'string' ? body.code.trim().toUpperCase() : '';
        const invalid = () => wallError('This code is invalid or expired. Ask the host for a new code.', 403);
        if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) return invalid();

        // Consume exactly once, including when two browsers submit the same code.
        const token = randomBytes(32).toString('hex');
        const now = new Date().toISOString();
        const db: SupabaseClient = getSupabaseAdminClient();
        const { data, error } = await db.from('photo_walls')
            .update({ pair_hash: null, pair_until: null, screen_hash: wallDigest(token) })
            .eq('pair_hash', wallDigest(code)).gt('pair_until', now).gt('expires_at', now)
            .select('expires_at').maybeSingle();
        if (error) throw error;
        if (!data) return invalid();
        const response = wallJson({ success: true });
        response.cookies.set(COOKIE, token, { ...cookieOptions, expires: new Date(data.expires_at) });
        return response;
    } catch (error) {
        return wallFailure(error);
    }
}

export async function GET(req: NextRequest) {
    const token = req.cookies.get(COOKIE)?.value;
    if (!token || !/^[a-f0-9]{64}$/.test(token)) return wallError('Pair this screen to begin.', 401);
    try {
        const limited = await createRateLimitMiddleware('PHOTO_WALL_SCREEN').check(getClientIP(req));
        if (limited.limited) return limited.response;
        const db: SupabaseClient = getSupabaseAdminClient();
        const { data, error } = await db.rpc('quickweds_wall_frame', { p_screen: wallDigest(token) });
        if (error) throw error;
        const frame = data as Frame | null;
        if (!frame) return wallError('The screen has been disconnected.', 401);

        const invite = !frame.paused && frame.invite_code
            ? `/w/${encodeURIComponent(frame.wedding_id)}/photos?code=${encodeURIComponent(frame.invite_code)}` : null;
        const card = !frame.paused && !invite ? frame.screen_card : null;
        const slides = frame.paused || invite || card ? [] : frame.photos.filter(photo => isWeddingPhotoPath(photo.path, frame.wedding_id));
        const photoId = req.nextUrl.searchParams.get('photo');
        if (photoId !== null) {
            const photo = slides.find(item => item.id === photoId);
            if (frame.paused || !photo) return wallError('Slide unavailable.', 404);
            const blob = await db.storage.from('quickweds-guest-photos').download(photo.path);
            if (blob.error) throw blob.error;
            // Only a resized, metadata-free still reaches the venue computer.
            const image = await sharp(Buffer.from(await blob.data.arrayBuffer()), { limitInputPixels: 64_000_000 })
                .rotate().resize(1920, 1200, { fit: 'inside', withoutEnlargement: true })
                .jpeg({ quality: 84 }).toBuffer();
            return new NextResponse(new Uint8Array(image), {
                headers: { ...wallHeaders, 'Content-Type': 'image/jpeg', 'X-Content-Type-Options': 'nosniff' },
            });
        }
        return wallJson({
            title: [frame.bride, frame.groom].filter(Boolean).join(' & ') || 'Our wedding',
            paused: frame.paused,
            invite,
            screen: card ? {
                kind: card.kind, title: card.title, message: card.message, seconds: card.seconds, endsAt: card.endsAt,
                qr: card.qr,
                path: card.qr === 'wishes' && !card.wishes_enabled ? null
                    : screenPath(card.qr, frame.wedding_id, card.upload_code, card.seat_token),
                wishes: card.kind === 'wishes' && card.wishes_enabled ? card.wishes : [],
            } : null,
            design: frame.design,
            website: frame.design?.theme === 'website' ? resolveWallWebsite(frame.website) : null,
            hearts: frame.hearts,
            expiresAt: frame.expires_at,
            photos: slides.map(({ id, featured }) => ({ id, featured })),
        });
    } catch (error) {
        return wallFailure(error);
    }
}
