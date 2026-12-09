import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { isKnownAdminEmail } from '@/lib/admin';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { monetizationSchema } from '@/lib/monetization';
import { getMonetization, invalidateMonetizationCache } from '@/lib/monetization-server';
import { TEMPLATES } from '@/lib/template-catalog';
export const dynamic = 'force-dynamic';
async function admin(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'ADMIN_ACTION');
    if (auth.response) return auth;
    if (!auth.user.email_confirmed_at || !isKnownAdminEmail(auth.user.email)) return { response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };
    return auth;
}
export async function GET(req: NextRequest) {
    const auth = await admin(req); if (auth.response) return auth.response;
    try {
        const db = getSupabaseAdminClient() as any;
        const settings = await getMonetization(db);
        const { data: report, error } = await db.rpc('quickweds_monetization_report');
        return NextResponse.json({ ...settings, report: error ? null : report }, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch { return NextResponse.json({ error: 'Unable to load monetization settings.' }, { status: 503 }); }
}
export async function PUT(req: NextRequest) {
    const auth = await admin(req); if (auth.response) return auth.response;
    const body = await req.json().catch(() => ({}));
    const parsed = monetizationSchema.safeParse(body.config);
    if (!parsed.success || !Number.isInteger(body.version) || body.version < 1) return NextResponse.json({ error: parsed.success ? 'Invalid version.' : parsed.error.issues.map(issue => issue.message).join(' ') }, { status: 400 });
    if (parsed.data.freeTemplateIds.some(id => !TEMPLATES.some(template => template.id === id))) return NextResponse.json({ error: 'Choose templates from the existing catalog.' }, { status: 400 });
    try {
        const db = getSupabaseAdminClient() as any;
        const { data, error } = await db.rpc('quickweds_save_monetization_config', { p_config: parsed.data, p_version: body.version, p_user: auth.user.id });
        if (error) return NextResponse.json({ error: String(error.message).includes('version') ? 'Settings changed in another session. Reload before saving.' : 'Unable to save settings.' }, { status: 409 });
        await invalidateMonetizationCache();
        return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
    } catch { return NextResponse.json({ error: 'Unable to save settings.' }, { status: 503 }); }
}
