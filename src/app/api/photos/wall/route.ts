import type { SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { wallFrames, wallLayouts, wallMotions, wallPrompts, wallSpeeds, wallThemes, type WallDesign } from '@/lib/photo-wall';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { hasWeddingDayPro, weddingDaySeatToken } from '@/lib/wedding-day-access';
import { getPhotoPortalSettings, isGalleryHiddenByReveal } from '@/lib/photo-portal';
import { hydratePhotoUrls } from '@/lib/photo-urls';
import { activeUploadCode, activeWall, newWallPairing, wallError, wallFailure, wallJson } from '@/lib/photo-wall-server';
import { sanitizeWeddingId } from '@/lib/rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { resolveWallWebsite } from '@/lib/photo-wall-website';
import { durations, qrLabels, screens, type ReceptionQR, type ScreenKind } from '@/lib/reception-screen';

const screenDraft = z.object({
    kind: z.enum(Object.keys(screens) as ScreenKind[]),
    title: z.string().trim().min(1).max(54).regex(/^[^\r\n]+$/),
    message: z.string().trim().max(180).refine(text => text.split('\n').length <= 5),
    qr: z.enum(Object.keys(qrLabels) as ReceptionQR[]),
    seconds: z.literal(durations),
    wishIds: z.array(z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)).max(6),
}).strict().refine(value => !value.wishIds.length || (
    value.kind === 'wishes' && new Set(value.wishIds).size === value.wishIds.length
));

const command = z.object({
    action: z.enum(['start', 'pair', 'pause', 'resume', 'end', 'show', 'remove', 'feature', 'unfeature', 'design', 'invite', 'hideQr', 'screen', 'slideshow']),
    screen: screenDraft.optional(),
    uploadCode: z.string().max(32).optional(),
    design: z.object({
        theme: z.enum([...Object.keys(wallThemes), 'website'] as WallDesign['theme'][]),
        layout: z.enum(Object.keys(wallLayouts) as WallDesign['layout'][]),
        motion: z.enum(Object.keys(wallMotions) as WallDesign['motion'][]).default('fade'),
        continuous: z.boolean().default(false),
        frame: z.enum(Object.keys(wallFrames) as WallDesign['frame'][]).default('original'),
        prompt: z.enum(Object.keys(wallPrompts) as WallDesign['prompt'][]),
        seconds: z.literal(wallSpeeds),
    }).refine(value => !value.continuous || value.motion !== 'fade').optional(),
    weddingId: z.string().max(36),
    wallId: z.uuid().optional(),
    photoId: z.uuid().optional(),
});

async function manager(req: NextRequest, weddingId: string) {
    if (!weddingId) return { response: wallError('Invalid wedding.', 400) };
    const auth = await getAuthenticatedRequest(req, 'PHOTO_WALL_HOST');
    if (auth.response) return { response: auth.response };
    const db: SupabaseClient = getSupabaseAdminClient();
    const access = await getWeddingAccess(db, auth.user, weddingId, {
        select: 'id,user_id,planner_only,bride_name,groom_name,public_seat_finder_token,seat_finder_enabled,is_thank_you_mode,show_guestbook_in_thank_you_mode',
    });
    if (!access.wedding || !access.canManage) return { response: wallError('Wedding manager access required.', 403) };
    const title = [access.wedding.bride_name, access.wedding.groom_name].filter(Boolean).join(' & ') || 'Our wedding';
    const { wedding } = access;
    // Admin access belongs to this verified request, never to the wedding's plan.
    const canPresent = () => access.role === 'admin' || hasWeddingDayPro(db, weddingId);
    function destinations(day: { is_enabled?: boolean; seat_finder_enabled?: boolean; guestbook_enabled?: boolean } | null) {
        return {
            seatToken: wedding.planner_only ? null : weddingDaySeatToken(wedding, day),
            wishesEnabled: !wedding.planner_only && !(wedding.is_thank_you_mode && wedding.show_guestbook_in_thank_you_mode === false)
                && !(day?.is_enabled && day.guestbook_enabled === false),
        };
    }
    return { db, plannerOnly: Boolean(wedding.planner_only), title, destinations, canPresent };
}

const dayColumns = 'photo_upload_enabled,is_enabled,seat_finder_enabled,guestbook_enabled';

type HostPhoto = {
    id: string;
    status: string;
    is_approved: boolean;
    uploader_name: string | null;
    caption: string | null;
    message: string | null;
    storage_bucket: string;
    cloudinary_public_id: string;
    cloudinary_url?: string;
};

async function inbox(db: SupabaseClient, weddingId: string, wallId: string) {
    const load = async (selected: boolean) => {
        const base = db.from('photo_wall_items')
            .select('photo:wedding_photos!inner(id,status,is_approved,uploader_name,caption,message,storage_bucket,cloudinary_public_id)')
            .eq('wall_id', wallId).eq('photo.wedding_id', weddingId)
            .eq('photo.storage_bucket', 'quickweds-guest-photos')
            .eq('photo.metadata->>wall_consent', 'true').eq('photo.metadata->>wall_id', wallId)
            .in('photo.status', ['pending', 'approved']);
        const { data, error } = await (selected ? base.not('selected_at', 'is', null) : base.is('selected_at', null))
            .order('created_at', { ascending: false }).limit(100)
            .overrideTypes<Array<{ photo: HostPhoto }>, { merge: false }>();
        if (error) throw error;
        return data.map(({ photo }) => ({ ...photo, selected }));
    };
    const [waiting, playing] = await Promise.all([load(false), load(true)]);
    const photos = await hydratePhotoUrls(db, [...waiting, ...playing], weddingId);
    return photos.map(({ id, cloudinary_url, status, is_approved, selected, uploader_name, caption, message }) => ({
        id, url: cloudinary_url, selected, uploader_name, caption, message,
        status: status === 'approved' && is_approved ? 'approved' : 'pending',
    }));
}

export async function GET(req: NextRequest) {
    try {
        const weddingId = sanitizeWeddingId(req.nextUrl.searchParams.get('weddingId') ?? '');
        const ctx = await manager(req, weddingId);
        if (ctx.response) return ctx.response;
        const { db, plannerOnly } = ctx;
        const [hasPro, settings, day, wall, uploadCode, website] = await Promise.all([
            ctx.canPresent(),
            getPhotoPortalSettings(db, weddingId),
            db.from('wedding_day_settings').select(dayColumns).eq('wedding_id', weddingId).maybeSingle(),
            activeWall(db, weddingId),
            plannerOnly ? null : activeUploadCode(db, weddingId),
            plannerOnly ? null : db.rpc('quickweds_wall_website', { p_wedding: weddingId }),
        ]);
        if (day.error) throw day.error;
        if (website?.error) throw website.error;
        const galleryHidden = isGalleryHiddenByReveal(settings);
        return wallJson({
            hasPro, plannerOnly, galleryHidden, title: ctx.title,
            uploadCode: day.data?.photo_upload_enabled === false ? null : uploadCode?.code ?? null,
            website: resolveWallWebsite(website?.data),
            ...ctx.destinations(day.data),
            uploadsEnabled: day.data?.photo_upload_enabled !== false,
            wall: wall ? {
                id: wall.id, paused: wall.paused, paired: Boolean(wall.screen_hash),
                pairingExpiresAt: wall.pair_until,
                screen: wall.screen_card,
                expiresAt: wall.expires_at, featuredId: wall.featured_id,
                hearts: wall.hearts,
                inviting: Boolean(wall.invite_code_id && Date.parse(wall.invite_until) > Date.now()),
                design: {
                    theme: wall.theme, layout: wall.layout, motion: wall.motion, continuous: wall.continuous,
                    prompt: wall.prompt, seconds: wall.seconds, frame: wall.frame,
                },
            } : null,
            photos: wall && !plannerOnly ? await inbox(db, weddingId, wall.id) : [],
        });
    } catch (error) {
        return wallFailure(error);
    }
}

export async function POST(req: NextRequest) {
    try {
        const parsed = command.safeParse(await req.json().catch(() => null));
        if (!parsed.success) return wallError('Invalid wall request.', 400);
        const { action, wallId, photoId } = parsed.data;
        const weddingId = sanitizeWeddingId(parsed.data.weddingId);
        const ctx = await manager(req, weddingId);
        if (ctx.response) return ctx.response;
        const { db, plannerOnly } = ctx;
        const safeStop = ['pause', 'end', 'remove', 'unfeature', 'hideQr'].includes(action);
        if (!safeStop) {
            if (plannerOnly) return wallError('A public wedding photo portal is required.', 403);
            if (!await ctx.canPresent()) return wallError('Planner Pro is required for a live wall.', 402);
            if (isGalleryHiddenByReveal(await getPhotoPortalSettings(db, weddingId))) {
                return wallError('Wait for the scheduled photo reveal before presenting.', 409);
            }
        }
        const now = new Date().toISOString();
        const stale = () => wallError('The wall has changed or expired. Refresh before continuing.', 409);
        if (action === 'start') {
            // Never replace a live wall, even when two hosts click Start together.
            const expired = await db.from('photo_walls').delete().eq('wedding_id', weddingId).lte('expires_at', now);
            if (expired.error) throw expired.error;
            const pairing = newWallPairing();
            const { error } = await db.from('photo_walls').insert({ wedding_id: weddingId, ...pairing.fields });
            if (error?.code === '23505') return stale();
            if (error) throw error;
            return wallJson({ success: true, pairingCode: pairing.pairingCode, pairingExpiresAt: pairing.fields.pair_until });
        }
        if (!wallId) return wallError('A current wall is required.', 400);
        if (action === 'show' || action === 'feature' || action === 'remove') {
            if (!photoId) return wallError('Select a photo first.', 400);
            const { data, error } = await db.rpc('quickweds_wall_select', {
                p_wedding: weddingId, p_wall: wallId, p_photo: photoId, p_action: action,
            });
            if (error) throw error;
            if (data === 'expired') return stale();
            if (data === 'full') return wallError('Remove a slide before adding another. The wall holds 100 photos.', 409);
            if (data !== 'ok') return wallError('This photo is unavailable or needs approval.', 409);
            return wallJson({ success: true });
        }

        const pairing = action === 'pair' ? newWallPairing() : null;
        if (action === 'design' && !parsed.data.design) return wallError('Choose a wall design.', 400);
        const clearInvite = { invite_code_id: null, invite_until: null };
        let query;
        if (action === 'screen' || action === 'slideshow') {
            const screen = action === 'screen' ? parsed.data.screen : null;
            if (screen === undefined) return wallError('Choose a reception screen.', 400);
            let codeId = null;
            if (screen) {
                const day = await db.from('wedding_day_settings').select(dayColumns).eq('wedding_id', weddingId).maybeSingle();
                if (day.error) throw day.error;
                const { seatToken, wishesEnabled } = ctx.destinations(day.data);
                if (screen.qr === 'seats' && !seatToken) return wallError('Seat Finder is unavailable. Check your wedding settings.', 409);
                if ((screen.qr === 'wishes' || screen.wishIds.length) && !wishesEnabled) return wallError('The guest book is closed.', 409);
                if (screen.qr === 'photos') {
                    const sharing = await activeUploadCode(db, weddingId);
                    if (day.data?.photo_upload_enabled === false || !sharing || sharing.code !== parsed.data.uploadCode) {
                        return wallError('Check your photo upload settings and refresh the sharing code.', 409);
                    }
                    codeId = sharing.id;
                }
                if (screen.wishIds.length) {
                    const { data, error } = await db.from('guest_book').select('id').eq('wedding_id', weddingId).in('id', screen.wishIds);
                    if (error?.code === '22P02') return wallError('Refresh the guest book and check your picks.', 400);
                    if (error) throw error;
                    if (data.length !== screen.wishIds.length) return wallError('Refresh the guest book and check your picks.', 409);
                }
            }
            const endsAt = screen?.seconds ? new Date(Date.now() + screen.seconds * 1000).toISOString() : null;
            query = db.from('photo_walls').update({
                ...clearInvite, featured_id: null, screen_card: screen ? { ...screen, endsAt } : null, screen_code_id: codeId,
            });
            if (endsAt) query = query.eq('paused', false).not('screen_hash', 'is', null);
        } else if (action === 'invite') {
            const [sharing, day] = await Promise.all([
                activeUploadCode(db, weddingId),
                db.from('wedding_day_settings').select('photo_upload_enabled').eq('wedding_id', weddingId).maybeSingle(),
            ]);
            if (day.error) throw day.error;
            if (!sharing || sharing.code !== parsed.data.uploadCode || day.data?.photo_upload_enabled === false) {
                return wallError('The guest QR is no longer available. Check your upload settings.', 409);
            }
            query = db.from('photo_walls').update({
                invite_code_id: sharing.id, invite_until: new Date(Date.now() + 60_000).toISOString(),
            }).eq('paused', false).not('screen_hash', 'is', null);
        } else if (action === 'end') {
            query = db.from('photo_walls').delete();
        } else {
            const fields = pairing ? { ...pairing.fields, ...clearInvite }
                : action === 'design' ? parsed.data.design!
                : action === 'unfeature' ? { featured_id: null }
                : action === 'hideQr' ? clearInvite
                : { paused: action === 'pause', ...clearInvite };
            query = db.from('photo_walls').update(fields);
        }
        const { data, error } = await query.eq('wedding_id', weddingId).eq('id', wallId)
            .gt('expires_at', now).select('id').maybeSingle();
        if (error) throw error;
        if (!data) return stale();
        return wallJson({ success: true, pairingCode: pairing?.pairingCode, pairingExpiresAt: pairing?.fields.pair_until });
    } catch (error) {
        return wallFailure(error);
    }
}
