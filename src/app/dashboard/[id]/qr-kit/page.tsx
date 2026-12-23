'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Loader2, Printer, QrCode, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getCachedSession } from '@/lib/session-cache';
import { getWeddingPublicUrl } from '@/lib/wedding-slugs';
import { normalizeExternalWebsiteUrl } from '@/lib/url-safety';
import { getWeddingGuestUrl } from '@/lib/guest-links';
import { screenPath } from '@/lib/reception-screen';
import QrCodeActions from '@/components/dashboard/QrCodeActions';

type QrType = {
    id: string;
    label: string;
    description: string;
    path: string;
    protected?: boolean;
};

type WeddingSummary = {
    planner_only?: boolean;
    rsvp_page_enabled?: boolean;
    external_website_url?: string | null;
    id?: string | null;
    public_slug?: string | null;
    custom_domain?: string | null;
    public_seat_finder_token?: string | null;
    seat_finder_enabled?: boolean | null;
    photo_upload_enabled?: boolean | null;
    wallUploadCode?: string | null;
};

const QR_TYPES: QrType[] = [
    { id: 'website', label: 'Wedding Website', description: 'Main guest website.', path: '' },
    { id: 'rsvp', label: 'RSVP', description: 'Jump guests to RSVP.', path: '#rsvp' },
    { id: 'checkin', label: 'Staff Check-In', description: 'Protected coordinator check-in.', path: '', protected: true },
    { id: 'seat_finder', label: 'Seat Finder', description: 'Guest table lookup.', path: '/seat-finder' },
    { id: 'photo_upload', label: 'Photo Upload', description: 'Guest photo portal.', path: '/photos' },
    { id: 'timeline', label: 'Timeline', description: 'Wedding program section.', path: '#timeline' },
    { id: 'thank_you', label: 'Thank You', description: 'Post-wedding note section.', path: '#memories' },
];

async function getToken() {
    const { data } = await getCachedSession();
    return data.session?.access_token || '';
}

export default function QrKitPage() {
    const params = useParams<{ id: string }>();
    const router = useRouter();
    const searchParams = useSearchParams();
    const { user, loading: authLoading } = useAuth();
    const weddingId = params?.id || '';
    const [wedding, setWedding] = useState<WeddingSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState('');
    const [qrStatus, setQrStatus] = useState('');
    const request = useRef<AbortController | null>(null);
    const openedFrom = searchParams?.get('from');
    const backHref = openedFrom === 'planner'
        ? `/dashboard/${weddingId}/planner`
        : openedFrom === 'dashboard'
            ? `/dashboard/${weddingId}`
            : `/dashboard/${weddingId}/wedding-day`;
    const backLabel = openedFrom === 'planner'
        ? 'Wedding Planner'
        : openedFrom === 'dashboard'
            ? 'Dashboard'
            : 'Wedding Day';

    const loadWedding = useCallback(async (showSpinner = true) => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        if (showSpinner) {
            setLoading(true);
        } else {
            setRefreshing(true);
        }
        setError('');
        try {
            const token = await getToken();
            if (controller.signal.aborted) return;
            if (!token) {
                setWedding(null);
                return router.push('/login');
            }
            const response = await fetch(`/api/wedding-day/settings?weddingId=${encodeURIComponent(weddingId)}&summaryOnly=1`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
                signal: controller.signal,
            });
            const data = await response.json().catch(() => ({}));
            if (controller.signal.aborted) return;
            if (!response.ok) throw new Error(data.error || 'Unable to load wedding.');
            setWedding(data.wedding || null);
        } catch (err) {
            if (controller.signal.aborted) return;
            setWedding(null);
            setError(err instanceof Error ? err.message : 'Unable to load QR kit.');
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, [router, weddingId]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
            return;
        }
        if (!user || !weddingId) return;
        void loadWedding(true);
        const onVisible = () => { if (!document.hidden) void loadWedding(false); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            request.current?.abort();
        };
    }, [authLoading, user, weddingId, router, loadWedding]);

    const qrCards = useMemo(() => {
        if (!wedding || typeof window === 'undefined') return [];
        if (wedding.planner_only) {
            const cards = [{ ...QR_TYPES[2], url: `${window.location.origin}/dashboard/${weddingId}/check-in` }];
            if (wedding.public_seat_finder_token && wedding.seat_finder_enabled !== false) {
                cards.unshift({
                    ...QR_TYPES[3],
                    url: `${window.location.origin}/w/${encodeURIComponent(weddingId)}/seat-finder?token=${encodeURIComponent(wedding.public_seat_finder_token)}`,
                });
            }
            if (wedding.photo_upload_enabled) {
                cards.unshift({
                    ...QR_TYPES[4],
                    url: `${window.location.origin}/w/${encodeURIComponent(weddingId)}/photos`,
                });
            }
            const rsvp = getWeddingGuestUrl(window.location.origin, wedding);
            if (rsvp) cards.unshift({ ...QR_TYPES[1], url: rsvp });
            const external = wedding.external_website_url ? normalizeExternalWebsiteUrl(wedding.external_website_url) : null;
            if (external) cards.unshift({ ...QR_TYPES[0], url: external });
            return cards;
        }
        const publicUrl = getWeddingPublicUrl(window.location.origin, wedding).replace(/\/+$/, '');
        const staffCheckInUrl = `${window.location.origin}/dashboard/${weddingId}/check-in`;
        const enabled = QR_TYPES.filter(type => {
            if (type.id === 'photo_upload') return wedding.photo_upload_enabled !== false;
            if (type.id === 'seat_finder') return wedding.seat_finder_enabled !== false && !!wedding.public_seat_finder_token;
            return true;
        });
        return enabled.map((type) => {
            let fullPath = type.path;
            if (type.id === 'photo_upload' && wedding.wallUploadCode) {
                return {
                    ...type,
                    description: 'Live wall guest upload. This QR includes the sharing code.',
                    url: window.location.origin + screenPath('photos', weddingId, wedding.wallUploadCode),
                };
            }
            if (type.id === 'seat_finder' && wedding.public_seat_finder_token) {
                fullPath = `${type.path}?token=${encodeURIComponent(wedding.public_seat_finder_token)}`;
            }
            return {
                ...type,
                url: type.protected ? staffCheckInUrl : `${publicUrl}${fullPath}`,
            };
        });
    }, [wedding, weddingId]);

    function printPage() {
        window.print();
    }

    if (loading) {
        return (
            <main className="flex min-h-screen items-center justify-center bg-[#FFF8F9] px-4">
                <div className="text-center">
                    <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
                    <p className="mt-3 text-sm font-bold text-text-secondary">Loading QR kit...</p>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-[#FFF8F9] px-4 py-6 text-foreground">
            <div className="mx-auto max-w-6xl">
                <div className="mb-5 flex flex-col gap-3 print:hidden sm:flex-row sm:items-center sm:justify-between">
                    <Link href={backHref} className="inline-flex min-h-[40px] w-fit items-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-text-secondary">
                        <ArrowLeft className="h-4 w-4" /> {backLabel}
                    </Link>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={() => void loadWedding(false)} disabled={refreshing} className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 text-sm font-bold text-text-secondary disabled:opacity-60">
                            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
                        </button>
                        <button type="button" onClick={printPage} disabled={refreshing || !wedding} className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-white disabled:opacity-60">
                            <Printer className="h-4 w-4" /> Print
                        </button>
                    </div>
                </div>

                <section className="rounded-3xl border border-primary/15 bg-white p-5 shadow-xl shadow-primary/10 sm:p-8">
                    <p className="text-[11px] font-black uppercase tracking-[0.18em] text-primary">QR Kit</p>
                    <h1 className="mt-2 font-serif text-3xl font-bold sm:text-4xl">Event QR Codes</h1>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Download individual PNGs or print this page for signage. Staff check-in stays behind login.</p>
                    {error && <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div>}
                    {wedding && !wedding.planner_only && (
                        <p className="mt-3 text-sm text-text-secondary print:hidden">
                            {wedding.photo_upload_enabled === false
                                ? <>Photo uploads are off. <Link className="font-bold underline" href={`/dashboard/${weddingId}/wedding-day`}>Open Wedding Day settings</Link></>
                                : <Link className="font-bold underline" href={`/dashboard/${weddingId}/live-photo-wall`}>Open Live Photo Wall</Link>}
                        </p>
                    )}
                    {wedding?.planner_only && <p className="mt-4 text-sm leading-6 text-text-secondary">Only enabled guest links are shown. <Link href={`/dashboard/${weddingId}/connection`} className="font-bold text-primary underline">Manage your Canva website and RSVP connection</Link>.</p>}
                    {qrStatus && <div className="mt-5 rounded-2xl border border-primary/15 bg-primary/5 p-4 text-sm font-semibold text-primary print:hidden">{qrStatus}</div>}
                </section>

                <section className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {qrCards.map((card) => (
                        <article key={card.id} className="break-inside-avoid rounded-3xl border border-border bg-white p-5 shadow-lg shadow-primary/5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-primary">{card.label}</p>
                                    <p className="mt-1 text-xs leading-5 text-text-secondary">{card.description}</p>
                                </div>
                                <QrCode className="h-5 w-5 text-primary" />
                            </div>
                            <QrCodeActions
                                value={card.url}
                                openUrl={card.url}
                                title={card.label}
                                description={card.description}
                                fileName={`${card.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-qr.png`}
                                previewSize={164}
                                showUrl
                                compact
                                className="mt-4 print:[&_button]:hidden"
                                qrClassName="flex justify-center rounded-2xl border border-border bg-white p-4"
                                actionsClassName="mt-3 grid grid-cols-2 gap-2 print:hidden"
                                onStatus={setQrStatus}
                            />
                        </article>
                    ))}
                </section>
            </div>
        </main>
    );
}
