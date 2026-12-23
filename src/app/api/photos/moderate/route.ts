import {isWeddingPhotoPath} from '@/lib/photo-path';
import { hydratePhotoUrls } from '@/lib/photo-urls';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { invalidateDashboardCounters } from '@/lib/dashboard-counters';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => ({}));
    const weddingId = String(body.weddingId || '').trim();
    const photoId = String(body.photoId || '').trim();
    const action = String(body.action || '').trim();

    if (!weddingId || !photoId || !['approve', 'reject', 'delete'].includes(action)) {
        return NextResponse.json({ error: 'Wedding ID, photo ID, and a valid action are required.' }, { status: 400 });
    }

    try {
        const auth = await getAuthenticatedRequest(req, action === 'delete' ? 'AUTHENTICATED_DEFAULT' : 'PHOTO_WALL_HOST');
        if (auth.response) return auth.response;
        const { user } = auth;

        const db = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(db, user, weddingId);
        if (!access.wedding) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        if (!access.canManage) return NextResponse.json({ error: 'You do not have permission to manage these photos.' }, { status: 403 });

        const { data: photo, error: lookupError } = await db
            .from('wedding_photos')
            .select('id, wedding_id, storage_bucket, cloudinary_public_id')
            .eq('id', photoId)
            .maybeSingle();

        if (lookupError) throw lookupError;
        if (!photo) return NextResponse.json({ error: 'Photo not found.' }, { status: 404 });
        if (String(photo.wedding_id) !== weddingId) return NextResponse.json({ error: 'Photo does not belong to this wedding.' }, { status: 403 });

        if (action === 'delete') {
            if (isWeddingPhotoPath(photo.cloudinary_public_id, weddingId)) {
                const { error: storageError } = await db.storage
                    .from(photo.storage_bucket === 'quickweds-guest-photos' ? 'quickweds-guest-photos' : 'quickweds')
                    .remove([photo.cloudinary_public_id]);
                if (storageError) {
                    throw new Error('Unable to remove photo storage. Please retry.');
                }
            } else if (photo.cloudinary_public_id) {
                console.warn('Skipping storage removal for non-standard wedding photo path:', {
                    weddingId,
                    photoId,
                    bucket: photo.storage_bucket,
                });
            }

            const { error: deleteError } = await db
                .from('wedding_photos')
                .delete()
                .eq('id', photoId)
                .eq('wedding_id', weddingId);
            if (deleteError) throw deleteError;
            await invalidateDashboardCounters(weddingId);
            return NextResponse.json({ success: true, deletedId: photoId });
        }

        const now = new Date().toISOString();
        const update = action === 'approve'
            ? { status: 'approved', is_approved: true, approved_at: now, rejected_at: null }
            : { status: 'rejected', is_approved: false, rejected_at: now };

        const { data, error: updateError } = await db
            .from('wedding_photos')
            .update(update)
            .eq('id', photoId)
            .eq('wedding_id', weddingId)
            .select('id, storage_bucket, cloudinary_public_id, cloudinary_url, uploader_name, caption, message, is_approved, status, upload_source, created_at, approved_at, rejected_at')
            .single();

        if (updateError) throw updateError;
        await invalidateDashboardCounters(weddingId);
        return NextResponse.json({ success: true, photo: (await hydratePhotoUrls(db, [data],weddingId))[0] });
    } catch (err) {
        console.error('Photo moderation error:', err);
        return NextResponse.json({ error: 'Unable to update photo.' }, { status: 500 });
    }
}
