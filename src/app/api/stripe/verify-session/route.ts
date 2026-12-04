import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedRequest } from '@/lib/api-rate-limit';
import { getStripe, PRICING } from '@/lib/stripe';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { sanitizeWeddingId } from '@/lib/rate-limit';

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

        const scope = session.metadata?.scope === 'account' ? 'account' : 'wedding';
        const metadataUserId = session.metadata?.userId || '';
        const metadataWeddingId = sanitizeWeddingId(session.metadata?.weddingId || '');
        const expectedAmount = Number(session.metadata?.expectedAmount || 0);
        const expectedCurrency = session.metadata?.expectedCurrency || PRICING.CURRENCY;
        const minAmountCents = expectedAmount > 0 ? expectedAmount : Math.round(PRICING.PLANNER_PRO_PRICE * 100);

        // Verify caller owns this checkout session
        if (metadataUserId && metadataUserId !== user.id) {
            return NextResponse.json({ error: 'You do not have permission to verify this payment.' }, { status: 403 });
        }

        const isPaid =
            session.mode === 'payment' &&
            session.payment_status === 'paid' &&
            session.currency === PRICING.CURRENCY &&
            expectedCurrency === PRICING.CURRENCY &&
            typeof session.amount_total === 'number' &&
            session.amount_total >= minAmountCents &&
            (expectedAmount <= 0 || session.amount_total === expectedAmount);

        if (!isPaid) {
            return NextResponse.json({ verified: false, status: session.payment_status || 'unpaid' });
        }

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const supabase = getSupabaseAdminClient() as any;

        if (scope === 'account') {
            if (!metadataUserId || metadataUserId !== user.id) {
                return NextResponse.json({ error: 'Session does not belong to this account.' }, { status: 403 });
            }

            const { data: existing } = await supabase
                .from('user_app_profiles')
                .select('stripe_checkout_session_id, payment_status')
                .eq('user_id', user.id)
                .maybeSingle();

            if (!(existing?.stripe_checkout_session_id === session.id && existing?.payment_status === 'paid')) {
                const now = new Date().toISOString();
                const { error } = await supabase
                    .from('user_app_profiles')
                    .upsert({
                        user_id: user.id,
                        is_pro: true,
                        plan_type: 'account_pro',
                        payment_status: 'paid',
                        payment_amount: (session.amount_total || 0) / 100,
                        stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : null,
                        stripe_checkout_session_id: session.id,
                        pro_unlocked_at: now,
                        updated_at: now,
                    }, { onConflict: 'user_id' });
                if (error) throw error;
            }

            return NextResponse.json({ verified: true, scope: 'account' });
        }

        if (!metadataWeddingId) {
            return NextResponse.json({ error: 'Checkout session is missing wedding context.' }, { status: 400 });
        }

        const { data: wedding, error: lookupError } = await supabase
            .from('weddings')
            .select('id, user_id, stripe_checkout_session_id, payment_status, deleted_at')
            .eq('id', metadataWeddingId)
            .maybeSingle();

        if (lookupError) throw lookupError;
        if (!wedding || wedding.deleted_at) {
            return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
        }
        if (wedding.user_id !== user.id) {
            return NextResponse.json({ error: 'You do not have permission to verify this wedding payment.' }, { status: 403 });
        }

        if (!(wedding.stripe_checkout_session_id === session.id && wedding.payment_status === 'paid')) {
            const { error } = await supabase
                .from('weddings')
                .update({
                    payment_status: 'paid',
                    payment_amount: (session.amount_total || 0) / 100,
                    stripe_payment_intent_id: typeof session.payment_intent === 'string' ? session.payment_intent : null,
                    stripe_checkout_session_id: session.id,
                    is_premium: true,
                    plan_type: 'planner_pro',
                })
                .eq('id', metadataWeddingId);
            if (error) throw error;
        }

        return NextResponse.json({ verified: true, scope: 'wedding', weddingId: metadataWeddingId });
    } catch (error) {
        console.error('Stripe verify-session error:', error);
        return NextResponse.json({ error: 'Unable to verify payment status.' }, { status: 500 });
    }
}
