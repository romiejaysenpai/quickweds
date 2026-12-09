import 'server-only';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { getSupportedCurrencyCode, type SupportedCurrencyCode } from '@/lib/currency';
import { currencyDivisor, type ProPriceQuote } from '@/lib/pro-pricing';
import { PRICING } from '@/lib/stripe';
import { getMonetization } from '@/lib/monetization-server';
import { activeOffer } from '@/lib/monetization';
import { redisJsonGet, redisJsonSet } from '@/lib/redis';

const quoteLifetime = 15 * 60 * 1000;
const maxRateAge = 48 * 60 * 60 * 1000;
const FX_CACHE_KEY = 'quickweds:fx:php-rates:v1';
const FX_CACHE_TTL_SECONDS = 6 * 60 * 60;
type CachedFxRates = { updatedAt: number; rates: Record<string, number> };
type QuotePayload = Pick<ProPriceQuote, 'currency' | 'amountMinor' | 'baseAmountMinor' | 'expiresAt' | 'campaignId' | 'configVersion'>;

function sign(payload: string) {
    const key = process.env.STRIPE_SECRET_KEY;
    if (!key) throw new Error('Checkout pricing is unavailable');
    return createHmac('sha256', key).update(`quickweds-pro-price-v1:${payload}`).digest('base64url');
}

export function createPriceQuote(currency: SupportedCurrencyCode, rate: number, fallback = false, now = Date.now(), offer?: ReturnType<typeof activeOffer> & { configVersion: number }): ProPriceQuote {
    const baseAmountMinor = offer?.amountMinor ?? Math.round(PRICING.PLANNER_PRO_PRICE * 100);
    const amountMinor = Math.round(baseAmountMinor / 100 * rate * currencyDivisor(currency));
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 99999999) throw new Error('Invalid converted price');
    const payload: QuotePayload = { currency, amountMinor, baseAmountMinor, expiresAt: now + quoteLifetime, ...(offer ? { campaignId: offer.campaignId, configVersion: offer.configVersion } : {}) };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return { ...payload, ...(offer ? { regularAmountMinor: Math.round(offer.regularAmountMinor / 100 * rate * currencyDivisor(currency)), campaignLabel: offer.campaignLabel, endsAt: offer.endsAt } : {}), fallback, token: `${encoded}.${sign(encoded)}` };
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
            || !Number.isSafeInteger(payload.baseAmountMinor) || payload.baseAmountMinor <= 0 || payload.baseAmountMinor > 99999999
            || !Number.isSafeInteger(payload.expiresAt) || payload.expiresAt <= now || payload.expiresAt > now + quoteLifetime) return null;
        return payload;
    } catch { return null; }
}

async function loadPhpExchangeRates(): Promise<CachedFxRates> {
    const now = Date.now();
    const redisHit = await redisJsonGet<CachedFxRates>(FX_CACHE_KEY);
    if (
        redisHit
        && typeof redisHit.updatedAt === 'number'
        && Number.isFinite(redisHit.updatedAt)
        && redisHit.updatedAt <= now + 300000
        && now - redisHit.updatedAt <= maxRateAge
        && redisHit.rates
    ) {
        return redisHit;
    }

    const response = await fetch('https://open.er-api.com/v6/latest/PHP', {
        next: { revalidate: 86400 }, signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error('Exchange rates unavailable');
    const data = await response.json();
    const updatedAt = Number(data.time_last_update_unix) * 1000;
    if (data.result !== 'success' || data.base_code !== 'PHP' || !Number.isFinite(updatedAt)
        || updatedAt > now + 300000 || now - updatedAt > maxRateAge || !data.rates) {
        throw new Error('Invalid exchange rates');
    }

    const payload: CachedFxRates = { updatedAt, rates: data.rates };
    void redisJsonSet(FX_CACHE_KEY, payload, FX_CACHE_TTL_SECONDS);
    return payload;
}

export async function getPriceQuote(currency: SupportedCurrencyCode): Promise<ProPriceQuote> {
    const settings = await getMonetization();
    const offer = { ...activeOffer(settings.config, Math.round(PRICING.PLANNER_PRO_PRICE * 100)), configVersion: settings.version };
    if (currency === 'PHP') return createPriceQuote('PHP', 1, false, Date.now(), offer);
    try {
        const fx = await loadPhpExchangeRates();
        const rate = fx.rates?.[currency];
        if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) throw new Error('Invalid exchange rates');
        return createPriceQuote(currency, rate, false, Date.now(), offer);
    } catch {
        console.warn('Local Pro pricing unavailable; showing PHP checkout price.');
        return createPriceQuote('PHP', 1, true, Date.now(), offer);
    }
}
