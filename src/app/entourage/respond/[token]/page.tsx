'use client';

import { Suspense, useEffect, useMemo, useState, use } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Heart, Loader2, XCircle, Shirt, UtensilsCrossed, Phone, MessageSquare } from 'lucide-react';
import { getEntourageCardTheme, getEntourageProposalTemplate } from '@/lib/entourage-proposal-templates';

type ProposalResponse = 'accepted' | 'declined';

type Invitation = {
    name: string;
    role?: string | null;
    message?: string | null;
    card_theme?: string | null;
    proposal_title?: string | null;
    template_key?: string | null;
    proposalHeroImage?: string | null;
    requestAttireSize?: boolean;
    requestDietaryNotes?: boolean;
    requestPhoneNumber?: boolean;
    status: 'draft' | 'sent' | 'accepted' | 'declined';
    response_details?: {
        attireSize?: string;
        dietaryNotes?: string;
        phoneNumber?: string;
        personalNote?: string;
        respondedAt?: string;
    } | null;
    weddings?: {
        bride_name?: string | null;
        groom_name?: string | null;
        wedding_date?: string | null;
        venue_name?: string | null;
    } | null;
};

function EntourageProposalResponseContent({ token }: { token: string }) {
    const searchParams = useSearchParams();
    const initialIntent = searchParams?.get('response');
    const [invitation, setInvitation] = useState<Invitation | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState<ProposalResponse | null>(null);
    const [error, setError] = useState('');
    const [showAcceptForm, setShowAcceptForm] = useState(false);
    const [showDeclineConfirm, setShowDeclineConfirm] = useState(false);

    // Response details form state
    const [attireSize, setAttireSize] = useState('');
    const [dietaryNotes, setDietaryNotes] = useState('');
    const [phoneNumber, setPhoneNumber] = useState('');
    const [personalNote, setPersonalNote] = useState('');

    const coupleName = useMemo(() => {
        const wedding = invitation?.weddings;
        return [wedding?.bride_name || 'Bride', wedding?.groom_name || 'Groom'].join(' & ');
    }, [invitation]);

    const activeTheme = useMemo(() => {
        return getEntourageCardTheme(invitation?.card_theme);
    }, [invitation]);

    const proposalTitle = useMemo(() => {
        if (invitation?.proposal_title) return invitation.proposal_title;
        return getEntourageProposalTemplate(invitation?.template_key).defaultTitle;
    }, [invitation]);

    useEffect(() => {
        let cancelled = false;
        async function loadProposal() {
            setLoading(true);
            setError('');
            try {
                const response = await fetch(`/api/entourage/invitations/respond?token=${encodeURIComponent(token)}`, { cache: 'no-store' });
                const data = await response.json().catch(() => ({}));
                if (!response.ok) throw new Error(data.error || 'Unable to load this proposal.');
                if (!cancelled) {
                    const loaded = data.invitation || null;
                    setInvitation(loaded);
                    if (loaded?.status === 'sent') {
                        if (initialIntent === 'accept') {
                            setShowAcceptForm(true);
                        } else if (initialIntent === 'decline') {
                            setShowDeclineConfirm(true);
                        }
                    }
                }
            } catch (err) {
                if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load this proposal.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        void loadProposal();
        return () => {
            cancelled = true;
        };
    }, [token, initialIntent]);

    async function respond(responseValue: ProposalResponse) {
        setSaving(responseValue);
        setError('');
        try {
            const detailsPayload = responseValue === 'accepted' ? {
                attireSize: invitation?.requestAttireSize !== false ? (attireSize.trim() || undefined) : undefined,
                dietaryNotes: invitation?.requestDietaryNotes !== false ? (dietaryNotes.trim() || undefined) : undefined,
                phoneNumber: invitation?.requestPhoneNumber !== false ? (phoneNumber.trim() || undefined) : undefined,
                personalNote: personalNote.trim() || undefined,
            } : undefined;

            const response = await fetch('/api/entourage/invitations/respond', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, response: responseValue, details: detailsPayload }),
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok) throw new Error(data.error || 'Unable to save your response.');
            setInvitation(data.invitation || null);
            setShowAcceptForm(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to save your response.');
        } finally {
            setSaving(null);
        }
    }

    const isMidnightTheme = invitation?.card_theme === 'midnight';
    const subtleTextClass = isMidnightTheme ? 'text-slate-300' : 'text-text-secondary';
    const strongTextClass = isMidnightTheme ? 'text-slate-100' : 'text-foreground';
    const surfaceBoxClass = isMidnightTheme ? 'border-slate-700 bg-slate-900/70' : 'border-border bg-neutral/60';
    const inputClass = isMidnightTheme
        ? 'mt-1 w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 outline-none focus:border-amber-400'
        : 'mt-1 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary';

    return (
        <main className={`min-h-screen ${activeTheme.bgClass} px-4 py-10 ${strongTextClass} sm:px-6 transition-colors duration-300`}>
            <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-2xl items-center justify-center">
                <section className={`w-full rounded-[2rem] border ${activeTheme.borderClass} ${activeTheme.cardBg} p-6 text-center shadow-2xl transition-all sm:p-10`}>
                    {loading ? (
                        <div className="flex flex-col items-center gap-4 py-12">
                            <Loader2 className="h-10 w-10 animate-spin text-primary" />
                            <p className={`text-sm font-bold ${subtleTextClass}`}>Opening proposal...</p>
                        </div>
                    ) : error ? (
                        <div className="space-y-5 py-8">
                            <XCircle className="mx-auto h-12 w-12 text-red-500" />
                            <h1 className={`font-serif text-3xl font-bold ${strongTextClass}`}>We could not open this proposal.</h1>
                            <p className={`text-sm leading-7 ${subtleTextClass}`}>{error}</p>
                            <Link href="/" className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white">
                                Go to QuickWeds
                            </Link>
                        </div>
                    ) : invitation ? (
                        <div className="space-y-7">
                            {invitation.proposalHeroImage && (
                                <div className="overflow-hidden rounded-2xl border border-border/60 shadow-md">
                                    <img
                                        src={invitation.proposalHeroImage}
                                        alt={`${coupleName} proposal`}
                                        className="h-48 w-full object-cover sm:h-64"
                                    />
                                </div>
                            )}
                            <div>
                                <Heart className="mx-auto h-12 w-12 text-primary animate-pulse" />
                                <p className={`mt-4 text-[10px] font-black uppercase tracking-[0.24em] ${isMidnightTheme ? 'text-amber-300' : 'text-primary'}`}>
                                    Wedding Entourage Proposal
                                </p>
                                <h1 className={`mt-3 font-serif text-3xl font-bold sm:text-4xl ${activeTheme.textPrimary}`}>
                                    {coupleName}
                                </h1>
                                <p className={`mt-2 text-sm leading-7 ${subtleTextClass}`}>
                                    {invitation.name}, you have been invited as <span className={`font-bold ${strongTextClass}`}>{invitation.role || 'part of the wedding entourage'}</span>.
                                </p>
                            </div>

                            {/* Headline Title */}
                            <div className={`rounded-2xl border ${activeTheme.borderClass} ${activeTheme.bgClass} p-6`}>
                                <h2 className={`font-serif text-xl font-bold sm:text-2xl ${activeTheme.textPrimary}`}>
                                    &ldquo;{proposalTitle}&rdquo;
                                </h2>
                                {invitation.message && (
                                    <blockquote className={`mt-3 font-serif text-base leading-8 ${activeTheme.textSecondary}`}>
                                        {invitation.message}
                                    </blockquote>
                                )}
                            </div>

                            <div className={`rounded-2xl border p-4 text-sm leading-7 ${surfaceBoxClass} ${subtleTextClass}`}>
                                📅 {[invitation.weddings?.wedding_date, invitation.weddings?.venue_name].filter(Boolean).join(' - ') || 'Wedding details will be shared by the couple.'}
                            </div>

                            {invitation.status === 'accepted' || invitation.status === 'declined' ? (
                                <div className={`rounded-2xl border p-6 space-y-3 ${surfaceBoxClass}`}>
                                    <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
                                    <p className={`text-base font-bold ${strongTextClass}`}>
                                        Your response has been saved as <span className={invitation.status === 'accepted' ? 'text-emerald-500 font-bold uppercase' : 'text-red-400 font-bold uppercase'}>{invitation.status}</span>.
                                    </p>

                                    {invitation.response_details && (
                                        <div className={`mt-4 text-left space-y-2 rounded-xl border p-4 text-xs ${isMidnightTheme ? 'border-slate-700 bg-slate-800/80 text-slate-200' : 'border-border bg-white text-text-secondary'}`}>
                                            <p className={`font-bold uppercase tracking-wider text-[10px] ${subtleTextClass}`}>Your Response Details:</p>
                                            {invitation.response_details.attireSize && (
                                                <p>👔 <strong>Attire Size:</strong> {invitation.response_details.attireSize}</p>
                                            )}
                                            {invitation.response_details.dietaryNotes && (
                                                <p>🥗 <strong>Dietary Notes:</strong> {invitation.response_details.dietaryNotes}</p>
                                            )}
                                            {invitation.response_details.phoneNumber && (
                                                <p>📱 <strong>Contact Phone:</strong> {invitation.response_details.phoneNumber}</p>
                                            )}
                                            {invitation.response_details.personalNote && (
                                                <p>💬 <strong>Note to Couple:</strong> {invitation.response_details.personalNote}</p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            ) : showAcceptForm ? (
                                <div className={`space-y-4 rounded-2xl border p-6 text-left animate-in fade-in duration-200 ${surfaceBoxClass}`}>
                                    <h3 className={`font-serif text-lg font-bold ${strongTextClass}`}>Accept Proposal &amp; Details</h3>
                                    <p className={`text-xs ${subtleTextClass}`}>Provide details to help the couple prepare attire and arrangements:</p>
                                    
                                    <div className="space-y-3">
                                        {invitation.requestAttireSize !== false && (
                                            <div>
                                                <label className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${subtleTextClass}`}>
                                                    <Shirt className="h-3.5 w-3.5 text-primary" /> Attire / Suit / Dress Size
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Medium, US 8, or Custom"
                                                    value={attireSize}
                                                    onChange={(e) => setAttireSize(e.target.value)}
                                                    className={inputClass}
                                                />
                                            </div>
                                        )}

                                        {invitation.requestDietaryNotes !== false && (
                                            <div>
                                                <label className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${subtleTextClass}`}>
                                                    <UtensilsCrossed className="h-3.5 w-3.5 text-primary" /> Dietary Restrictions &amp; Allergies
                                                </label>
                                                <input
                                                    type="text"
                                                    placeholder="e.g. Vegetarian, Peanut allergy, None"
                                                    value={dietaryNotes}
                                                    onChange={(e) => setDietaryNotes(e.target.value)}
                                                    className={inputClass}
                                                />
                                            </div>
                                        )}

                                        {invitation.requestPhoneNumber !== false && (
                                            <div>
                                                <label className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${subtleTextClass}`}>
                                                    <Phone className="h-3.5 w-3.5 text-primary" /> Phone / WhatsApp Number
                                                </label>
                                                <input
                                                    type="tel"
                                                    placeholder="e.g. +1 555-0199"
                                                    value={phoneNumber}
                                                    onChange={(e) => setPhoneNumber(e.target.value)}
                                                    className={inputClass}
                                                />
                                            </div>
                                        )}

                                        <div>
                                            <label className={`text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 ${subtleTextClass}`}>
                                                <MessageSquare className="h-3.5 w-3.5 text-primary" /> Note to Couple (Optional)
                                            </label>
                                            <textarea
                                                rows={2}
                                                placeholder="Write a quick note or message back..."
                                                value={personalNote}
                                                onChange={(e) => setPersonalNote(e.target.value)}
                                                className={`${inputClass} resize-none`}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setShowAcceptForm(false)}
                                            className={`rounded-xl border px-4 py-2.5 text-xs font-bold ${isMidnightTheme ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700' : 'border-border bg-white text-text-secondary hover:bg-neutral'}`}
                                        >
                                            Back
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(saving)}
                                            onClick={() => void respond('accepted')}
                                            className={`flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl ${activeTheme.accentClass} px-5 py-2.5 text-sm font-bold shadow-md disabled:opacity-50`}
                                        >
                                            {saving === 'accepted' ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                                            Confirm Acceptance
                                        </button>
                                    </div>
                                </div>
                            ) : showDeclineConfirm ? (
                                <div className={`space-y-4 rounded-2xl border p-6 text-center animate-in fade-in duration-200 ${surfaceBoxClass}`}>
                                    <h3 className={`font-serif text-lg font-bold ${strongTextClass}`}>Confirm Decline</h3>
                                    <p className={`text-xs leading-6 ${subtleTextClass}`}>
                                        Would you like to let {coupleName} know you won&apos;t be able to join the entourage?
                                    </p>
                                    <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
                                        <button
                                            type="button"
                                            onClick={() => setShowDeclineConfirm(false)}
                                            className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-5 py-2.5 text-sm font-bold ${isMidnightTheme ? 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700' : 'border-border bg-white text-text-secondary hover:bg-neutral'}`}
                                        >
                                            Go Back
                                        </button>
                                        <button
                                            type="button"
                                            disabled={Boolean(saving)}
                                            onClick={() => void respond('declined')}
                                            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-50"
                                        >
                                            {saving === 'declined' ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                                            Confirm Decline
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <button
                                        type="button"
                                        disabled={Boolean(saving)}
                                        onClick={() => setShowAcceptForm(true)}
                                        className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl ${activeTheme.accentClass} px-5 py-3 text-sm font-bold shadow-md disabled:opacity-50`}
                                    >
                                        <CheckCircle2 className="h-4 w-4" />
                                        Accept Proposal
                                    </button>
                                    <button
                                        type="button"
                                        disabled={Boolean(saving)}
                                        onClick={() => setShowDeclineConfirm(true)}
                                        className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-bold disabled:opacity-50 transition-colors ${isMidnightTheme ? 'border-slate-600 bg-slate-900 text-slate-200 hover:border-red-400 hover:text-red-300' : 'border-border bg-white text-text-secondary hover:border-red-300 hover:text-red-600'}`}
                                    >
                                        {saving === 'declined' ? <Loader2 className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />}
                                        Decline
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : null}
                </section>
            </div>
        </main>
    );
}

export default function EntourageProposalResponsePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = use(params);
    return (
        <Suspense
            fallback={
                <main className="min-h-screen bg-amber-50/60 px-4 py-10 text-foreground sm:px-6">
                    <div className="mx-auto flex min-h-[calc(100vh-5rem)] max-w-2xl items-center justify-center">
                        <Loader2 className="h-10 w-10 animate-spin text-primary" />
                    </div>
                </main>
            }
        >
            <EntourageProposalResponseContent token={token} />
        </Suspense>
    );
}
