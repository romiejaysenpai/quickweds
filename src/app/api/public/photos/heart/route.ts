import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { getPhotoPortalSettings, isGalleryHiddenByReveal } from '@/lib/photo-portal';
import { getActivePhotoWall, hasVerifiedPhotoCookie, photoCookieName, readPhotoPrincipal } from '@/lib/photo-upload-access';
import { wallError, wallFailure, wallJson } from '@/lib/photo-wall-server';
import { resolvePublicWeddingByIdentifier } from '@/lib/public-wedding-lookup';
import { createRateLimitMiddleware } from '@/lib/rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';

const reaction = z.object({
    weddingId: z.string().trim().min(1).max(100),
    code: z.string().trim().min(4).max(32).toUpperCase(),
    wallVersion: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export async function POST(req: NextRequest) {
    const origin = req.headers.get('origin');
    const site = req.headers.get('sec-fetch-site');
    // Next normalizes loopback IPs in nextUrl. Use the browser-facing host.
    const expectedOrigin = `${req.nextUrl.protocol}//${req.headers.get('host') || req.nextUrl.host}`;
    if ((site && site !== 'same-origin') || (origin && origin !== expectedOrigin)) {
        return wallError('Open the wedding photo page to send a heart.', 403);
    }
    if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return wallError('Expected a JSON request.', 415);
    }
    if (Number(req.headers.get('content-length')) > 2048) return wallError('Request too large.', 413);
    const denied = () => wallError('Check your sharing code and try again.', 403);
    if (!hasVerifiedPhotoCookie(req.cookies.getAll())) return denied();
    const body = reaction.safeParse(await req.json().catch(() => null));
    if (!body.success) return wallError('Invalid reaction.', 400);

    try {
        const db: SupabaseClient = getSupabaseAdminClient();
        const lookup = await resolvePublicWeddingByIdentifier(db, body.data.weddingId, 'id');
        if (lookup.error) throw lookup.error;
        if (!lookup.wedding) return denied();
        const weddingId = lookup.wedding.id as string;
        const { data: code, error } = await db.from('photo_sharing_codes')
            .select('id,expires_at').eq('wedding_id', weddingId)
            .eq('code', body.data.code).eq('is_active', true).maybeSingle();
        if (error) throw error;
        if (!code || (code.expires_at && !(Date.parse(code.expires_at) > Date.now()))) return denied();
        const cookie = req.cookies.get(photoCookieName(weddingId, code.id));
        const principal = readPhotoPrincipal(cookie?.value || '', weddingId, code.id);
        if (!principal) return denied();
        const limited = await createRateLimitMiddleware('PHOTO_HEART').check(`${weddingId}:${principal.principal}`);
        if (limited.limited) return limited.response;

        const [wall, settings, day] = await Promise.all([
            getActivePhotoWall(db, weddingId),
            getPhotoPortalSettings(db, weddingId),
            db.from('wedding_day_settings').select('photo_upload_enabled').eq('wedding_id', weddingId).maybeSingle(),
        ]);
        if (day.error) throw day.error;
        const unavailable = () => wallError('The live wall is taking a break.', 409);
        if (!wall || wall.version !== body.data.wallVersion || wall.paused ||
            day.data?.photo_upload_enabled === false || isGalleryHiddenByReveal(settings)) return unavailable();

        // The RPC rechecks the active wall at write time. Only an aggregate counter is stored.
        const result = await db.rpc('quickweds_wall_heart', { p_wedding: weddingId, p_wall: wall.id });
        if (result.error) throw result.error;
        if (result.data !== true) return unavailable();
        return wallJson({ success: true });
    } catch (error) {
        return wallFailure(error);
    }
}
