'use client';

import { useProPricing } from '@/context/ProPricingContext';
import ProCurrencySelector from '@/components/ProCurrencySelector';

import { trackUpgrade } from '@/lib/monetization-client';
import { formatProPrice } from '@/lib/pro-pricing';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { X, Sparkles, CheckCircle2, Crown } from 'lucide-react';
import UpgradeButton from '@/components/UpgradeButton';
import { isIosAppShell } from '@/lib/capacitor';

const subscribeNoop = () => () => {};

export interface UpgradeModalProps {
    isOpen: boolean;
    onClose: () => void;
    weddingId?: string;
    scope?: 'wedding' | 'account';
    title?: string;
    description?: string;
    featureHighlight?: string;
    feature?: string;
    features?: string[];
    secondaryAction?: {
        label: string;
        onClick: () => void;
    };
}

const DEFAULT_PLANNER_FEATURES = [
    'Unlimited guest emails & automated RSVP reminders',
    'Full seating chart, guest check-in & QR seat tickets',
    'Complete planner tools: budget, vendors, timeline & checklist',
    'Downloadable CSV guest list exports',
    'Google Calendar two-way synchronization',
    'Disposable camera guest photo portal & reveal dates',
];

const DEFAULT_ACCOUNT_FEATURES = [
    'Create more than 3 active wedding websites',
    'Full Planner Pro access across all owned weddings',
    'Guest emails, expanded seating capacity, and exports for every wedding',
];

export default function UpgradeModal({
    isOpen,
    onClose,
    weddingId,
    scope = 'wedding',
    title,
    description,
    featureHighlight,
    feature = 'pro',
    features,
    secondaryAction,
}: UpgradeModalProps) {
    const { price, quote } = useProPricing();
    const [preview, setPreview] = useState(false);
    const impressed = useRef(false);
    const dialog = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!isOpen) { impressed.current = false; return; }
        if (!impressed.current) { impressed.current = true; void trackUpgrade('upgrade_impression', { weddingId, feature, source: 'upgrade-modal', scope }); }
        const previous = document.activeElement as HTMLElement | null;
        dialog.current?.querySelector<HTMLButtonElement>('button')?.focus();
        return () => previous?.focus();
    }, [isOpen, weddingId, feature, scope]);
    const iosAppShell = useSyncExternalStore(subscribeNoop, isIosAppShell, () => false);

    useEffect(() => {
        if (!isOpen) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const isAccount = scope === 'account';
    const displayTitle = title || (isAccount ? 'Unlock QuickWeds Account Pro' : 'Unlock QuickWeds Planner Pro');
    const displayDescription = description || (
        isAccount
            ? 'Unlock unlimited wedding websites and complete planner access across your entire account.'
            : 'Upgrade to the complete planning workspace — unlimited guest emails, full seating chart, reminders, Google Calendar sync, and exports.'
    );
    const featureList = features || (isAccount ? DEFAULT_ACCOUNT_FEATURES : DEFAULT_PLANNER_FEATURES);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/60 backdrop-blur-sm animate-in fade-in duration-200"
            ref={dialog}
            onKeyDown={event => { if (event.key !== 'Tab') return; const items = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],select') || []); const first = items[0]; const last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); } }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="upgrade-modal-title"
        >
            {/* Backdrop click to close */}
            <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

            <div className="relative z-10 w-full max-w-lg rounded-3xl border border-primary/20 bg-white p-6 sm:p-8 shadow-2xl text-center max-h-[90vh] overflow-y-auto">
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-text-secondary hover:text-foreground hover:bg-neutral/80 transition-colors"
                    aria-label="Close modal"
                >
                    <X className="h-5 w-5" />
                </button>

                {/* Top Badge & Icon */}
                <div className="mx-auto mb-3 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-100 via-rose-50 to-primary/10 shadow-inner">
                    {isAccount ? (
                        <Crown className="h-7 w-7 sm:h-8 sm:w-8 text-amber-600 animate-pulse" />
                    ) : (
                        <Sparkles className="h-7 w-7 sm:h-8 sm:w-8 text-primary animate-pulse" />
                    )}
                </div>

                {!iosAppShell && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase tracking-[0.18em] mb-2">
                        <span>{isAccount ? 'Account Pro' : 'Planner Pro'}</span>
                        <span>•</span>
                        <span>{price} Pay Once</span>
                    </div>
                )}

                <h3 id="upgrade-modal-title" className="font-serif text-2xl sm:text-3xl font-bold text-foreground mb-2">
                    {iosAppShell ? (isAccount ? 'QuickWeds Account Pro' : 'QuickWeds Planner Pro') : displayTitle}
                </h3>

                <p className="text-xs sm:text-sm leading-relaxed text-text-secondary mb-5">
                    {iosAppShell
                        ? 'Plan upgrades are managed through your QuickWeds web account.'
                        : displayDescription}
                </p>

                {featureHighlight && (
                    <div className="mb-4 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/10 to-amber-500/10 p-3.5 text-left text-xs font-bold text-foreground flex items-start gap-2.5">
                        <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-primary block">Pro feature</span>
                            <span>{featureHighlight}</span>
                        </div>
                    </div>
                )}

                <div className="space-y-2.5 mb-6 text-left text-xs sm:text-sm text-foreground/85 font-medium bg-neutral/40 p-4 rounded-2xl border border-border">
                    {featureList.map((feature) => (
                        <div key={feature} className="flex items-start gap-2.5">
                            <span className="mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded-full bg-primary text-white">
                                <CheckCircle2 className="h-3 w-3" />
                            </span>
                            <span className="leading-tight">{feature}</span>
                        </div>
                    ))}
                </div>

                {!iosAppShell && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-[11px] font-bold text-amber-800 mb-5 text-center">
                        ✨ One-time purchase of {price}. No recurring subscriptions.
                        <ProCurrencySelector />
                    </div>
                )}

                {quote?.campaignId && <p className="mb-4 text-sm text-primary"><span className="mr-2 text-text-secondary line-through">{formatProPrice(quote.currency, quote.regularAmountMinor || quote.amountMinor)}</span>{quote.campaignLabel}: {price}. {quote.endsAt ? `Ends ${new Date(quote.endsAt).toLocaleDateString()}.` : ''}</p>}
                {preview && <div className="mb-4 rounded-2xl border border-primary/20 bg-neutral/40 p-4 text-left" aria-label="Pro feature sample">
                    <p className="text-xs font-bold uppercase tracking-widest text-primary">Sample preview · no live changes</p>
                    {feature === 'branding' ? <div className="mt-3 grid grid-cols-2 gap-3 text-center text-xs"><div className="rounded-xl bg-white p-4"><p className="font-serif text-lg">Alex & Sam</p><p className="mt-4 text-text-secondary">Made with QuickWeds</p><p className="mt-2 font-bold">Free footer</p></div><div className="rounded-xl bg-white p-4"><p className="font-serif text-lg">Alex & Sam</p><p className="mt-4">With all our love</p><p className="mt-2 font-bold">Pro · your wedding signature</p></div></div> : feature === 'photos' ? <div className="mt-3 rounded-xl bg-white p-4"><p className="font-serif text-lg">Our wedding memories</p><div className="my-3 grid grid-cols-3 gap-2">{['The first dance','A table of friends','One more happy moment'].map(label => <div key={label} className="flex aspect-square items-center justify-center rounded-lg bg-primary/10 p-2 text-center text-xs">{label}</div>)}</div><p className="text-xs">Sample photo roll · expanded capacity, reveal dates and approval tools.</p></div> : <><p className="mt-2 text-sm font-semibold">A calmer wedding day, all in one place</p><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded-xl bg-white p-3">Garden Table<br /><strong>8 guests seated</strong></div><div className="rounded-xl bg-white p-3">Guest pass<br /><strong>Ready for check-in</strong></div><div className="rounded-xl bg-white p-3">RSVP follow-up<br /><strong>Review before sending</strong></div><div className="rounded-xl bg-white p-3">Photo collection<br /><strong>More shared memories</strong></div></div></> }
                </div>}
                <div className="space-y-2">
                    {!iosAppShell && (
                        <UpgradeButton
                            weddingId={weddingId}
                            feature={feature}
                            source="upgrade-modal"
                            scope={scope}
                            plan={isAccount ? 'account_pro' : 'planner_pro'}
                            className="w-full justify-center py-3.5 text-sm sm:text-base shadow-xl"
                            label={isAccount ? `Unlock Account Pro for ${price}` : `Unlock Planner Pro for ${price}`}
                            showPricingError={false}
                        />
                    )}
                    <button type="button" onClick={() => { setPreview(value => !value); void trackUpgrade('premium_preview', { weddingId, feature, scope, source: 'upgrade-modal' }); }} className="min-h-11 w-full rounded-xl border border-primary/20 py-3 text-sm font-bold text-primary">{preview ? 'Close sample preview' : 'Preview Pro before upgrading'}</button>
                    {secondaryAction && (
                        <button
                            type="button"
                            onClick={secondaryAction.onClick}
                            className="w-full rounded-xl border border-border bg-neutral/60 px-4 py-3 text-xs sm:text-sm font-bold text-foreground hover:bg-neutral transition-colors"
                        >
                            {secondaryAction.label}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-full py-2.5 text-xs font-bold text-text-secondary hover:text-foreground transition-colors"
                    >
                        {iosAppShell ? 'Close' : 'Maybe later'}
                    </button>
                </div>
            </div>
        </div>
    );
}
