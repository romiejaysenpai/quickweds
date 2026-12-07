import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { sanitizeWeddingId } from '@/lib/rate-limiter';
import { createRsvpAccessToken, getRsvpManageUrl } from '@/lib/rsvp-access';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

/** Only a wedding manager may share a private capability for a guest without email. */
export async function POST(req: NextRequest) {
    try {
        const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
        if (auth.response) return auth.response;
        const body = await req.json().catch(() => null);
        const weddingId = sanitizeWeddingId(typeof body?.weddingId === 'string' ? body.weddingId : '');
        const id = typeof body?.id === 'string' ? body.id.trim() : '';
        if (!weddingId || !/^[a-zA-Z0-9-]{1,100}$/.test(id)) {
            return NextResponse.json({ error: 'A wedding and guest are required.' }, { status: 400, headers });
        }
        const db = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(db, auth.user, weddingId, {
            select: 'id, user_id', collaboratorRoles: ['partner', 'coordinator'],
        });
        if (!access.wedding) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404, headers });
        if (!access.canManage) return NextResponse.json({ error: 'You do not have permission to manage this guest list.' }, { status: 403, headers });
        const { data: guest, error } = await db.from('rsvps').select('id, guest_email')
            .eq('id', id).eq('wedding_id', weddingId).maybeSingle();
        if (error) throw error;
        if (!guest) return NextResponse.json({ error: 'Guest not found.' }, { status: 404, headers });
        const token = createRsvpAccessToken(weddingId, guest.id, guest.guest_email || '');
        return NextResponse.json({ manageRsvpUrl: getRsvpManageUrl(weddingId, guest.id, token), expiresIn: 1800 }, { headers });
    } catch {
        console.error('Planner RSVP link creation failed');
        return NextResponse.json({ error: 'Unable to create an RSVP link. Please try again.' }, { status: 500, headers });
    }
}
