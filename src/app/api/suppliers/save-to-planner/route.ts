import { getFreePlanLimits } from '@/lib/monetization-server';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { isKnownAdminEmail } from '@/lib/admin';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import type { SupplierProfile } from '@/lib/suppliers';
import { hasPlannerProAccess } from '@/lib/planner-limits';

export async function POST(req: NextRequest) {
    const { user, error } = await getRequestUser(req);
    if (!user) return NextResponse.json({ error, code: 'auth_required' }, { status: 401 });

    try {
        const body = await req.json();
        const supplierId = String(body.supplierId || '');
        const requestedWeddingId = body.weddingId ? String(body.weddingId) : '';

        if (!supplierId) {
            return NextResponse.json({ error: 'Supplier is required', code: 'missing_supplier' }, { status: 400 });
        }

        const db = getSupabaseAdminClient() as any;
        const FREE_PLAN_LIMITS = await getFreePlanLimits();
        const { data: supplier, error: supplierError } = await db
            .from('supplier_profiles')
            .select('*')
            .eq('id', supplierId)
            .eq('status', 'approved')
            .eq('is_active', true)
            .maybeSingle();

        if (supplierError) throw supplierError;
        if (!supplier) {
            return NextResponse.json({ error: 'Supplier is not available', code: 'supplier_unavailable' }, { status: 404 });
        }

        let weddingQuery = db
            .from('weddings')
            .select('id, user_id, is_premium, payment_status, bride_name, groom_name')
            .is('deleted_at', null)
            .order('created_at', { ascending: false });

        if (requestedWeddingId) {
            weddingQuery = weddingQuery.eq('id', requestedWeddingId);
        } else {
            weddingQuery = weddingQuery.eq('user_id', user.id).limit(1);
        }

        const { data: weddings, error: weddingError } = await weddingQuery;
        if (weddingError) throw weddingError;

        const wedding = Array.isArray(weddings) ? weddings[0] : weddings;
        if (!wedding) {
            return NextResponse.json(
                { error: 'Create a wedding site before saving suppliers.', code: 'needs_wedding' },
                { status: 409 }
            );
        }

        const isAdmin = Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email));
        let canManage = isAdmin || wedding.user_id === user.id;

        if (!canManage && user.email_confirmed_at && user.email) {
            const { data: collaborator } = await db
                .from('wedding_collaborators')
                .select('*')
                .eq('wedding_id', wedding.id)
                .eq('email', user.email.toLowerCase())
                .maybeSingle();

            canManage = collaborator?.status === 'accepted' && (collaborator.role === 'partner'
                || (collaborator.role === 'coordinator' && collaborator.can_manage_finances === true));
        }

        if (!canManage) {
            return NextResponse.json({ error: 'You cannot manage this wedding.', code: 'access_denied' }, { status: 403 });
        }

        const { data: ownerProfile, error: ownerProfileError } = await db
            .from('user_app_profiles')
            .select('is_pro, payment_status')
            .eq('user_id', wedding.user_id)
            .maybeSingle();

        if (ownerProfileError) throw ownerProfileError;

        const hasPlannerAccess = hasPlannerProAccess({ isAdmin, wedding, accountProfile: ownerProfile });

        const profile = supplier as SupplierProfile;
        const vendorPayload = {
            role: profile.category,
            name: profile.business_name,
            email: profile.email,
            phone: profile.phone || profile.whatsapp,
            notes: `Saved from QuickWeds Supplier Directory: /suppliers/${profile.slug}`,
            amount: 0,
            payment_status: 'not paid',
            payment_method: 'other',
        };

        const { data: existing, error: existingError } = await db
            .from('planner_vendors')
            .select('id')
            .eq('wedding_id', wedding.id)
            .eq('directory_supplier_id', supplierId)
            .maybeSingle();

        if (existingError) throw existingError;
        if (existing) {
            const updatePayload: Record<string, unknown> = {
                role: profile.category,
                name: profile.business_name,
            };
            if (profile.email) updatePayload.email = profile.email;
            if (profile.phone || profile.whatsapp) updatePayload.phone = profile.phone || profile.whatsapp;
            const { error: updateError } = await db
                .from('planner_vendors')
                .update(updatePayload)
                .eq('id', existing.id);

            if (updateError) throw updateError;
            return NextResponse.json({ vendorId: existing.id, weddingId: wedding.id, alreadySaved: true });
        }

        if (!hasPlannerAccess) {
            const { count, error: vendorCountError } = await db
                .from('planner_vendors')
                .select('id', { count: 'exact', head: true })
                .eq('wedding_id', wedding.id);

            if (vendorCountError) throw vendorCountError;
            if (Number(count || 0) >= FREE_PLAN_LIMITS.vendors) {
                return NextResponse.json(
                    {
                        error: `Free Planner Lite includes ${FREE_PLAN_LIMITS.vendors} saved suppliers/vendors. Upgrade to Planner Pro to save unlimited suppliers from the directory.`,
                        code: 'planner_lite_limit_reached',
                        weddingId: wedding.id,
                        limit: FREE_PLAN_LIMITS.vendors,
                        used: Number(count || 0),
                    },
                    { status: 402 }
                );
            }
        }

        const { data: vendor, error: insertError } = await db
            .from('planner_vendors')
            .insert({
                wedding_id: wedding.id,
                directory_supplier_id: supplierId,
                ...vendorPayload,
            })
            .select('id')
            .single();

        if (insertError) throw insertError;
        return NextResponse.json({ vendorId: vendor.id, weddingId: wedding.id, alreadySaved: false });
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to add supplier to Suppliers/Vendors';
        return NextResponse.json({ error: message, code: 'save_failed' }, { status: 500 });
    }
}
