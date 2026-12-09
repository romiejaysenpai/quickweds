import { NextRequest, NextResponse } from 'next/server';
import { getStripe, PRICING } from '@/lib/stripe';
import { checkoutSchema, validateRequest } from '@/lib/validations';
import { getRequestUser } from '@/lib/api-auth';
import { getSupabaseAdminClient } from '@/lib/supabase-admin';
import { createRateLimitMiddleware, getClientIP, sanitizeWeddingId } from '@/lib/rate-limit';
import { getWeddingAccess } from '@/lib/wedding-access';
import { verifyPriceQuote } from '@/lib/pro-pricing-server';
import { getMonetization, recordMonetizationEvent } from '@/lib/monetization-server';
import { activeOffer } from '@/lib/monetization';

export async function POST(req: NextRequest) {
    const userAgent = req.headers.get('user-agent') || '';
    if (req.headers.get('x-quickweds-client') === 'ios-capacitor' || userAgent.includes('QuickWeds-iOS-App')) {
        return NextResponse.json(
            { error: 'Paid upgrades are managed on the QuickWeds website.' },
            { status: 403 }
        );
    }

    const { user, error: authError } = await getRequestUser(req);
    if (!user) {
        return NextResponse.json({ error: authError || 'Please sign in to continue checkout.' }, { status: 401 });
    }

    const rateLimit = createRateLimitMiddleware('CHECKOUT');
    const rateKey = `user:${user.id}:${getClientIP(req)}`;
    const limited = await rateLimit.check(rateKey);
    if (limited.limited) return limited.response;

    try {
        const body = await req.json().catch(() => null);
        if (!body || typeof body !== 'object') {
            return NextResponse.json({ error: 'Invalid checkout request payload.' }, { status: 400 });
        }
        const validation = validateRequest(checkoutSchema, body);

        if (!validation.success) {
            return NextResponse.json({ error: validation.errors }, { status: 400 });
        }

        const requestedScope = validation.data.scope || (validation.data.weddingId ? 'wedding' : 'account');
        const scope = requestedScope === 'account' ? 'account' : 'wedding';
        // Only one price exists today, so never trust a client-supplied higher-tier plan label.
        const plan = scope === 'account' ? 'account_pro' : 'planner_pro';
        const weddingId = validation.data.weddingId ? sanitizeWeddingId(validation.data.weddingId) : '';
        const userId = user.id;

        if (scope === 'wedding' && !weddingId) {
            return NextResponse.json({ error: 'Wedding ID is required for Planner Pro checkout.' }, { status: 400 });
        }

        const db = getSupabaseAdminClient() as any;

        if (plan === 'account_pro') {
            const { data: userProfile, error: userProfileError } = await db
                .from('user_app_profiles')
                .select('is_pro, payment_status')
                .eq('user_id', user.id)
                .maybeSingle();

            if (userProfileError && userProfileError.code !== '42P01' && userProfileError.code !== 'PGRST205') {
                console.error('Stripe checkout account profile lookup failed:', userProfileError);
                return NextResponse.json({ error: 'Unable to verify account plan status right now. Please try again.' }, { status: 500 });
            }

            const hasAccountPro = Boolean(userProfile?.is_pro || userProfile?.payment_status === 'paid');
            if (hasAccountPro) {
                return NextResponse.json(
                    { error: 'Account Pro is already unlocked for this account.' },
                    { status: 409 }
                );
            }
        }

        if (scope === 'wedding') {
            const access = await getWeddingAccess(db, user, weddingId, {
                select: 'id, user_id, deleted_at, is_premium, payment_status',
                collaboratorRoles: ['partner'],
            });

            if (!access.wedding || access.wedding.deleted_at) {
                return NextResponse.json({ error: 'Wedding not found.' }, { status: 404 });
            }

            if (!access.canManage) {
                return NextResponse.json({ error: 'You do not have permission to upgrade this wedding.' }, { status: 403 });
            }

            const { data: ownerProfile, error: ownerProfileError } = await db
                .from('user_app_profiles')
                .select('is_pro, payment_status')
                .eq('user_id', access.wedding.user_id)
                .maybeSingle();

            if (ownerProfileError && ownerProfileError.code !== '42P01' && ownerProfileError.code !== 'PGRST205') {
                console.error('Stripe checkout owner profile lookup failed:', ownerProfileError);
                return NextResponse.json({ error: 'Unable to verify wedding plan status right now. Please try again.' }, { status: 500 });
            }

            const ownerHasAccountPro = Boolean(ownerProfile?.is_pro || ownerProfile?.payment_status === 'paid');

            if (
                access.wedding.is_premium ||
                access.wedding.payment_status === 'paid' ||
                ownerHasAccountPro
            ) {
                return NextResponse.json(
                    { error: 'Planner Pro is already unlocked for this wedding.' },
                    { status: 409 }
                );
            }
        }

        const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
        const appUrl = configuredAppUrl || (process.env.NODE_ENV === 'production' ? 'https://www.quickweds.site' : req.nextUrl.origin);
        const settings = await getMonetization(db);
        const offer = activeOffer(settings.config, Math.round(PRICING.PLANNER_PRO_PRICE * 100));
        if (settings.config.pricing.enabled && !validation.data.priceQuote) return NextResponse.json({ error: 'Refresh QuickWeds to review the current price before checkout.' }, { status: 409 });
        const quote = validation.data.priceQuote ? verifyPriceQuote(validation.data.priceQuote) : null;
        if (validation.data.priceQuote && !quote) {
            return NextResponse.json({ error: 'Your price quote expired or changed. Refresh the price and try again.' }, { status: 409 });
        }
        // Older clients retain the original PHP checkout behavior.
        const currency = quote?.currency.toLowerCase() || PRICING.CURRENCY;
        const amountMinor = quote?.amountMinor ?? offer.amountMinor;
        const attribution = { userId, weddingId, scope, feature: validation.data.feature, source: validation.data.source, campaignId: quote ? quote.campaignId ?? null : offer.campaignId, configVersion: quote?.configVersion ?? settings.version };
        await recordMonetizationEvent(db, { ...attribution, eventType: 'checkout_attempted' });
        const productName = scope === 'account' ? 'QuickWeds Account Pro' : 'QuickWeds Planner Pro';
        const productDescription = scope === 'account'
            ? 'Account-level unlock for more than 3 wedding websites and planner access across owned weddings.'
            : 'One-time unlock for unlimited guest emails, full planner tools, seating, reminders, collaborators, Google Calendar, photo tools, exports, and custom domains.';
        const successUrl = scope === 'account'
            ? `${appUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&scope=account&plan=${plan}`
            : `${appUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}&wedding_id=${encodeURIComponent(weddingId)}&plan=${plan}`;
        const cancelUrl = scope === 'account'
            ? `${appUrl}/payment/cancel?scope=account`
            : `${appUrl}/payment/cancel?wedding_id=${encodeURIComponent(weddingId)}`;

        const stripe = getStripe();
        const amountCents = amountMinor;
        const idempotencyBucket = Math.floor(Date.now() / 30000);
        const idempotencyKey = `qw-checkout:${userId}:${scope}:${weddingId || 'account'}:${currency}:${amountCents}:${idempotencyBucket}`;

        // Create Stripe checkout session with short-window idempotency key to prevent double-click duplicates
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            adaptive_pricing: { enabled: false },
            customer_email: user.email ?? undefined,
            client_reference_id: user.id,
            line_items: [
                {
                    price_data: {
                        currency,
                        product_data: {
                            name: productName,
                            description: productDescription,
                            ...(appUrl.startsWith('https://') && !appUrl.includes('localhost')
                                ? { images: [`${appUrl}/logo.png`] }
                                : {}),
                        },
                        unit_amount: amountCents,
                    },
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: successUrl,
            cancel_url: cancelUrl,
            metadata: {
                ...(weddingId ? { weddingId } : {}),
                ...(userId ? { userId } : {}),
                scope,
                plan,
                feature: validation.data.feature || 'pro',
                source: validation.data.source || 'app',
                campaignId: (quote ? quote.campaignId : offer.campaignId) || '',
                configVersion: String(quote?.configVersion ?? settings.version),
                expectedAmount: String(amountCents),
                expectedCurrency: currency,
            },
        }, { idempotencyKey });

        await recordMonetizationEvent(db, { ...attribution, eventType: 'checkout_created', eventKey: `checkout:${session.id}` });
        return NextResponse.json({ url: session.url }, { headers: limited.headers });
    } catch (error: unknown) {
        console.error('Stripe checkout error:', error);
        return NextResponse.json({ error: 'Unable to start checkout right now. Please try again.' }, { status: 500 });
    }
}
