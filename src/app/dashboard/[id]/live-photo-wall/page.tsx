'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, ChevronDown, Heart, ImagePlus, Loader2, Maximize2, MonitorPlay, Palette, Pause, Play, RefreshCw, Star, X } from 'lucide-react';
import WallFrame, { ReceptionTimer } from '@/app/live-photo-wall/WallFrame';
import UpgradeModal from '@/components/UpgradeModal';
import QrCodeActions from '@/components/dashboard/QrCodeActions';
import WallStudio, { ScreenDesigns } from '@/components/photo-wall/WallStudio';
import { useAuth } from '@/context/AuthContext';
import { defaultWallDesign, wallLayouts, wallMotions, wallThemes, type WallDesign, type WallWebsite } from '@/lib/photo-wall';
import { getCachedAccessToken } from '@/lib/session-cache';
import VenueSetup, { type ScreenPairing } from './VenueSetup';
import ReceptionStudio from '@/components/photo-wall/ReceptionStudio';
import { screenPath, screens, type SavedScreen, type ScreenDraft } from '@/lib/reception-screen';

type WallPhoto = {
    id: string;
    url: string;
    status: 'pending' | 'approved';
    selected: boolean;
    caption?: string | null;
    message?: string | null;
    uploader_name?: string | null;
};

type WallState = {
    website: WallWebsite | null;
    title: string;
    hasPro: boolean;
    plannerOnly: boolean;
    galleryHidden: boolean;
    uploadsEnabled: boolean;
    uploadCode: string | null;
    seatToken: string | null;
    wishesEnabled: boolean;
    wall: {
        id: string;
        paused: boolean;
        featuredId: string | null;
        paired: boolean;
        pairingExpiresAt: string | null;
        screen?: SavedScreen | null;
        inviting: boolean;
        expiresAt: string;
        design?: WallDesign;
        hearts: number;
    } | null;
    photos: WallPhoto[];
};

type Action = 'start' | 'pause' | 'resume' | 'end' | 'pair' | 'approve' | 'reject' | 'show' | 'remove' | 'feature' | 'unfeature' | 'design' | 'invite' | 'hideQr' | 'screen' | 'slideshow';

const baseButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-50';
const primary = `${baseButton} bg-foreground text-white hover:bg-[#61404b]`;
const secondary = `${baseButton} border border-border bg-white text-foreground hover:border-primary`;
const card = 'min-w-0 rounded-3xl border border-border bg-white p-5 shadow-lg shadow-primary/5 sm:p-6';
const label = 'text-[11px] font-black uppercase tracking-[0.16em] text-text-secondary';

export default function LivePhotoWallPage() {
    const id = useParams<{ id: string }>()?.id || '';
    const router = useRouter();
    const { user, loading } = useAuth();
    useEffect(() => {
        if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(`/dashboard/${id}/live-photo-wall`)}`);
    }, [loading, user, id, router]);

    if (loading || !user || !id) return <main className="grid min-h-screen place-content-center" role="status">Checking your session…</main>;
    return <HostControls key={`${id}:${user.id}`} weddingId={id} />;
}

function HostControls({ weddingId }: { weddingId: string }) {
    const [state, setState] = useState<WallState | null>(null);
    const [error, setError] = useState('');
    const [actionError, setActionError] = useState('');
    const [busy, setBusy] = useState<Action | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [upgrade, setUpgrade] = useState(false);
    const [screensOpen, setScreensOpen] = useState(false);
    const [pairing, setPairing] = useState<ScreenPairing | null>(null);
    const [filter, setFilter] = useState<'all' | 'review' | 'selected'>('all');
    const reading = useRef<AbortController | null>(null);
    const writing = useRef<AbortController | null>(null);
    const renewUrlsAt = useRef(0);
    const wall = state?.wall;
    const root = `/dashboard/${encodeURIComponent(weddingId)}`;

    const refresh = useCallback(async (manual = false) => {
        if (reading.current || writing.current) return;
        const controller = new AbortController();
        reading.current = controller;
        if (manual) setRefreshing(true);
        try {
            const token = await getCachedAccessToken();
            if (!token) {
                setState(null);
                setPairing(null);
                throw new Error('Please sign in again.');
            }
            const response = await fetch(`/api/photos/wall?weddingId=${encodeURIComponent(weddingId)}`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
            });
            const data = await response.json().catch(() => null);
            if (controller.signal.aborted) return;
            if (!response.ok || !Array.isArray(data?.photos)) {
                if ([401, 403, 404].includes(response.status)) {
                    setState(null);
                    setPairing(null);
                }
                throw new Error(data?.error || 'Unable to refresh. Check your connection and try again.');
            }
            // Every poll signs the same private images again. Keep the existing URLs
            // for unchanged photos until well before their one-hour expiry.
            const next: WallState = data;
            const reuseUrls = !manual && Date.now() < renewUrlsAt.current;
            if (!reuseUrls) renewUrlsAt.current = Date.now() + 45 * 60 * 1000;
            setState(previous => {
                if (!reuseUrls || !previous?.wall || previous.wall.id !== next.wall?.id) return next;
                const urls = new Map(previous.photos.map(photo => [photo.id, photo.url]));
                return { ...next, photos: next.photos.map(photo => ({ ...photo, url: urls.get(photo.id) || photo.url })) };
            });
            // A second manager can replace the invitation while this tab is open.
            setPairing(current => current && next.hasPro && !next.galleryHidden && !next.plannerOnly
                && next.wall && !next.wall.paired && next.wall.pairingExpiresAt
                && Date.parse(next.wall.pairingExpiresAt) === current.expiresAt ? current : null);
            setError('');
        } catch (err) {
            if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Unable to load the wall.');
        } finally {
            if (reading.current === controller) {
                reading.current = null;
                setRefreshing(false);
            }
        }
    }, [weddingId]);

    useEffect(() => {
        void refresh();
        const onVisible = () => { if (!document.hidden) void refresh(); };
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            document.removeEventListener('visibilitychange', onVisible);
            reading.current?.abort();
            reading.current = null;
            writing.current?.abort();
        };
    }, [refresh]);

    useEffect(() => {
        if (!wall?.id) return;
        const timer = window.setInterval(() => { if (!document.hidden) void refresh(); }, 6000);
        return () => window.clearInterval(timer);
    }, [refresh, wall?.id]);

    useEffect(() => {
        if (!pairing) return;
        const expire = () => { if (Date.now() >= pairing.expiresAt) setPairing(null); };
        const timer = window.setTimeout(expire, Math.max(0, pairing.expiresAt - Date.now()));
        document.addEventListener('visibilitychange', expire);
        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', expire);
        };
    }, [pairing]);

    async function act(action: Action, photoId?: string, design?: WallDesign, screen?: ScreenDraft) {
        if (writing.current) return false;
        if (action === 'end' && !window.confirm('End the wall and disconnect the venue screen? Your gallery photos will stay saved.')) return false;
        if (action === 'pair' && wall?.paired && !window.confirm('Disconnect the current screen and generate a new pairing code?')) return false;

        // A poll started before this action must never restore the previous controls.
        reading.current?.abort();
        reading.current = null;
        setRefreshing(false);
        const controller = new AbortController();
        writing.current = controller;
        setBusy(action);
        setActionError('');
        try {
            const token = await getCachedAccessToken();
            if (!token) throw new Error('Please sign in again.');
            const moderate = action === 'approve' || action === 'reject';
            const response = await fetch(moderate ? '/api/photos/moderate' : '/api/photos/wall', {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    weddingId, action, photoId, design, wallId: moderate || action === 'start' ? undefined : wall?.id,
                    screen, uploadCode: action === 'invite' || screen?.qr === 'photos' ? state?.uploadCode : undefined,
                }),
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.success) {
                if (response.status === 402 && !wall) setUpgrade(true);
                throw new Error(result?.error || 'Unable to confirm your change. Refresh the wall before retrying.');
            }
            if (result.pairingCode && result.pairingExpiresAt) {
                setPairing({ code: result.pairingCode, expiresAt: Date.parse(result.pairingExpiresAt) });
            }
            if (design) {
                setState(previous => previous?.wall && previous.wall.id === wall?.id
                    ? { ...previous, wall: { ...previous.wall, design } } : previous);
            }
            if (action === 'end' || action === 'screen' || action === 'slideshow') setScreensOpen(false);
            if (action === 'end') {
                setPairing(null);
                setFilter('all');
            }
            return true;
        } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Unable to update this wall.');
            return false;
        } finally {
            writing.current = null;
            setBusy(null);
            if (!controller.signal.aborted) await refresh();
        }
    }

    const selected = state?.photos.filter(photo => photo.selected) || [];
    const photos = filter === 'selected' ? selected : state?.photos.filter(photo => filter === 'all' || !photo.selected) || [];
    const ready = state?.hasPro && !state.plannerOnly && !state.galleryHidden;
    const origin = typeof window === 'undefined' ? '' : window.location.origin;
    const uploadsPath = `${root}/photo-uploads`;

    return (
        <main className="min-h-screen bg-[#FFF8F9] px-4 py-6 text-foreground">
            <UpgradeModal weddingId={weddingId} isOpen={upgrade} onClose={() => setUpgrade(false)}
                feature="live-photo-wall" title="Bring guest photos to the big screen"
                description="Pair a venue screen, review photos on your phone and reveal a favorite with Planner Pro." />
            <div className="mx-auto max-w-5xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`${root}/wedding-day`} className={secondary}><ArrowLeft size={16} /> Wedding Day</Link>
                    <button className={secondary} disabled={refreshing || !!busy} onClick={() => void refresh(true)}>
                        <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
                <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/15 bg-white p-5 shadow-xl shadow-primary/10 sm:p-8">
                    <div className="flex items-center gap-3">
                        <MonitorPlay className="size-7 shrink-0 text-primary" />
                        <div>
                            <p className={label}>Reception controls</p>
                            <h1 className="mt-1 font-serif text-3xl font-bold sm:text-4xl">Live Photo Wall</h1>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                        <Link href="/user-guide/live-photo-wall" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-bold underline underline-offset-4">Setup guide</Link>
                        <Link href="/live-photo-wall" target="_blank" rel="noopener noreferrer" className={secondary}>
                            <MonitorPlay size={18} /> Try rehearsal
                        </Link>
                    </div>
                </header>

                {!state && !error && <p role="status" className="flex items-center gap-2"><Loader2 className="animate-spin" size={18} /> Loading wall…</p>}
                {wall && (
                    <section aria-label="Screen controls" className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-white p-3 shadow-md sm:px-5">
                        <div role="status" className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
                                <span className={`h-2 w-2 rounded-full ${wall.paused || !wall.paired || !ready ? 'bg-amber-500' : 'bg-emerald-600'}`} />
                                {wall.paused ? 'Paused' : !wall.paired ? 'Waiting for screen' : !ready ? 'Display on hold' : wall.inviting ? 'Guest QR' : wall.screen ? screens[wall.screen.kind][0] : wall.featuredId ? 'Couple’s pick' : selected.length ? 'Slideshow' : 'Waiting for photos'}
                                {wall.screen?.endsAt && <ReceptionTimer key={wall.screen.endsAt} seconds={wall.screen.seconds}
                                    endsAt={wall.screen.endsAt} className="tabular-nums" />}
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-1 text-xs text-rose-800">
                                    <Heart aria-hidden="true" className="fill-current" size={13} />
                                    {wall.hearts ?? 0} {wall.hearts === 1 ? 'heart' : 'hearts'}
                                </span>
                            </p>
                            <p className="mt-1 text-xs text-text-secondary">{selected.length} selected · Ends {new Date(wall.expiresAt).toLocaleString(undefined, { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' })}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {wall.inviting && <button className={secondary} disabled={!!busy} onClick={() => void act('hideQr')}>Hide guest QR</button>}
                            {wall.screen && !wall.inviting && <button className={secondary} disabled={!!busy || !ready} onClick={() => void act('slideshow')}>Back to photos</button>}
                            <button className={primary} disabled={!!busy || (wall.paused && !ready)} onClick={() => void act(wall.paused ? 'resume' : 'pause')}>
                                {wall.paused ? <Play size={16} /> : <Pause size={16} />} {wall.paused ? 'Resume wall' : 'Pause wall'}
                            </button>
                            <button className={secondary} disabled={!!busy} onClick={() => void act('end')}>End wall</button>
                        </div>
                        {(error || actionError) && <p className="w-full text-sm text-error-text" role="alert">{error || actionError}</p>}
                    </section>
                )}

                {!wall && (error || actionError) && <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-error-text" role="alert">{error || actionError}</div>}
                {state && (
                    <>
                        {wall && ready && (
                            <section className="min-w-0 rounded-3xl border border-border bg-white shadow-lg shadow-primary/5">
                                <button className="flex w-full items-center gap-3 p-5 text-left" aria-expanded={screensOpen}
                                    aria-controls="reception-studio" onClick={() => setScreensOpen(open => !open)}>
                                    <MonitorPlay className="size-10 shrink-0 rounded-2xl bg-primary/10 p-2.5 text-primary" />
                                    <span className="min-w-0 flex-1">
                                        <span className="block font-serif text-xl font-bold">Reception screens</span>
                                        <span className="mt-1 block break-words text-xs text-text-secondary">{wall.screen ? wall.screen.title : 'Welcome, QR codes, wishes, games and announcements'}</span>
                                    </span>
                                    <ChevronDown size={18} className={screensOpen ? 'rotate-180' : ''} />
                                </button>
                                <div id="reception-studio" hidden={!screensOpen}>
                                    {screensOpen && <div className="border-t border-border p-4 sm:p-6">
                                        <ReceptionStudio key={wall.id} weddingId={weddingId} current={wall.screen}
                                            title={state.title} design={wall.design} website={state.website} seatToken={state.seatToken}
                                            uploadCode={state.uploadsEnabled ? state.uploadCode : null} wishesEnabled={state.wishesEnabled}
                                            busy={!!busy} paired={wall.paired} paused={wall.paused}
                                            onShow={draft => void act('screen', undefined, undefined, draft)} />
                                    </div>}
                                </div>
                            </section>
                        )}
                        {wall && ready && (
                            <DesignPanel key={wall.id} wall={wall} website={state.website} title={state.title} selected={selected} busy={!!busy}
                                onApply={design => act('design', undefined, design)} />
                        )}
                        {state.plannerOnly ? (
                            <p className={card}>Live guest uploads require a public wedding. You can still rehearse using sample photos.</p>
                        ) : state.galleryHidden ? (
                            <p className={card}>Your camera roll is waiting for its reveal. The screen stays clear until then. <Link href={uploadsPath} className="font-bold underline">Review photo settings</Link></p>
                        ) : !wall && (
                            <section className={card}>
                                <h2 className="font-serif text-2xl font-bold">Your guests’ view of the day</h2>
                                <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Guests choose whether to share each photo on the big screen. You review their photos here and choose which ones appear. A wall runs for up to 12 hours.</p>
                                <button className={`${primary} mt-4`} disabled={!!busy} onClick={() => state.hasPro ? void act('start') : setUpgrade(true)}>
                                    {busy === 'start' ? <Loader2 className="animate-spin" size={16} /> : <MonitorPlay size={18} />}
                                    {state.hasPro ? 'Start wall' : 'Unlock with Planner Pro'}
                                </button>
                            </section>
                        )}

                        {!state.plannerOnly && (
                            <div className="grid gap-4 md:grid-cols-2">
                                <section className={card}>
                                    <VenueSetup key={pairing?.code || wall?.id || 'setup'}
                                        screenUrl={origin + '/live-photo-wall/screen'}
                                        active={!!wall} paired={!!wall?.paired}
                                        pairing={ready && wall && !wall.paired ? pairing : null}
                                        busy={!!busy || !ready} onNewCode={() => void act('pair')} />
                                </section>

                                <section className={card}>
                                    <h2 className="font-serif text-xl font-bold">Guest upload QR</h2>
                                    {!state.uploadsEnabled ? (
                                        <p className="mt-2 text-sm">Uploads are paused. <Link className="font-bold underline" href={`${root}/wedding-day`}>Open Wedding Day settings</Link></p>
                                    ) : state.uploadCode ? (
                                        <>
                                            <p className="mt-2 text-sm leading-6 text-text-secondary">Share this QR on tables. Once the wall starts, ask guests to scan it and allow screen sharing.</p>
                                            {wall?.paired && !wall.paused && !wall.inviting && ready && (
                                                <button className={`${secondary} mt-3`} disabled={!!busy} onClick={() => void act('invite')}>
                                                    <MonitorPlay size={16} /> Show guest QR on screen for 1 min
                                                </button>
                                            )}
                                            <QrCodeActions key={state.uploadCode} compact title="Guest photo uploads" fileName="guest-photo-uploads.png"
                                                value={origin + screenPath('photos', weddingId, state.uploadCode)}
                                                previewSize={128} className="mt-3" qrClassName="w-fit rounded-xl border border-border bg-white p-3" />
                                        </>
                                    ) : <p className="mt-2 text-sm">Create an active sharing code in <Link href={uploadsPath} className="font-bold underline">Photo Uploads</Link>, then refresh this page.</p>}
                                </section>
                            </div>
                        )}
                        {wall && !state.plannerOnly && (
                            <section aria-labelledby="queue-heading" className="space-y-4">
                                <div className="flex flex-wrap items-baseline justify-between gap-3 pt-2">
                                    <h2 id="queue-heading" className="font-serif text-2xl font-bold">Guest submissions</h2>
                                    <Link href={uploadsPath} className="text-sm font-bold underline">All photo uploads</Link>
                                </div>
                                <p className="max-w-3xl text-sm leading-6 text-text-secondary">Only guests who opted in appear here. Approving a photo publishes it to the public gallery. {wall.screen
                                    ? 'Add photos to the slideshow while the reception screen is up. Choose “Back to photos” to show them, or feature one now to replace the reception screen.'
                                    : 'Choose “Show on screen” separately to add it to the slideshow.'}</p>
                                <div className="flex flex-wrap gap-2">
                                    {(['all', 'review', 'selected'] as const).map(tab => (
                                        <button key={tab} className={filter === tab ? primary : secondary} aria-pressed={filter === tab} onClick={() => setFilter(tab)}>
                                            {tab === 'selected' ? `On wall (${selected.length})` : tab === 'review' ? 'Off wall' : 'All'}
                                        </button>
                                    ))}
                                </div>
                                {selected.length >= 100 && <p className="text-sm font-bold">This wall holds 100 photos. Remove a slide before adding another.</p>}
                                {photos.length === 0 ? (
                                    <div className={`${card} text-center`}>
                                        <ImagePlus className="mx-auto mb-3 text-primary" size={28} />
                                        <p className="font-bold">{filter === 'selected' ? 'No photos selected yet' : filter === 'review' ? 'No photos waiting' : 'Waiting for guest photos'}</p>
                                        <p className="mt-1 text-sm text-text-secondary">New submissions refresh automatically while this page is open.</p>
                                    </div>
                                ) : (
                                    <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                        {photos.map(photo => <PhotoCard key={photo.id} photo={photo} featured={wall.featuredId === photo.id}
                                            blocked={!ready} queued={!!wall.screen} full={selected.length >= 100} busy={!!busy} act={act} />)}
                                    </div>
                                )}
                                {state.photos.length - selected.length >= 100 && <p className="text-sm text-text-secondary">Showing the newest 100 unselected photos alongside the current slides.</p>}
                            </section>
                        )}
                    </>
                )}
            </div>
        </main>
    );
}

const samples = ['reception', 'city', 'meadow'].map(name => `/templates/canva-pages/previews/couple-${name}.webp`);

function matches(a: WallDesign, b: WallDesign) {
    return a.theme === b.theme && a.layout === b.layout && a.motion === b.motion &&
        a.continuous === b.continuous && a.frame === b.frame && a.prompt === b.prompt && a.seconds === b.seconds;
}

function DesignPanel({ wall, website, title, selected, busy, onApply }: {
    website: WallWebsite | null;
    wall: NonNullable<WallState['wall']>;
    title: string;
    selected: WallPhoto[];
    busy: boolean;
    onApply: (value: WallDesign) => Promise<boolean>;
}) {
    const [open, setOpen] = useState(false);
    const [slide, setSlide] = useState(0);
    // Keep local edits across polls and warn if another host changed the saved look.
    const [draft, setDraft] = useState<{ base: WallDesign; value: WallDesign } | null>(null);
    const [applying, setApplying] = useState(false);
    const current = { ...defaultWallDesign, ...wall.design };
    const design = draft?.value || current;
    const changed = !matches(current, design);
    const conflict = changed && draft && !matches(current, draft.base);
    const approved = selected.filter(photo => photo.status === 'approved');
    const featured = approved.find(photo => photo.id === wall.featuredId);
    const images = featured ? [featured.url] : approved.slice(0, 5).map(photo => photo.url);
    const preview = images.length ? images : samples;
    const offset = slide % preview.length;
    const disabled = busy || applying;

    function changeDesign(value: WallDesign) {
        setDraft(matches(value, current) ? null : { base: draft?.base || current, value });
    }

    async function apply() {
        setApplying(true);
        if (await onApply(design)) setDraft(null);
        setApplying(false);
    }

    return (
        <section className="rounded-3xl border border-border bg-white shadow-md shadow-primary/5">
            <button type="button" aria-expanded={open} aria-controls="wall-studio" onClick={() => setOpen(!open)}
                className="flex w-full items-center gap-3 rounded-3xl p-4 text-left transition hover:bg-rose-50/60 sm:px-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-rose-50 text-[#99525c]"><Palette size={21} /></span>
                <span className="min-w-0 flex-1">
                    <span className="block font-serif text-xl font-bold">Wall studio</span>
                    <span className="mt-1 block text-xs font-medium text-text-secondary">
                        {design.theme === 'website' ? 'Wedding website' : wallThemes[design.theme].name} · {wallLayouts[design.layout]} · {wallMotions[design.motion]} · {design.continuous ? 'Continuous' : `${design.seconds} sec`}{changed && ' · Unsaved'}
                    </span>
                </span>
                <ChevronDown size={19} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            <div id="wall-studio" hidden={!open}>
                {open && (
                    <div className="grid items-start gap-6 border-t border-border p-4 sm:p-6 lg:grid-cols-2">
                        <div className="min-w-0 space-y-3 lg:sticky lg:top-28">
                            <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-foreground">
                                <div className="absolute inset-0">
                                    <WallFrame title={title || 'Our wedding'} images={[...preview.slice(offset), ...preview.slice(0, offset)]}
                                        design={design} website={website} featured={!!featured} hearts={wall.hearts ?? 0} />
                                </div>
                            </div>
                            <p className="text-sm text-text-secondary">
                                {images.length ? 'Preview with selected photos.' : 'Preview only. Sample photos never appear at the venue.'}
                                {wall.paused && ' The venue screen stays paused until you resume.'}
                                {featured && ' Return to the slideshow to see layout changes.'}
                            </p>
                            {preview.length > 1 && <button type="button" className={secondary} onClick={() => setSlide(value => value + 1)}>Next preview photo</button>}
                            <ScreenDesigns design={design} disabled={disabled} onChange={changeDesign} />
                        </div>
                        <div className="min-w-0 space-y-5">
                            <WallStudio design={design} website={website} disabled={disabled} onChange={changeDesign} />
                            {conflict && <p role="status" className="text-sm text-amber-900">Another host updated the design. Discard your edits to see their changes, or replace them with this preview.</p>}
                            <div className="flex flex-wrap gap-2">
                                <button type="button" disabled={!changed || disabled} className={primary} onClick={() => void apply()}>
                                    {applying && <Loader2 className="animate-spin" size={16} />}
                                    {applying ? 'Applying…' : conflict ? 'Replace design' : 'Apply to screen'}
                                </button>
                                {draft && <button type="button" disabled={disabled} className={secondary} onClick={() => setDraft(null)}>Discard edits</button>}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

function PhotoCard({ photo, featured, blocked, queued, full, busy, act }: {
    photo: WallPhoto;
    featured: boolean;
    blocked: boolean;
    queued: boolean;
    full: boolean;
    busy: boolean;
    act: (action: Action, photoId: string) => Promise<boolean>;
}) {
    const [imageState, setImageState] = useState<'loading' | 'failed' | 'ready'>('loading');
    const dialog = useRef<HTMLDialogElement>(null);
    const canReview = !blocked && !busy && imageState === 'ready';
    const text = [photo.uploader_name, photo.caption, photo.message !== photo.caption ? photo.message : null].filter(Boolean).join(' · ');

    return (
        <article className="min-w-0 rounded-2xl border border-border bg-white p-3 shadow-sm">
            <button type="button" className="relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-neutral" aria-label="Enlarge guest photo"
                onClick={() => dialog.current?.showModal()} disabled={imageState !== 'ready'}>
                <Image unoptimized fill className="object-contain" src={photo.url} alt="Guest submission" referrerPolicy="no-referrer"
                    onLoad={() => setImageState('ready')} onError={() => setImageState('failed')} />
                {imageState === 'failed' ? <span className="absolute inset-0 grid place-content-center bg-neutral p-3 text-sm">Image unavailable. Refresh to retry.</span>
                    : <Maximize2 size={28} className="absolute right-2 bottom-2 rounded-lg bg-foreground/80 p-1.5 text-white" />}
            </button>
            <dialog ref={dialog} aria-label="Full photo preview" className="m-auto w-fit max-w-[95vw] rounded-2xl bg-foreground p-3 backdrop:bg-black/70">
                <button className={`${secondary} mb-3`} onClick={() => dialog.current?.close()}><X size={16} /> Close preview</button>
                <Image unoptimized src={photo.url} width={1200} height={900} className="max-h-[75dvh] w-auto object-contain" alt="Full guest submission" referrerPolicy="no-referrer" />
            </dialog>
            <div className="mt-3 space-y-2">
                <p className={label}>{featured ? 'Couple’s pick' : photo.selected ? 'In slideshow' : photo.status === 'approved' ? 'Gallery approved' : 'Awaiting approval'}</p>
                {text && <p className="text-sm break-words whitespace-pre-wrap text-text-secondary">{text}</p>}
                {photo.selected ? (
                    <>
                        <button disabled={busy || (!featured && !canReview)} className={`${primary} w-full`} onClick={() => void act(featured ? 'unfeature' : 'feature', photo.id)}>
                            <Star size={16} /> {featured ? 'Return to slideshow' : 'Feature photo'}
                        </button>
                        <button disabled={busy} className={`${secondary} w-full`} onClick={() => void act('remove', photo.id)}>Remove from wall</button>
                    </>
                ) : photo.status === 'approved' ? (
                    <button disabled={!canReview || full} className={`${primary} w-full`} onClick={() => void act('show', photo.id)}><MonitorPlay size={16} /> {queued ? 'Add to slideshow' : 'Show on screen'}</button>
                ) : (
                    <>
                        <button disabled={!canReview} className={`${primary} w-full`} onClick={() => void act('approve', photo.id)}><Check size={16} /> Approve for gallery</button>
                        <button disabled={busy} className={`${secondary} w-full`} onClick={() => void act('reject', photo.id)}>Reject</button>
                    </>
                )}
            </div>
        </article>
    );
}
