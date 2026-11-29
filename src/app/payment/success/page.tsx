'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Clock, Sparkles, ArrowRight, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { supabase } from '@/lib/supabase';
import { sanitizeWeddingId } from '@/lib/rate-limiter';

function SuccessContent() {
    const searchParams = useSearchParams();
    const rawWeddingId = searchParams?.get('wedding_id') || '';
    const weddingId = sanitizeWeddingId(rawWeddingId) || null;
    const scope = searchParams?.get('scope');
    const [verified, setVerified] = useState(false);
    const [checking, setChecking] = useState(true);
    const [pollAttempt, setPollAttempt] = useState(0);

    useEffect(() => {
        let active = true;
        let interval: ReturnType<typeof setInterval> | null = null;
        let timeout: ReturnType<typeof setTimeout> | null = null;

        const stopPolling = () => {
            if (interval) {
                clearInterval(interval);
                interval = null;
            }
            if (timeout) {
                clearTimeout(timeout);
                timeout = null;
            }
        };

        const verifyPayment = async () => {
            try {
                if (scope === 'account') {
                    const { data: userData } = await supabase.auth.getUser();
                    if (!active) return;
                    const userId = userData.user?.id;
                    if (!userId) {
                        setChecking(false);
                        stopPolling();
                        return;
                    }

                    const { data, error } = await supabase
                        .from('user_app_profiles')
                        .select('is_pro, payment_status')
                        .eq('user_id', userId)
                        .maybeSingle();
                    if (!active || error) return;

                    if (data?.is_pro || data?.payment_status === 'paid') {
                        setVerified(true);
                        setChecking(false);
                        stopPolling();
                    }
                    return;
                }

                if (!weddingId) {
                    if (active) setChecking(false);
                    stopPolling();
                    return;
                }

                const { data, error } = await supabase
                    .from('weddings')
                    .select('is_premium, payment_status')
                    .eq('id', weddingId)
                    .maybeSingle();
                if (!active || error) return;

                if (data?.is_premium || data?.payment_status === 'paid') {
                    setVerified(true);
                    setChecking(false);
                    stopPolling();
                }
            } catch (error) {
                console.error('Error verifying payment status:', error);
            }
        };

        void verifyPayment();
        interval = setInterval(() => {
            void verifyPayment();
        }, 2000);
        timeout = setTimeout(() => {
            stopPolling();
            if (active) setChecking(false);
        }, 18000);

        return () => {
            active = false;
            stopPolling();
        };
    }, [weddingId, scope, pollAttempt]);

    const planLabel = scope === 'account' ? 'Account Pro' : 'Planner Pro';

    return (
        <div className="min-h-screen mobile-safe-screen mobile-safe-bottom bg-neutral flex items-center justify-center px-4 py-8 sm:px-6">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-2xl w-full bg-white rounded-3xl sm:rounded-[3rem] p-6 sm:p-12 text-center shadow-2xl border border-border"
            >
                <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.2, type: 'spring' }}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-success-bg flex items-center justify-center mx-auto mb-6 sm:mb-8"
                >
                    {verified ? (
                        <CheckCircle2 className="w-10 h-10 sm:w-12 sm:h-12 text-accent" />
                    ) : (
                        <Clock className="w-10 h-10 sm:w-12 sm:h-12 text-primary" />
                    )}
                </motion.div>

                <h1 className="text-2xl sm:text-4xl font-serif font-bold text-foreground mb-4">
                    {checking
                        ? `Confirming ${planLabel}...`
                        : verified
                            ? `${planLabel} Unlocked!`
                            : `Still Confirming ${planLabel}`}
                </h1>

                <p className="text-base sm:text-lg text-text-secondary mb-8">
                    {checking
                        ? `We're verifying your Stripe payment and activating ${planLabel}...`
                        : verified
                            ? (scope === 'account'
                                ? 'Your account can now create more wedding websites and open planners for owned weddings.'
                                : 'Your complete planning workspace is ready.')
                            : `We haven't received final confirmation from Stripe yet. If you completed checkout, wait a moment and check again or contact support.`}
                </p>

                {!checking && !verified && (
                    <div className="mb-6">
                        <button
                            type="button"
                            onClick={() => {
                                setChecking(true);
                                setPollAttempt((n) => n + 1);
                            }}
                            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-primary/30 bg-primary/5 text-primary font-bold text-sm hover:bg-primary/10 transition-colors"
                        >
                            <RefreshCw className="w-4 h-4" />
                            Check Status Again
                        </button>
                    </div>
                )}

                <div className="bg-neutral rounded-2xl p-5 sm:p-6 mb-8 text-left">
                    <h3 className="text-sm uppercase tracking-widest font-bold text-text-secondary mb-4">
                        {planLabel} includes
                    </h3>
                    <ul className="space-y-3 text-foreground">
                        {[
                            ...(scope === 'account' ? ['More than 3 wedding websites', 'Planner access for owned weddings'] : ['Seating chart and guest placement tools']),
                            'Budget, vendor, and checklist management',
                            'Collaborator access for your partner or planner',
                            'Photo sharing and thank-you tools',
                        ].map((item) => (
                            <li key={item} className="flex items-start gap-3">
                                <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    {weddingId ? (
                        <Link
                            href={`/dashboard/${encodeURIComponent(weddingId)}/planner`}
                            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-primary text-white font-bold shadow-lg shadow-primary/20 hover:bg-primary-hover transition-all"
                        >
                            Open Planner <ArrowRight className="w-5 h-5" />
                        </Link>
                    ) : null}
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-neutral text-foreground font-bold border border-border hover:bg-neutral-hover transition-all"
                    >
                        Go to Dashboard
                    </Link>
                </div>
            </motion.div>
        </div>
    );
}

export default function PaymentSuccessPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>}>
            <SuccessContent />
        </Suspense>
    );
}
