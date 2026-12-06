import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSupportedCurrencyCode, type SupportedCurrencyCode } from '@/lib/currency';
import { currencyDivisor, type ProPriceQuote } from '@/lib/pro-pricing';
import { PRICING } from '@/lib/stripe';

const quoteLifetime = 15 * 60 * 1000;
const maxRateAge = 48 * 60 * 60 * 1000;
type QuotePayload = Pick<ProPriceQuote, 'currency' | 'amountMinor' | 'baseAmountMinor' | 'expiresAt'>;

function sign(payload: string) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('Checkout pricing is unavailable');
    return createHmac('sha256', key).update(`quickweds-pro-price-v1:${payload}`).digest('base64url');
}

export function createPriceQuote(currency: SupportedCurrencyCode, rate: number, fallback = false, now = Date.now()): ProPriceQuote {
    const baseAmountMinor = Math.round(PRICING.PLANNER_PRO_PRICE * 100);
    const amountMinor = Math.round(baseAmountMinor / 100 * rate * currencyDivisor(currency));
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 99999999) throw new Error('Invalid converted price');
    const payload: QuotePayload = { currency, amountMinor, baseAmountMinor, expiresAt: now + quoteLifetime };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return { ...payload, fallback, token: `${encoded}.${sign(encoded)}` };
}

export function verifyPriceQuote(token: string, now = Date.now()): QuotePayload | null {
    if (!token || token.length > 2048) return null;
    try {
        const [encoded, signature, extra] = token.split('.');
        if (!encoded || !signature || extra) return null;
        const expected = Buffer.from(sign(encoded));
        const actual = Buffer.from(signature);
        if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
        const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString()) as QuotePayload;
        if (!getSupportedCurrencyCode(payload.currency) || payload.currency !== payload.currency.toUpperCase()
            || !Number.isSafeInteger(payload.amountMinor) || payload.amountMinor <= 0 || payload.amountMinor > 99999999
            || payload.baseAmountMinor !== Math.round(PRICING.PLANNER_PRO_PRICE * 100)
            || !Number.isSafeInteger(payload.expiresAt) || payload.expiresAt <= now || payload.expiresAt > now + quoteLifetime) return null;
        return payload;
    } catch { return null; }
}

export async function getPriceQuote(currency: SupportedCurrencyCode): Promise<ProPriceQuote> {
    if (currency === 'PHP') return createPriceQuote('PHP', 1);
    try {
        const response = await fetch('https://open.er-api.com/v6/latest/PHP', {
            next: { revalidate: 86400 }, signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) throw new Error('Exchange rates unavailable');
        const data = await response.json();
        const updatedAt = Number(data.time_last_update_unix) * 1000;
        const rate = data.rates?.[currency];
        if (data.result !== 'success' || data.base_code !== 'PHP' || !Number.isFinite(updatedAt)
            || updatedAt > Date.now() + 300000 || Date.now() - updatedAt > maxRateAge
            || typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) throw new Error('Invalid exchange rates');
        return createPriceQuote(currency, rate);
    } catch {
        console.warn('Local Pro pricing unavailable; showing PHP checkout price.');
        return createPriceQuote('PHP', 1, true);
    }
}
