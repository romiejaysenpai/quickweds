'use client';

import { useState, useEffect } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { getCachedSession } from '@/lib/session-cache';
import { useProPricing } from '@/context/ProPricingContext';
import { trackUpgrade } from '@/lib/monetization-client';
import { isIosAppShell } from '@/lib/capacitor';

interface UpgradeButtonProps {
    weddingId?: string;
    plan?: 'account_pro' | 'planner_pro' | 'premium' | 'elite';
    scope?: 'account' | 'wedding';
    variant?: 'primary' | 'outlined';
    className?: string;
    label?: string;
    showPricingError?: boolean;
    feature?: string;
    source?: string;
}

export default function UpgradeButton({ weddingId: propWeddingId, plan = 'planner_pro', scope = 'wedding', variant = 'primary', className = '', label, showPricingError = true, feature = 'pro', source = 'upgrade-button' }: UpgradeButtonProps) {
    const pricing = useProPricing();
    const { user, isAdmin } = useAuth();
    const [loading, setLoading] = useState(false);
    const [checkoutError, setCheckoutError] = useState<string | null>(null);
    const [hideForIosApp, setHideForIosApp] = useState(false);
    const [weddingId, setWeddingId] = useState<string | null>(propWeddingId || null);
    const [fetchingWedding, setFetchingWedding] = useState(scope === 'wedding' && !propWeddingId && Boolean(user));

    useEffect(() => {
        setHideForIosApp(isIosAppShell());
    }, []);

    useEffect(() => {
        if (scope === 'account') {
            setWeddingId(null);
            setFetchingWedding(false);
            return;
        }

        if (propWeddingId) {
            setWeddingId(propWeddingId);
            return;
        }

        if (!user) {
            setWeddingId(null);
            setFetchingWedding(false);
            return;
        }

        let cancelled = false;
        const fetchFirstWedding = async () => {
            setFetchingWedding(true);
            try {
                const { data, error } = await supabase
                    .from('weddings')
                    .select('id')
                    .eq('user_id', user.id)
                    .is('deleted_at', null)
                    .order('created_at', { ascending: true })
                    .limit(1);

                if (cancelled) return;
                if (!error && data && data.length > 0) {
                    setWeddingId(data[0].id);
                } else {
                    setWeddingId(null);
                }
            } catch {
                if (!cancelled) setWeddingId(null);
            } finally {
                if (!cancelled) setFetchingWedding(false);
            }
        };

        void fetchFirstWedding();
        return () => {
            cancelled = true;
        };
    }, [user, propWeddingId, scope]);

    if (isAdmin || hideForIosApp) return null;

    const handleUpgrade = async () => {
        if ((scope === 'wedding' && !weddingId) || loading) return;

        void trackUpgrade('upgrade_cta_clicked', { weddingId: weddingId || undefined, feature, source, scope });
        setCheckoutError(null);
        setLoading(true);
        try {
            const { data: sessionData } = await getCachedSession();
            if (!sessionData.session?.access_token) {
                const next = typeof window !== 'undefined'
                    ? encodeURIComponent(window.location.pathname + window.location.search)
                    : '';
                window.location.href = next ? `/login?next=${next}` : '/login';
                return;
            }
            const priceQuote = await pricing.checkoutQuote();
            const params = new URLSearchParams(window.location.search);
            const checkoutSource = params.get('utm_source') === 'nurture' ? `nurture:${params.get('stage') || 'planning'}` : source;
            const response = await fetch('/api/stripe/checkout', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(isIosAppShell() ? { 'X-QuickWeds-Client': 'ios-capacitor' } : {}),
                    Authorization: `Bearer ${sessionData.session.access_token}`,
                },
                body: JSON.stringify({ weddingId: scope === 'wedding' ? weddingId : undefined, plan, scope, priceQuote, feature, source: checkoutSource }),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok || !data.url) {
                throw new Error(data.error || 'Unable to start checkout.');
            }

            setCheckoutError(null);
            window.location.href = data.url;
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unable to start checkout.';
            setCheckoutError(message);
            setLoading(false);
        }
    };

    const baseStyles = variant === 'primary'
        ? 'bg-gradient-to-r from-primary to-primary-hover text-white shadow-xl shadow-primary/30 hover:shadow-2xl hover:shadow-primary/40'
        : 'bg-neutral text-primary border-2 border-primary/30 hover:border-primary/60 hover:bg-primary/5';

    if (fetchingWedding) {
        return (
            <button type="button" disabled className={`px-6 py-3 rounded-xl font-bold transition-all flex items-center gap-2 opacity-50 cursor-not-allowed ${baseStyles} ${className}`}>
                <Loader2 className="w-5 h-5 animate-spin" />
                Loading...
            </button>
        );
    }

    if (scope === 'wedding' && !weddingId) {
        return (
            <Link
                href="/builder"
                className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all ${baseStyles} ${className}`}
            >
                    <Sparkles className="w-5 h-5" />
                    {label || 'Create Wedding to Upgrade'}
            </Link>
        );
    }

    return (
        <span className="flex min-w-0 flex-col gap-2">
        <button
            type="button"
            onClick={handleUpgrade}
            disabled={loading || pricing.loading || !pricing.quote || Boolean(pricing.error)}
            className={`px-6 py-3 rounded-xl font-bold transition-all flex items-center gap-2 ${baseStyles} ${className} ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
            {loading ? (
                <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                </>
            ) : (
                <>
                    <Sparkles className="w-5 h-5" />
                    {label || (scope === 'account' ? 'Unlock Account Pro' : 'Unlock Planner Pro')}
            </>
        )}
        </button>
        {checkoutError && <span role="alert" className="text-xs leading-5 text-red-700">{checkoutError}</span>}
        {showPricingError && pricing.error && <span role="alert" className="text-xs leading-5 text-red-700">
            {pricing.error}{' '}
            <button type="button" className="min-h-11 underline" disabled={pricing.loading} onClick={() => void pricing.load(pricing.quote?.currency)}>Retry price</button>
        </span>}
        </span>
    );
}
