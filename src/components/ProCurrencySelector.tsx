'use client';

import { SUPPORTED_CURRENCIES, type SupportedCurrencyCode } from '@/lib/currency';
import { useProPricing } from '@/context/ProPricingContext';

export default function ProCurrencySelector() {
    const { quote, loading, error, load } = useProPricing();
    return <div className="mt-3 space-y-2 text-xs text-text-secondary">
        <label className="flex min-h-11 flex-col items-stretch justify-center gap-2 font-semibold sm:flex-row sm:items-center">
            <span className="shrink-0 whitespace-nowrap">Currency</span>
            <select aria-label="Pro pricing currency" disabled={loading} value={quote?.currency || 'PHP'} onChange={event => void load(event.target.value as SupportedCurrencyCode)} className="min-h-11 min-w-0 w-full rounded-lg sm:max-w-52 border border-border bg-white px-3 text-foreground">
                {SUPPORTED_CURRENCIES.map(currency => <option key={currency.code} value={currency.code}>{currency.code} · {currency.label}</option>)}
            </select>
        </label>
        {loading && <p role="status">Updating price…</p>}
        {error && <p role="alert">{error} <button type="button" onClick={() => void load(quote?.currency)} className="underline">Retry</button></p>}
        {quote?.fallback && <p role="status">Local conversion is unavailable. Checkout will charge PHP.</p>}
        {quote && quote.currency !== 'PHP' && <p>Converted from PHP. This amount is held for 15 minutes. <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="underline">Rates by ExchangeRate-API</a>.</p>}
    </div>;
}
