import { getMonetization, getWeddingFeatureAccess } from '@/lib/monetization-server';
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { isKnownAdminEmail } from '@/lib/admin';
import { hasAccountPro } from '@/lib/account';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sanitizeWeddingId } from '@/lib/rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';
import { getProPublishTemplateLabel } from '@/lib/pro-templates';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    try {
        const body = await req.json().catch(() => ({}));
        const template = typeof body?.template === 'string' ? body.template.trim() : 'classic';
        const templateStyle = typeof body?.templateStyle === 'string' ? body.templateStyle.trim() : undefined;
        const editId = sanitizeWeddingId(typeof body?.editId === 'string' ? body.editId : '');

        const config = (await getMonetization()).config;
        const collectionLabel = getProPublishTemplateLabel({ template, template_style: templateStyle }) || (!config.freeTemplateIds.includes(template) ? 'Premium' : null);
        if (!collectionLabel) {
            return NextResponse.json({ allowed: true, requiresPro: false });
        }

        const isAdmin = Boolean(user.email_confirmed_at && isKnownAdminEmail(user.email));
        if (isAdmin) {
            return NextResponse.json({ allowed: true, requiresPro: false, reason: 'admin' });
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const db = getSupabaseAdminClient() as any;

        const { data: profile, error: profileError } = await db
            .from('user_app_profiles')
            .select('is_pro, payment_status')
            .eq('user_id', user.id)
            .maybeSingle();

        if (profileError && profileError.code !== '42P01' && profileError.code !== 'PGRST205') {
            throw profileError;
        }

        if (!editId && hasAccountPro(profile)) {
            return NextResponse.json({ allowed: true, requiresPro: false, reason: 'account_pro' });
        }

        if (editId) {
            const access = await getWeddingAccess(db, user, editId, {
                select: 'id, user_id, is_premium, payment_status, template, template_style',
                collaboratorRoles: ['partner'],
            });

            if (!access.wedding || !access.canManage) {
                return NextResponse.json({ error: 'You do not have permission to edit this wedding.' }, { status: 403 });
            }

            if (access.wedding.is_premium || access.wedding.payment_status === 'paid') {
                return NextResponse.json({ allowed: true, requiresPro: false, reason: 'wedding_pro' });
            }

            const status = await getWeddingFeatureAccess(db, editId, { feature: 'publish', style: templateStyle });
            if (status.hasPro) return NextResponse.json({ allowed: true, requiresPro: false, reason: 'owner_pro' });
            const legacy = status.legacyTemplate;
            if (legacy?.published && legacy.template === template && (legacy.template_style || 'default') === (templateStyle || 'default')) {
                return NextResponse.json({ allowed: true, requiresPro: false, grandfathered: true, reason: 'grandfathered' });
            }
        }

        return NextResponse.json({
            allowed: false,
            requiresPro: true,
            scope: editId ? 'wedding' : 'account',
            collectionLabel,
        });
    } catch (error) {
        console.error('Builder can-publish check error:', error);
        return NextResponse.json({ error: 'Unable to verify Pro publishing eligibility.' }, { status: 500 });
    }
}
