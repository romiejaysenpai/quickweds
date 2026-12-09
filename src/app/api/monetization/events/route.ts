import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getWeddingAccess } from '@/lib/wedding-access';
import { getMonetization, recordMonetizationEvent } from '@/lib/monetization-server';
const schema = z.object({ eventType: z.enum(['upgrade_impression','upgrade_cta_clicked','premium_preview']), weddingId: z.string().max(64).optional(), feature: z.string().max(100).optional(), source: z.string().max(100).optional(), campaignId: z.string().max(60).optional(), scope: z.enum(['account','wedding']).optional() });
export async function POST(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req); if (auth.response) return auth.response;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid event' }, { status: 400 });
    const db = getSupabaseAdminClient() as any;
    if (parsed.data.weddingId) {
        const access = await getWeddingAccess(db, auth.user, parsed.data.weddingId, { select: 'id,user_id', collaboratorRoles: ['partner','coordinator'] });
        if (!access.canManage) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const settings = await getMonetization(db);
    await recordMonetizationEvent(db, { ...parsed.data, userId: auth.user.id, configVersion: settings.version });
    return NextResponse.json({ success: true });
}
