'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { XCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { sanitizeWeddingId } from '@/lib/rate-limiter';

function CancelContent() {
    const searchParams = useSearchParams();
    const rawWeddingId = searchParams?.get('wedding_id') || '';
    const weddingId = sanitizeWeddingId(rawWeddingId) || null;
    const scope = searchParams?.get('scope');
    const isAccountUpgrade = scope === 'account';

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
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-error-bg flex items-center justify-center mx-auto mb-6 sm:mb-8"
                >
                    <XCircle className="w-10 h-10 sm:w-12 sm:h-12 text-error-text" />
                </motion.div>

                <h1 className="text-2xl sm:text-4xl font-serif font-bold text-foreground mb-4">
                    Payment Cancelled
                </h1>

                <p className="text-base sm:text-lg text-text-secondary mb-8">
                    No charges were made. Your wedding site, templates, RSVP tools, and builder are still free to use.
                </p>

                <div className="bg-neutral rounded-2xl p-5 sm:p-6 mb-8 text-left">
                    <h3 className="text-sm uppercase tracking-widest font-bold text-text-secondary mb-3">
                        {isAccountUpgrade ? 'Account Pro unlocks' : 'Planner Pro unlocks'}
                    </h3>
                    <ul className="space-y-2 text-sm text-text-secondary">
                        {isAccountUpgrade ? <li>More than 3 wedding websites</li> : null}
                        {isAccountUpgrade ? <li>Planner access for all owned weddings</li> : null}
                        <li>Seating chart and guest placement</li>
                        <li>Budget, vendor, and checklist tools</li>
                        <li>Collaborator access</li>
                        <li>Photo sharing and thank-you tools</li>
                    </ul>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                    {weddingId ? (
                        <Link
                            href={`/dashboard/${encodeURIComponent(weddingId)}`}
                            className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-primary text-white font-bold shadow-lg shadow-primary/20 hover:bg-primary-hover transition-all"
                        >
                            <ArrowLeft className="w-5 h-5" />
                            Back to Wedding
                        </Link>
                    ) : null}
                    <Link
                        href="/dashboard"
                        className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-neutral text-foreground font-bold border border-border hover:bg-neutral-hover transition-all"
                    >
                        All Weddings
                    </Link>
                </div>
            </motion.div>
        </div>
    );
}

export default function PaymentCancelPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div></div>}>
            <CancelContent />
        </Suspense>
    );
}
