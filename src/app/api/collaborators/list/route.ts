import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';

const removeSchema = z.object({
    weddingId: z.string().min(1).max(100),
    collaboratorId: z.string().uuid(),
});

export async function GET(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) {
        return NextResponse.json({ error: 'Unauthorized', collaborators: [] }, { status: auth.response.status });
    }
    const { user } = auth;

    let supabase: ReturnType<typeof getSupabaseAdminClient>;
    try {
        supabase = getSupabaseAdminClient();
    } catch {
        return NextResponse.json({ error: 'Server configuration error', collaborators: [] }, { status: 500 });
    }

    const { searchParams } = new URL(req.url);
    const weddingId = searchParams.get('weddingId')?.trim();

    if (!weddingId) {
        return NextResponse.json({ error: 'Wedding ID is required', collaborators: [] }, { status: 400 });
    }

    try {
        const access = await getWeddingAccess(supabase as any, user, weddingId, {
            select: 'id, user_id',
            collaboratorRoles: ['partner', 'coordinator'],
        });

        if (!access.wedding) {
            return NextResponse.json({ error: 'Wedding not found', collaborators: [] }, { status: 404 });
        }

        if (!access.canManage) {
            return NextResponse.json({ error: 'Access denied', collaborators: [] }, { status: 403 });
        }

        const { data, error: collaboratorError } = await (supabase as any)
            .from('wedding_collaborators')
            .select('*')
            .eq('wedding_id', weddingId)
            .order('created_at', { ascending: true });

        if (collaboratorError) {
            console.error('Collaborator list failed:', collaboratorError);
            return NextResponse.json({ error: 'Unable to load collaborators', collaborators: [] }, { status: 500 });
        }

        return NextResponse.json({ collaborators: (data || []).map((row: Record<string, unknown>) => ({
            id: row.id, email: row.email, role: row.role, status: row.status, created_at: row.created_at,
            can_manage_finances: row.can_manage_finances === true,
        })) });
    } catch (err) {
        console.error('Collaborator list error:', err);
        return NextResponse.json({
            error: 'Unable to load collaborators',
            collaborators: [],
        }, { status: 500 });
    }
}

export async function PATCH(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const parsed = removeSchema.extend({ enabled: z.boolean() }).safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: 'Invalid permission request.' }, { status: 400 });

    const { weddingId, collaboratorId, enabled } = parsed.data;
    try {
        const db = getSupabaseAdminClient() as any;
        const access = await getWeddingAccess(db, auth.user, weddingId, { collaboratorRoles: [] });
        if (!access.wedding || access.wedding.user_id !== auth.user.id) {
            return NextResponse.json({ error: 'Only the wedding owner can change this permission.' }, { status: 403 });
        }
        const { data, error } = await db.from('wedding_collaborators')
            .update({ can_manage_finances: enabled })
            .eq('wedding_id', weddingId).eq('id', collaboratorId)
            .eq('role', 'coordinator').eq('status', 'accepted')
            .select('can_manage_finances').maybeSingle();
        if (error) throw error;
        if (!data || data.can_manage_finances !== enabled) {
            return NextResponse.json({ error: 'Accepted coordinator not found.' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Coordinator permission update failed', error);
        return NextResponse.json({ error: 'Unable to change coordinator permissions.' }, { status: 500 });
    }
}

export async function DELETE(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    const parsed = removeSchema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
        return NextResponse.json({ error: 'Invalid removal request.' }, { status: 400 });
    }

    try {
        const supabase = getSupabaseAdminClient() as any;
        const { weddingId, collaboratorId } = parsed.data;
        const access = await getWeddingAccess(supabase, user, weddingId, {
            select: 'id, user_id',
            collaboratorRoles: ['partner'],
        });

        if (!access.wedding) {
            return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        }

        const { data: target, error: targetError } = await supabase
            .from('wedding_collaborators')
            .select('id, email')
            .eq('id', collaboratorId)
            .eq('wedding_id', weddingId)
            .maybeSingle();

        if (targetError) throw targetError;
        if (!target) {
            return NextResponse.json({ error: 'Collaborator not found.' }, { status: 404 });
        }

        const isSelf = Boolean(user.email && String(target.email || '').trim().toLowerCase() === user.email.trim().toLowerCase());
        if (!access.canManage && !isSelf) {
            return NextResponse.json({ error: 'Only the wedding owner, partner, or the invited user can remove this entry.' }, { status: 403 });
        }

        const { error: deleteError } = await supabase
            .from('wedding_collaborators')
            .delete()
            .eq('id', collaboratorId)
            .eq('wedding_id', weddingId);

        if (deleteError) throw deleteError;
        return NextResponse.json({ success: true });
    } catch (err) {
        console.error('Collaborator removal error:', err);
        return NextResponse.json({ error: 'Unable to remove collaborator.' }, { status: 500 });
    }
}
