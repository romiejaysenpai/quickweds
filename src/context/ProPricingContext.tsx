'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getSupportedCurrencyCode, type SupportedCurrencyCode } from '@/lib/currency';
import { formatProPrice, type ProPriceQuote } from '@/lib/pro-pricing';

type PricingState = {
    quote: ProPriceQuote | null;
    loading: boolean;
    error: string;
    price: string;
    load: (currency?: SupportedCurrencyCode) => Promise<ProPriceQuote | null>;
    checkoutQuote: () => Promise<string>;
};
const PricingContext = createContext<PricingState | null>(null);
const storageKey = 'quickweds-pro-currency';

export function ProPricingProvider({ children }: { children: ReactNode }) {
    const [quote, setQuote] = useState<ProPriceQuote | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const current = useRef<ProPriceQuote | null>(null);
    const pending = useRef<Promise<ProPriceQuote | null> | null>(null);
    const sequence = useRef(0);

    const load = useCallback((currency?: SupportedCurrencyCode) => {
        if (!currency && current.current && current.current.expiresAt > Date.now() + 10000) return Promise.resolve(current.current);
        if (!currency && pending.current) return pending.current;
        const requestId = ++sequence.current;
        setLoading(true);
        setError('');
        let selected = currency;
        try { selected ||= getSupportedCurrencyCode(localStorage.getItem(storageKey)) || undefined; } catch { /* Storage may be disabled. */ }
        const request = (async () => {
            try {
                const response = await fetch(`/api/pricing${selected ? `?currency=${selected}` : ''}`, { cache: 'no-store' });
                const data = await response.json();
                if (!response.ok || !getSupportedCurrencyCode(data.currency) || typeof data.token !== 'string' || !Number.isSafeInteger(data.amountMinor)) throw new Error('Unable to load prices. Please try again.');
                if (requestId === sequence.current) {
                    current.current = data;
                    setQuote(data);
                    if (currency) try { localStorage.setItem(storageKey, currency); } catch { /* Optional preference only. */ }
                }
                return data as ProPriceQuote;
            } catch {
                if (requestId === sequence.current) setError('Unable to load prices. Please try again.');
                return null;
            } finally {
                if (requestId === sequence.current) { setLoading(false); pending.current = null; }
            }
        })();
        pending.current = request;
        return request;
    }, []);

    const checkoutQuote = useCallback(async () => {
        const existing = current.current;
        if (pending.current) throw new Error('Please wait for the selected price to finish loading.');
        if (!existing || existing.expiresAt <= Date.now() + 10000) {
            const refreshed = await load(existing?.currency);
            if (!refreshed) throw new Error('Unable to refresh the price. Please try again.');
            if (existing && refreshed.currency === existing.currency && refreshed.amountMinor === existing.amountMinor) {
                return refreshed.token;
            }
            throw new Error(`Your price has been refreshed to ${formatProPrice(refreshed.currency, refreshed.amountMinor)} ${refreshed.currency}. Review the amount and select upgrade again.`);
        }
        return existing.token;
    }, [load]);

    return <PricingContext.Provider value={{ quote, loading, error, load, checkoutQuote, price: quote ? formatProPrice(quote.currency, quote.amountMinor) : '…' }}>{children}</PricingContext.Provider>;
}

export function useProPricing() {
    const context = useContext(PricingContext);
    if (!context) throw new Error('Pro pricing requires ProPricingProvider');
    const { load } = context;
    useEffect(() => { void load(); }, [load]);
    return context;
}
