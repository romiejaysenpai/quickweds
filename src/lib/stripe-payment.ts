import 'server-only';
import type Stripe from 'stripe';
import { getSupportedCurrencyCode } from '@/lib/currency';
import { currencyDivisor } from '@/lib/pro-pricing';
import { PRICING } from '@/lib/stripe';

export function paidSessionDetails(session: Stripe.Checkout.Session) {
    const currency = getSupportedCurrencyCode(session.currency);
    const expectedCurrency = session.metadata?.expectedCurrency || 'php';
    const rawAmount = session.metadata?.expectedAmount;
    // Previously issued PHP sessions may not have amount metadata.
    const expectedAmount = rawAmount ? Number(rawAmount) : Math.round(PRICING.PLANNER_PRO_PRICE * 100);
    const scope = session.metadata?.scope || (session.metadata?.weddingId ? 'wedding' : 'account');
    const plan = session.metadata?.plan;
    if (!currency || (!rawAmount && currency !== 'PHP') || session.currency !== expectedCurrency
        || !Number.isSafeInteger(expectedAmount) || expectedAmount <= 0
        || session.mode !== 'payment' || session.payment_status !== 'paid'
        || session.amount_total !== expectedAmount
        || !['account', 'wedding'].includes(scope)
        || (plan && plan !== (scope === 'account' ? 'account_pro' : 'planner_pro') && plan !== 'premium' && plan !== 'elite')) return null;
    return { currency: currency.toLowerCase(), amount: expectedAmount / currencyDivisor(currency), scope };
}

// A Checkout Session stays "paid" after refunds/disputes. Check the current charge
// before granting access from a success-page retry or a delayed completion event.
export async function currentPaymentStatus(stripe: Stripe, session: Pick<Stripe.Checkout.Session, 'payment_intent' | 'currency' | 'amount_total'>): Promise<'paid' | 'refunded' | 'disputed' | 'unpaid'> {
    const intentId = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id;
    if (!intentId) return 'unpaid';
    const intent = await stripe.paymentIntents.retrieve(intentId, { expand: ['latest_charge'] });
    if (intent.status !== 'succeeded' || intent.currency !== session.currency || intent.amount_received !== session.amount_total) return 'unpaid';
    const charge = typeof intent.latest_charge === 'string' ? await stripe.charges.retrieve(intent.latest_charge) : intent.latest_charge;
    if (!charge || !charge.paid) return 'unpaid';
    if (charge.refunded) return 'refunded';
    if (charge.disputed) {
        const disputes = await stripe.disputes.list({ charge: charge.id, limit: 10 });
        if (disputes.has_more || !disputes.data.length || disputes.data.some(dispute => dispute.status !== 'won')) return 'disputed';
    }
    return 'paid';
}
