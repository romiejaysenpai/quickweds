import { recordMonetizationEvent } from '@/lib/monetization-server';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getStripe } from '@/lib/stripe';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sanitizeWeddingId } from '@/lib/rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';
import { paidSessionDetails, currentPaymentStatus } from '@/lib/stripe-payment';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    const auth = await getAuthenticatedRequest(req, 'AUTHENTICATED_DEFAULT');
    if (auth.response) return auth.response;
    const { user } = auth;

    try {
        const body = await req.json().catch(() => ({}));
        const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
        if (!sessionId || !/^cs_(?:test_|live_)?[A-Za-z0-9_]+$/.test(sessionId)) {
            return NextResponse.json({ error: 'Valid Stripe checkout session ID is required.' }, { status: 400 });
        }

        const stripe = getStripe();
        const session = await stripe.checkout.sessions.retrieve(sessionId);

        const scope = session.metadata?.scope || (session.metadata?.weddingId ? 'wedding' : 'account');
        const metadataUserId = session.metadata?.userId || '';
        const metadataWeddingId = sanitizeWeddingId(session.metadata?.weddingId || '');
        // Verify caller owns this checkout session
        if (metadataUserId && metadataUserId !== user.id) {
            return NextResponse.json({ error: 'You do not have permission to verify this payment.' }, { status: 403 });
        }

        const payment = paidSessionDetails(session);
        if (!payment) {
            return NextResponse.json({ verified: false, status: session.payment_status || 'unpaid' });
        }
        const currentStatus = await currentPaymentStatus(stripe, session);
        if (currentStatus !== 'paid') return NextResponse.json({ verified: false, status: currentStatus });

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabase = getSupabaseAdminClient() as any;

        if (scope === 'account') {
            if (!metadataUserId || metadataUserId !== user.id) {
                return NextResponse.json({ error: 'Session does not belong to this account.' }, { status: 403 });
            }

            const { data: existing, error: profileError } = await supabase
                .from('user_app_profiles')
                .select('stripe_checkout_session_id, payment_status')
                .eq('user_id', user.id)
                .maybeSingle();

            if (profileError) throw profileError;
            if (!(existing?.stripe_checkout_session_id === session.id && existing?.payment_status === 'paid')) {
                const now = new Date().toISOString();
                const { error } = await supabase
                    .from('user_app_profiles')
                    .upsert({
                        user_id: user.id,
                        is_pro: true,
                        plan_type: 'account_pro',
                        payment_status: 'paid',
                        payment_amount: payment.amount,
                        payment_currency: payment.currency,
                        stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : null,
                        stripe_checkout_session_id: session.id,
                        pro_unlocked_at: now,
                        updated_at: now,
                    }, { onConflict: 'user_id' });
                if (error) throw error;
            }

            await recordMonetizationEvent(supabase, { eventType: 'purchase_succeeded', userId: user.id, weddingId: undefined, scope: 'account', eventKey: `purchase:${session.id}`, campaignId: session.metadata?.campaignId, source: session.metadata?.source, feature: session.metadata?.feature, configVersion: Number(session.metadata?.configVersion || 0) });
        return NextResponse.json({ verified: true, scope: 'account' });
        }

        if (!metadataWeddingId) {
            return NextResponse.json({ error: 'Checkout session is missing wedding context.' }, { status: 400 });
        }

        const access = await getWeddingAccess(supabase, user, metadataWeddingId, {
            select: 'id, user_id, stripe_checkout_session_id, payment_status, deleted_at',
            collaboratorRoles: ['partner'],
        });
        const wedding = access.wedding;
        if (!wedding || wedding.deleted_at) return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        // Legacy sessions without a purchaser remain owner-only.
        if (!access.canManage || (!metadataUserId && wedding.user_id !== user.id)) {
            return NextResponse.json({ error: 'You do not have permission to verify this wedding payment.' }, { status: 403 });
        }

        if (!(wedding.stripe_checkout_session_id === session.id && wedding.payment_status === 'paid')) {
            const { error } = await supabase
                .from('weddings')
                .update({
                    payment_status: 'paid',
                    payment_amount: payment.amount,
                    payment_currency: payment.currency,
                    stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : null,
                    stripe_checkout_session_id: session.id,
                    is_premium: true,
                    plan_type: 'planner_pro',
                })
                .eq('id', metadataWeddingId);
            if (error) throw error;
        }

        await recordMonetizationEvent(supabase, { eventType: 'purchase_succeeded', userId: user.id, weddingId: metadataWeddingId, scope: 'wedding', eventKey: `purchase:${session.id}`, campaignId: session.metadata?.campaignId, source: session.metadata?.source, feature: session.metadata?.feature, configVersion: Number(session.metadata?.configVersion || 0) });
        return NextResponse.json({ verified: true, scope: 'wedding', weddingId: metadataWeddingId });
    } catch (error) {
        console.error('Stripe verify-session error:', error);
        return NextResponse.json({ error: 'Unable to verify payment status.' }, { status: 500 });
    }
}
