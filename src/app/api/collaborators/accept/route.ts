import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';

const acceptSchema = z.object({
    collaboratorId: z.string().uuid(),
});

export async function POST(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    let supabase: ReturnType<typeof getSupabaseAdminClient>;
    try {
        supabase = getSupabaseAdminClient();
    } catch {
        return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    const parsed = acceptSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
        return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid collaborator invite' }, { status: 400 });
    }

    const email = user.email?.trim().toLowerCase();
    if (!email) {
        return NextResponse.json({ error: 'Your account needs an email address to accept this invite' }, { status: 400 });
    }

    if (!user.email_confirmed_at) {
        return NextResponse.json({ error: 'Please confirm your email address before accepting a collaboration invite.' }, { status: 403 });
    }

    const { data: invite, error: inviteError } = await (supabase as any)
        .from('wedding_collaborators')
        .select('*')
        .eq('id', parsed.data.collaboratorId)
        .maybeSingle();

    if (inviteError) {
        console.error('Collaborator invite lookup failed:', inviteError);
        return NextResponse.json({ error: 'Unable to verify invite right now.' }, { status: 500 });
    }

    if (!invite) {
        return NextResponse.json({ error: 'Invite not found' }, { status: 404 });
    }

    if (String(invite.email || '').trim().toLowerCase() !== email) {
        return NextResponse.json({ error: 'This invite belongs to a different email address' }, { status: 403 });
    }

    if (invite.status !== 'pending') {
        return NextResponse.json({ error: 'This invitation is no longer pending.' }, { status: 409 });
    }

    // Ensure the target wedding has not been soft-deleted
    const { data: wedding, error: weddingError } = await (supabase as any)
        .from('weddings')
        .select('id')
        .eq('id', invite.wedding_id)
        .is('deleted_at', null)
        .maybeSingle();

    if (weddingError) {
        console.error('Collaborator wedding lookup failed:', weddingError);
        return NextResponse.json({ error: 'Unable to verify wedding right now.' }, { status: 500 });
    }

    if (!wedding) {
        return NextResponse.json({ error: 'This wedding workspace is no longer available.' }, { status: 404 });
    }

    const { data: collaborator, error: updateError } = await (supabase as any)
        .from('wedding_collaborators')
        .update({ status: 'accepted' })
        .eq('id', parsed.data.collaboratorId)
        .eq('status', 'pending')
        .select()
        .maybeSingle();

    if (updateError) {
        console.error('Collaborator accept update failed:', updateError);
        return NextResponse.json({ error: 'Unable to accept invite right now.' }, { status: 500 });
    }

    if (!collaborator) {
        return NextResponse.json({ error: 'This invitation is no longer pending.' }, { status: 409 });
    }

    return NextResponse.json({ collaborator });
}
