import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';

export async function GET(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) {
        return NextResponse.json({ error: 'Unauthorized', sharedWeddings: [] }, { status: auth.response.status });
    }
    const { user } = auth;

    let supabase: ReturnType<typeof getSupabaseAdminClient>;
    try {
        supabase = getSupabaseAdminClient();
    } catch {
        return NextResponse.json({ error: 'Server configuration error', sharedWeddings: [] }, { status: 500 });
    }

    const email = user.email_confirmed_at ? user.email?.trim().toLowerCase() : undefined;
    if (!email) {
        return NextResponse.json({ sharedWeddings: [] });
    }

    try {
        const { data: invites, error: inviteError } = await (supabase as any)
            .from('wedding_collaborators')
            .select('id, wedding_id, email, role, status, created_at')
            .eq('email', email)
            .order('created_at', { ascending: false });

        if (inviteError) {
            console.error('Shared weddings invite lookup failed:', inviteError);
            return NextResponse.json({ error: 'Unable to load shared weddings', sharedWeddings: [] }, { status: 500 });
        }

        if (!invites?.length) {
            return NextResponse.json({ sharedWeddings: [] });
        }

        const weddingIds = Array.from(new Set(invites.map((invite: any) => invite.wedding_id).filter(Boolean)));
        const { data: weddings, error: weddingError } = await (supabase as any)
            .from('weddings')
            .select('id, bride_name, groom_name, wedding_date, venue_name, hero_image, template, is_premium, planner_only, external_website_url, rsvp_page_enabled, deleted_at')
            .in('id', weddingIds);

        if (weddingError) {
            console.error('Shared weddings lookup failed:', weddingError);
            return NextResponse.json({ error: 'Unable to load shared weddings', sharedWeddings: [] }, { status: 500 });
        }

        const weddingById = new Map(
            (weddings || [])
                .filter((wedding: any) => !wedding.deleted_at)
                .map((wedding: any) => [wedding.id, wedding])
        );

        const sharedWeddings = invites
            .map((invite: any) => ({
                ...invite,
                wedding: weddingById.get(invite.wedding_id) || null,
            }))
            .filter((invite: any) => invite.wedding);

        return NextResponse.json({ sharedWeddings });
    } catch (err) {
        console.error('Shared weddings error:', err);
        return NextResponse.json({
            error: 'Unable to load shared weddings',
            sharedWeddings: [],
        }, { status: 500 });
    }
}
