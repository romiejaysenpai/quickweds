import { getCurrencyMeta, getSupportedCurrencyCode, type SupportedCurrencyCode } from '@/lib/currency';

export type ProPriceQuote = {
    currency: SupportedCurrencyCode;
    amountMinor: number;
    baseAmountMinor: number;
    expiresAt: number;
    token: string;
    fallback: boolean;
    campaignId?: string | null;
    configVersion?: number;
    regularAmountMinor?: number;
    campaignLabel?: string | null;
    endsAt?: string | null;
};

export function currencyDivisor(currency: string) { return currency.toUpperCase() === 'JPY' ? 1 : 100; }

export function formatProPrice(currency: SupportedCurrencyCode, amountMinor: number) {
    const meta = getCurrencyMeta(currency);
    return new Intl.NumberFormat(meta.locale, {
        style: 'currency', currency, minimumFractionDigits: 0,
        maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(amountMinor / currencyDivisor(currency));
}

const countryCurrencies: Record<string, SupportedCurrencyCode> = {
    PH: 'PHP', JP: 'JPY', US: 'USD', CA: 'CAD', AU: 'AUD', NZ: 'NZD', GB: 'GBP', SG: 'SGD', IN: 'INR',
    AT: 'EUR', BE: 'EUR', CY: 'EUR', DE: 'EUR', EE: 'EUR', ES: 'EUR', FI: 'EUR', FR: 'EUR', GR: 'EUR',
    HR: 'EUR', IE: 'EUR', IT: 'EUR', LT: 'EUR', LU: 'EUR', LV: 'EUR', MT: 'EUR', NL: 'EUR', PT: 'EUR', SI: 'EUR', SK: 'EUR',
};

export function getVisitorCurrency(country: string | null, override?: string | null): SupportedCurrencyCode {
    return getSupportedCurrencyCode(override) || countryCurrencies[String(country || '').toUpperCase()] || 'PHP';
}
