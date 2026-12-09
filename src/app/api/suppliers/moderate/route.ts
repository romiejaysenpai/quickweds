import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { getRequestUser } from '@/lib/api-auth';
import { isKnownAdminEmail } from '@/lib/admin';
import { createRateLimitMiddleware } from '@/lib/rate-limit';
import { clearServerCache } from '@/lib/server-cache';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import {
    getSupplierOwnerEmail,
    sendSupplierApprovedEmail,
    sendSupplierRejectedEmail,
} from '@/lib/supplier-notifications';
import type { SupplierProfile } from '@/lib/suppliers';

const ACTIONS = ['approve', 'reject', 'deactivate', 'feature', 'unfeature'] as const;

export async function POST(req: NextRequest) {
    const { user, error } = await getRequestUser(req);
    if (!user) return NextResponse.json({ error }, { status: 401 });
    if (!user.email_confirmed_at || !isKnownAdminEmail(user.email)) {
        return NextResponse.json({ error: 'Admin access required' }, { status: 403 });
    }

    const rateLimit = createRateLimitMiddleware('ADMIN_ACTION');
    const limited = await rateLimit.check(`supplier-moderate:${user.id}`);
    if (limited.limited) return limited.response;

    try {
        const body = await req.json().catch(() => ({}));
        const supplierId = String(body.supplierId || '');
        const action = String(body.action || '') as typeof ACTIONS[number];

        if (!supplierId || !ACTIONS.includes(action)) {
            return NextResponse.json({ error: 'Invalid supplier moderation request' }, { status: 400 });
        }

        const update =
            action === 'approve'
                ? { status: 'approved', is_active: true }
                : action === 'reject'
                    ? { status: 'rejected', is_active: false }
                    : action === 'deactivate'
                        ? { status: 'inactive', is_active: false }
                        : action === 'feature'
                            ? { is_featured: true }
                            : { is_featured: false };

        const db = getSupabaseAdminClient() as any;
        const { data, error: updateError } = await db
            .from('supplier_profiles')
            .update({ ...update, updated_at: new Date().toISOString() })
            .eq('id', supplierId)
            .select()
            .single();

        if (updateError) throw updateError;
        clearServerCache('supplier_profiles:');
        try {
            revalidatePath('/suppliers');
            if (data?.slug) revalidatePath(`/suppliers/${data.slug}`);
            if (data?.category) revalidatePath(`/suppliers/category/${encodeURIComponent(String(data.category).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}`);
            if (data?.province) revalidatePath(`/suppliers/location/${encodeURIComponent(String(data.province).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}`);
        } catch {
            // Safe outside request lifecycle
        }
        if (action === 'approve' || action === 'reject') {
            const profile = data as SupplierProfile;
            const ownerEmail = await getSupplierOwnerEmail(db, profile);

            if (action === 'approve') {
                await sendSupplierApprovedEmail(profile, ownerEmail);
            } else {
                await sendSupplierRejectedEmail(profile, ownerEmail);
            }
        }
        return NextResponse.json({ profile: data }, { headers: limited.headers });
    } catch (err) {
        console.error('Supplier moderation error:', err);
        return NextResponse.json({ error: 'Unable to moderate supplier' }, { status: 500 });
    }
}
