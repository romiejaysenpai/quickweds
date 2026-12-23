'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Maximize, MonitorPlay } from 'lucide-react';
import Link from 'next/link';
import WallFrame from '../WallFrame';
import { defaultWallDesign, type WallDesign, type WallWebsite } from '@/lib/photo-wall';
import type { ScreenDisplay } from '@/lib/reception-screen';

type Slide = { id: string; featured: boolean };
type Feed = {
    title: string; paused: boolean; expiresAt: string; design: WallDesign; website: WallWebsite | null;
    hearts: number; photos: Slide[]; invite: string | null; arrival?: string;
    screen?: ScreenDisplay | null;
};
const endpoint = '/api/public/photo-wall';

declare global {
    interface Window {
        __quickwedsScreenPair?: string;
    }
}

function Slideshow({ feed }: { feed: Feed }) {
    const [failed, setFailed] = useState<string[]>([]);
    const design = feed.design || defaultWallDesign;
    const featured = feed.photos.find(photo => photo.featured);
    const sequence = featured ? [featured] : feed.photos;
    const images = sequence.map(({ id }) => `${endpoint}?photo=${id}`).filter(src => !failed.includes(src));
    useEffect(() => {
        if (failed.length === 0) return;
        const timer = window.setTimeout(() => setFailed([]), 15_000);
        return () => window.clearTimeout(timer);
    }, [failed.length]);

    return <WallFrame venue title={feed.title} paused={feed.paused} design={design} hearts={feed.hearts} screen={feed.screen}
        website={feed.website} arrival={feed.arrival ? `${endpoint}?photo=${feed.arrival}` : undefined}
        invite={feed.invite ? window.location.origin + feed.invite : undefined}
        featured={!!featured} images={images} onImageError={src => setFailed(existing => [...existing, src])} />;
}

export default function VenueScreen() {
    const [feed, setFeed] = useState<Feed | null>(null);
    const [mode, setMode] = useState<'checking' | 'pair' | 'connecting' | 'live' | 'retry' | 'ended' | 'occupied'>('checking');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [linkCode, setLinkCode] = useState<string | null>(null);
    const connecting = useRef(false);
    const polling = linkCode !== null && (mode === 'checking' || mode === 'live' || mode === 'retry');

    const connect = useCallback(async (value: string) => {
        if (connecting.current) return;
        connecting.current = true;
        setMode('connecting');
        setError('');
        setLinkCode('');
        try {
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: value }),
                signal: AbortSignal.timeout(10000),
            });
            const data = await response.json();
            if (!response.ok || !data.success) throw new Error(data.error || 'Check the code and try again.');
            setCode('');
            setMode('checking');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to connect. Try again.');
            setMode('pair');
        } finally {
            connecting.current = false;
        }
    }, []);

    useEffect(() => {
        function readLink() {
            const fragment = window.__quickwedsScreenPair || window.location.hash;
            delete window.__quickwedsScreenPair;
            if (!fragment.startsWith('#pair=')) {
                setLinkCode(current => current ?? '');
                return;
            }
            window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
            if (connecting.current) return;
            const value = fragment.slice(6).toUpperCase();
            setFeed(null);
            setCode('');
            if (!/^[A-HJ-NP-Z2-9]{8}$/.test(value) || window.top !== window.self) {
                setError('Open the full pairing link in a new tab or enter a fresh code below.');
                setLinkCode('');
                setMode('pair');
                return;
            }
            setError('');
            setLinkCode(value);
            setMode('checking');
        }
        readLink();
        window.addEventListener('hashchange', readLink);
        return () => window.removeEventListener('hashchange', readLink);
    }, []);

    useEffect(() => {
        if (!polling) return;
        let active = true;
        let timer: number;
        let request: AbortController | undefined;
        let wasPaired = false;
        let delay = 3000;
        let previous: Set<string> | undefined;
        let arrival: string | undefined;

        function clear() {
            window.clearTimeout(timer);
            request?.abort();
            arrival = undefined;
            setFeed(null);
        }
        async function poll() {
            if (!active || document.hidden || ('prerendering' in document && document.prerendering)) return;
            const controller = new AbortController();
            request = controller;
            try {
                const response = await fetch(endpoint, {
                    cache: 'no-store',
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
                });
                if (controller.signal.aborted) return;
                if (response.status === 401) {
                    setFeed(null);
                    if (linkCode) {
                        if (!document.hidden) void connect(linkCode);
                        return;
                    }
                    setMode(wasPaired ? 'ended' : 'pair');
                    return;
                }
                if (!response.ok) throw new Error('Screen connection interrupted');
                // All tabs in this browser share the screen cookie. Never silently
                // switch an existing projector to a different wedding.
                if (linkCode) {
                    setLinkCode('');
                    setMode('occupied');
                    return;
                }
                const next: Feed = await response.json();
                if (controller.signal.aborted) return;
                wasPaired = true;
                setMode('live');
                // The server orders selected photos newest first. Never replay the
                // queue on pairing or mistake removal of its first slide for an arrival.
                if (next.paused || next.invite || next.screen || next.photos.some(item => item.featured)) {
                    arrival = undefined;
                } else {
                    const newest = next.photos[0]?.id;
                    if (previous && newest && !previous.has(newest)) arrival = newest;
                    previous = new Set(next.photos.map(item => item.id));
                    if (arrival && !previous.has(arrival)) arrival = undefined;
                }
                setFeed({ ...next, arrival });
                delay = 3000;
            } catch {
                if (controller.signal.aborted) return;
                arrival = undefined;
                setFeed(null);
                setMode('retry');
                delay = Math.min(delay * 2, 15000);
            }
            timer = window.setTimeout(poll, delay);
        }

        function reconnect() {
            clear();
            if (navigator.onLine === false) setMode('retry');
            else void poll();
        }
        document.addEventListener('visibilitychange', reconnect);
        document.addEventListener('prerenderingchange', reconnect);
        window.addEventListener('offline', reconnect);
        window.addEventListener('online', reconnect);
        window.addEventListener('pagehide', clear);
        window.addEventListener('pageshow', reconnect);
        void poll();
        return () => {
            active = false;
            window.clearTimeout(timer);
            request?.abort();
            document.removeEventListener('visibilitychange', reconnect);
            document.removeEventListener('prerenderingchange', reconnect);
            window.removeEventListener('offline', reconnect);
            window.removeEventListener('online', reconnect);
            window.removeEventListener('pagehide', clear);
            window.removeEventListener('pageshow', reconnect);
        };
    }, [polling, linkCode, connect]);

    async function fullscreen() {
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
        } catch {
            setError('Use your browser’s full-screen control instead.');
        }
    }

    if (mode === 'pair') {
        return (
            <main className="grid min-h-dvh place-items-center bg-neutral px-5 py-10">
                <form onSubmit={event => { event.preventDefault(); void connect(code); }} className="w-full max-w-md rounded-3xl border border-border bg-white p-7 text-center shadow-xl shadow-primary/10 sm:p-10">
                    <MonitorPlay aria-hidden className="mx-auto mb-5 text-primary" size={38} />
                    <p className="text-xs font-bold uppercase tracking-[.2em] text-text-secondary">QuickWeds · Live Photo Wall</p>
                    <h1 className="mt-3 font-serif text-3xl font-bold">Pair this screen</h1>
                    <p className="mt-3 text-sm leading-6 text-text-secondary">Ask the host for the code under Wedding Day → Live Photo Wall, or open their one-time pairing link on this laptop.</p>
                    <label className="mt-7 block text-left text-sm font-bold" htmlFor="screen-code">Pairing code</label>
                    <input id="screen-code" className="mt-2 min-h-14 w-full rounded-xl border border-border bg-neutral text-center font-mono text-2xl font-bold tracking-[.22em] focus:outline-primary"
                        placeholder="••••••••" autoComplete="off" spellCheck={false} autoCapitalize="characters" required
                        value={code} onChange={event => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} />
                    {error && <p role="alert" className="mt-3 text-sm text-error-text">{error}</p>}
                    <button disabled={code.length !== 8} className="mt-4 min-h-12 w-full rounded-xl bg-foreground text-sm font-bold text-white disabled:opacity-50">
                        Connect screen
                    </button>
                    <Link className="mt-5 inline-block text-sm font-bold text-text-secondary underline" href="/live-photo-wall">Try a rehearsal</Link>
                </form>
            </main>
        );
    }
    return (
        <main className="fixed inset-0 z-[100] grid place-items-center bg-[#321d25] text-white">
            {feed && mode === 'live' ? <Slideshow feed={feed} /> : (
                <div className="px-4 text-center" role="status">
                    {mode === 'occupied' ? (
                        <div className="max-w-md">
                            <h1 className="font-serif text-3xl">This browser is already paired</h1>
                            <p className="mt-3">The current display is unchanged. To pair a different wall, open its link in another browser.</p>
                            <button onClick={() => setMode('checking')} className="mt-5 min-h-11 underline">Return to current screen</button>
                        </div>
                    ) : mode === 'checking' || mode === 'connecting' ? <Loader2 className="animate-spin" aria-label="Connecting" /> : (
                        <>
                            <p className="font-serif text-4xl">Thank you for being here</p>
                            {mode === 'ended'
                                ? <button onClick={() => setMode('pair')} className="mt-6 min-h-11 underline">Pair another screen</button>
                                : <p className="mt-4 text-sm opacity-75">Reconnecting…</p>}
                        </>
                    )}
                </div>
            )}
            {feed && <button onClick={fullscreen} aria-label="Toggle full screen" className="absolute right-4 top-4 flex min-h-12 min-w-12 items-center justify-center rounded-full bg-black/40 text-white opacity-30 transition hover:opacity-100 focus-visible:opacity-100">
                <Maximize size={21} />
            </button>}
            {error && <button onClick={() => setError('')} className="absolute bottom-4 rounded-xl bg-black/70 p-3 text-sm">{error}</button>}
        </main>
    );
}
