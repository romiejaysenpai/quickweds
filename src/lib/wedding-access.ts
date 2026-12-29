import 'server-only';

import type { User } from '@supabase/supabase-js';
import { isKnownAdminEmail } from '@/lib/admin';

export type WeddingAccessRole = 'owner' | 'partner' | 'coordinator' | 'admin' | null;

type WeddingAccessOptions = {
    select?: string;
    collaboratorRoles?: Array<'partner' | 'coordinator'>;
};

export async function getWeddingAccess(
    db: any,
    user: Pick<User, 'id' | 'email'> & { email_confirmed_at?: string | null },
    weddingId: string,
    options: WeddingAccessOptions = {}
) {
    const collaboratorRoles = options.collaboratorRoles || ['partner', 'coordinator'];
    const select = options.select || 'id, user_id';

    const { data: wedding, error: weddingError } = await db
        .from('weddings')
        .select(select)
        .eq('id', weddingId)
        .is('deleted_at', null)
        .maybeSingle();

    if (weddingError) throw weddingError;
    if (!wedding) {
        return { wedding: null, role: null as WeddingAccessRole, canManage: false };
    }

    if (user.email_confirmed_at && isKnownAdminEmail(user.email)) {
        return { wedding, role: 'admin' as WeddingAccessRole, canManage: true };
    }

    if (wedding.user_id === user.id) {
        return { wedding, role: 'owner' as WeddingAccessRole, canManage: true };
    }

    // Email-based access requires proof of ownership of that email address.
    const userEmail = user.email_confirmed_at ? user.email?.trim().toLowerCase() : undefined;
    if (!userEmail || collaboratorRoles.length === 0) {
        return { wedding, role: null as WeddingAccessRole, canManage: false };
    }

    const { data: collaborator, error: collaboratorError } = await db
        .from('wedding_collaborators')
        // Keep access compatible with pre-migration databases. Never return the raw invitation.
        .select('*')
        .eq('wedding_id', weddingId)
        .eq('email', userEmail)
        .eq('status', 'accepted')
        .in('role', collaboratorRoles)
        .maybeSingle();

    if (collaboratorError) throw collaboratorError;

    return {
        wedding,
        role: collaborator?.role || null,
        canManage: Boolean(collaborator),
        ...(collaborator?.role === 'coordinator' ? { coordinatorFinance: collaborator.can_manage_finances === true } : {}),
    };
}
