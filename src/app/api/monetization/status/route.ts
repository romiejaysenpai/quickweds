import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { getWeddingPlanStatus } from '@/lib/monetization-server';
export async function GET(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req); if (auth.response) return auth.response;
    try {
        const db = getSupabaseAdminClient() as any;
        const id = req.nextUrl.searchParams.get('weddingId') || '';
        const access = await getWeddingAccess(db, auth.user, id, { select: 'id,user_id', collaboratorRoles: ['partner','coordinator'] });
        if (!access.canManage) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        return NextResponse.json(await getWeddingPlanStatus(db, id), { headers: { 'Cache-Control': 'private, no-store' } });
    } catch { return NextResponse.json({ error: 'Plan usage unavailable.' }, { status: 503 }); }
}
