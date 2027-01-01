'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const APP_DEMO_VIDEO_URL = '/demo/quickweds-app-demo.mp4';

interface AppDemoVideoProps {
    className?: string;
    autoPlay?: boolean;
    floatingAudioControl?: boolean;
    paused?: boolean;
}

export default function AppDemoVideo({
    className = '',
    autoPlay = false,
    floatingAudioControl = false,
    paused = false,
}: AppDemoVideoProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const [shouldLoad, setShouldLoad] = useState(autoPlay);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(autoPlay);

    useEffect(() => {
        if (autoPlay || shouldLoad) return;

        const container = containerRef.current;
        if (!container) return;

        if (typeof IntersectionObserver === 'undefined') {
            const timer = window.setTimeout(() => setShouldLoad(true), 0);
            return () => window.clearTimeout(timer);
        }

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (!entry?.isIntersecting) return;
                setShouldLoad(true);
                observer.disconnect();
            },
            { rootMargin: '250px 0px', threshold: 0.1 }
        );

        observer.observe(container);
        return () => observer.disconnect();
    }, [autoPlay, shouldLoad]);

    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        if (paused) {
            video.pause();
            return;
        }
        if (!autoPlay || !shouldLoad) return;

        // Playback may already have started before React attached the event handlers.
        void video.play().then(() => setIsPlaying(!video.paused)).catch((error) => {
            // Native controls remain available when the browser blocks muted autoplay.
            if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
                console.warn('Demo video autoplay failed', error.name);
            }
        });
    }, [autoPlay, paused, shouldLoad]);

    function toggleSoundFromUserAction() {
        const video = videoRef.current;
        if (!video) return;
        const enableSound = video.muted || video.volume === 0;
        if (enableSound && video.volume === 0) video.volume = 1;
        video.muted = !enableSound;
    }

    const showFloatingAudioControl = autoPlay && floatingAudioControl && !paused && isPlaying;

    return (
        <>
            <div
                ref={containerRef}
                className={`relative overflow-hidden rounded-[1.25rem] border border-white/20 bg-[#241b1e] shadow-2xl shadow-black/25 sm:rounded-[1.7rem] ${className}`}
            >
                <video
                    ref={videoRef}
                    src={shouldLoad ? APP_DEMO_VIDEO_URL : undefined}
                    className="aspect-video h-full w-full object-contain"
                    controls
                    playsInline
                    autoPlay={autoPlay && !paused}
                    muted={autoPlay}
                    preload={autoPlay ? 'auto' : (shouldLoad ? 'metadata' : 'none')}
                    aria-label="QuickWeds app walkthrough"
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onVolumeChange={({ currentTarget }) => {
                        setIsMuted(currentTarget.muted || currentTarget.volume === 0);
                    }}
                >
                    Your browser does not support embedded videos. You can{' '}
                    <a className="underline" href={APP_DEMO_VIDEO_URL}>download the QuickWeds app demo</a> instead.
                </video>
            </div>

            {showFloatingAudioControl && (
                <div className="fixed bottom-[calc(1rem+var(--safe-area-inset-bottom))] left-3 z-40 sm:bottom-6 sm:left-6">
                    <button
                        type="button"
                        data-demo-video-audio-control="true"
                        data-demo-audio-state={isMuted ? 'muted' : 'unmuted'}
                        onClick={toggleSoundFromUserAction}
                        aria-label={isMuted ? 'Unmute demo video' : 'Mute demo video'}
                        className="inline-flex min-h-[44px] max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-full border border-primary/20 bg-[#fffaf7]/95 py-1.5 pl-1.5 pr-4 text-xs font-bold text-foreground shadow-[0_10px_30px_rgba(87,55,62,0.16)] backdrop-blur-md transition hover:border-primary/40 hover:bg-white"
                    >
                        <span
                            className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${
                                !isMuted
                                    ? 'bg-primary text-white'
                                    : 'bg-primary/10 text-primary'
                            }`}
                            aria-hidden="true"
                        >
                            {!isMuted ? (
                                <Volume2 className="h-4 w-4" />
                            ) : (
                                <VolumeX className="h-4 w-4" />
                            )}
                        </span>
                        <span className="truncate">
                            {isMuted ? 'Demo muted' : 'Demo sound on'}
                        </span>
                    </button>
                </div>
            )}
        </>
    );
}
