import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { requireProFeature } from '@/lib/monetization-server';
import { invalidateWeddingPublicCache } from '@/lib/public-wedding';
export async function PATCH(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req); if (auth.response) return auth.response;
    const body = await req.json().catch(() => ({}));
    if (typeof body.weddingId !== 'string' || typeof body.hide !== 'boolean') return NextResponse.json({ error: 'Invalid branding settings.' }, { status: 400 });
    try {
        const db = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(db, auth.user, body.weddingId, { select: 'id,user_id,public_slug', collaboratorRoles: ['partner'] });
        if (!access.canManage) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        if (body.hide && !(await requireProFeature(db, body.weddingId))) return NextResponse.json({ error: 'Personalize your wedding footer with Pro.', code: 'planner_pro_required' }, { status: 402 });
        const { error } = await db.from('weddings').update({ hide_quickweds_branding: body.hide }).eq('id', body.weddingId);
        if (error) throw error;
        await invalidateWeddingPublicCache(body.weddingId, access.wedding?.public_slug);
        return NextResponse.json({ success: true });
    } catch { return NextResponse.json({ error: 'Unable to update branding.' }, { status: 503 }); }
}
