import { hydratePhotoUrls } from '@/lib/photo-urls';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { isKnownAdminEmail } from '@/lib/admin';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { hasPlannerProAccess } from '@/lib/planner-limits';
import { DEFAULT_PHOTO_PORTAL_SETTINGS, getPhotoPortalSettings, normalizePhotoPortalSettings } from '@/lib/photo-portal';

export const dynamic = 'force-dynamic';

async function getContext(req: NextRequest, weddingId: string) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return { response: auth.response };
    const { user } = auth;

    const db = getSupabaseAdminClient() as any;
    const access = await getWeddingAccess(db, user, weddingId, {
        select: 'id, user_id, is_premium, payment_status',
    });

    if (!access.wedding) return { response: NextResponse.json({ error: 'Wedding not found.' }, { status: 404 }) };
    if (!access.canManage) return { response: NextResponse.json({ error: 'You do not have permission to manage this photo portal.' }, { status: 403 }) };

    const { data: accountProfile } = await db
        .from('user_app_profiles')
        .select('is_pro, payment_status')
        .eq('user_id', access.wedding.user_id)
        .maybeSingle();

    const hasPro = hasPlannerProAccess({
        isAdmin: Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email)),
        wedding: access.wedding,
        accountProfile,
    });

    return { db, access, hasPro };
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const weddingId = String(searchParams.get('weddingId') || '').trim();
    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    try {
        const context = await getContext(req, weddingId);
        if ('response' in context) return context.response;

        const [settings, photosRes, codesRes] = await Promise.all([
            getPhotoPortalSettings(context.db, weddingId),
            context.db
                .from('wedding_photos')
                .select('id, storage_bucket, cloudinary_public_id, cloudinary_url, uploader_name, caption, message, is_approved, status, upload_source, created_at, approved_at, rejected_at')
                .eq('wedding_id', weddingId)
                .order('created_at', { ascending: false }),
            context.db
                .from('photo_sharing_codes')
                .select('id, code, is_active, expires_at, max_uploads, current_uploads')
                .eq('wedding_id', weddingId)
                .order('created_at', { ascending: false }),
        ]);

        if (photosRes.error) throw photosRes.error;
        if (codesRes.error) throw codesRes.error;

        return NextResponse.json({
            settings,
            photos: await hydratePhotoUrls(context.db, photosRes.data || [],weddingId),
            codes: codesRes.data || [],
            hasPro: context.hasPro,
        });
    } catch (err) {
        console.error('Photo portal load error:', err);
        return NextResponse.json({ error: 'Unable to load photo portal.' }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = String(body.weddingId || '').trim();
    if (!weddingId) return NextResponse.json({ error: 'Wedding ID is required.' }, { status: 400 });

    try {
        const context = await getContext(req, weddingId);
        if ('response' in context) return context.response;

        const existingSettings = await getPhotoPortalSettings(context.db, weddingId);
        const requestedDisposable = typeof body.settings?.disposable_camera_enabled === 'boolean'
            ? body.settings.disposable_camera_enabled
            : existingSettings.disposable_camera_enabled;

        if (requestedDisposable && !context.hasPro) {
            return NextResponse.json({ error: 'Planner Pro is required to enable Disposable Camera Mode.' }, { status: 403 });
        }

        const settings = normalizePhotoPortalSettings({
            ...existingSettings,
            ...body.settings,
            disposable_camera_enabled: context.hasPro ? requestedDisposable : false,
        });

        const { data, error } = await context.db
            .from('photo_portal_settings')
            .upsert({
                wedding_id: weddingId,
                ...settings,
                updated_at: new Date().toISOString(),
            }, { onConflict: 'wedding_id' })
            .select('disposable_camera_enabled, reveal_datetime, guest_name_required, allow_anonymous_uploads, require_approval, photo_limit_per_guest, film_frame_enabled, nostalgic_ui_enabled, date_stamp_enabled, enabled_filter_ids')
            .single();

        if (error) throw error;
        return NextResponse.json({ settings: normalizePhotoPortalSettings(data) });
    } catch (err) {
        console.error('Photo portal settings save error:', err);
        return NextResponse.json({ error: 'Unable to save photo portal settings.' }, { status: 500 });
    }
}
