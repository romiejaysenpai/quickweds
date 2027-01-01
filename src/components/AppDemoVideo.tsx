'use client';

import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

const APP_DEMO_VIDEO_URL = '/demo/quickweds-app-demo.mp4';

interface AppDemoVideoProps {
    className?: string;
    autoPlay?: boolean;
    playWithSound?: boolean;
    floatingAudioControl?: boolean;
    paused?: boolean;
}

export default function AppDemoVideo({
    className = '',
    autoPlay = false,
    playWithSound = false,
    floatingAudioControl = false,
    paused = false,
}: AppDemoVideoProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const pausedRef = useRef(paused);
    const userMutedRef = useRef(false);
    const userPausedRef = useRef(false);
    const audioUnlockNeededRef = useRef(false);
    const lastProgrammaticMutedRef = useRef<boolean | null>(null);
    const programmaticMuteUntilRef = useRef(0);
    const unlockCleanupRef = useRef<(() => void) | null>(null);

    const [shouldLoad, setShouldLoad] = useState(autoPlay);
    const [isPlaying, setIsPlaying] = useState(false);
    const [isMuted, setIsMuted] = useState(autoPlay && !playWithSound);
    const [soundBlocked, setSoundBlocked] = useState(false);
    const [hasEnded, setHasEnded] = useState(false);

    const setVideoMuted = useCallback((video: HTMLVideoElement, nextMuted: boolean) => {
        if (video.muted !== nextMuted) {
            lastProgrammaticMutedRef.current = nextMuted;
            programmaticMuteUntilRef.current = performance.now() + 200;
            video.muted = nextMuted;
        }
    }, []);

    const cleanupUnlockListeners = useCallback(() => {
        unlockCleanupRef.current?.();
        unlockCleanupRef.current = null;
    }, []);

    const attachUnlockListeners = useCallback(() => {
        cleanupUnlockListeners();

        const handleFirstInteraction = (event: Event) => {
            if (pausedRef.current || !audioUnlockNeededRef.current || userMutedRef.current) {
                return;
            }

            const target = event.target as Element | null;
            if (
                target?.closest?.('[data-demo-video-audio-control], a[href="/demo"]') ||
                target === videoRef.current
            ) {
                return;
            }

            const video = videoRef.current;
            if (!video) return;

            setVideoMuted(video, false);
            if (video.volume === 0) {
                video.volume = 1;
            }

            void Promise.resolve(video.play())
                .then(() => {
                    if (!video.muted && !video.paused) {
                        audioUnlockNeededRef.current = false;
                        setSoundBlocked(false);
                        setIsMuted(false);
                        setIsPlaying(true);
                        cleanupUnlockListeners();
                    }
                })
                .catch(() => {
                    setVideoMuted(video, true);
                    setIsMuted(true);
                    void Promise.resolve(video.play()).catch(() => undefined);
                });
        };

        const eventNames = ['pointerdown', 'touchend', 'click', 'keydown'] as const;
        eventNames.forEach((eventName) => {
            window.addEventListener(eventName, handleFirstInteraction, { capture: true });
        });

        unlockCleanupRef.current = () => {
            eventNames.forEach((eventName) => {
                window.removeEventListener(eventName, handleFirstInteraction, { capture: true });
            });
        };
    }, [cleanupUnlockListeners, setVideoMuted]);

    useEffect(() => {
        pausedRef.current = paused;
        const video = videoRef.current;
        if (paused && video && !video.paused) {
            video.pause();
        }
    }, [paused]);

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
        if (!autoPlay || !shouldLoad || !video || paused || userPausedRef.current) {
            return;
        }

        let cancelled = false;

        if (playWithSound) {
            if (!video.paused && !video.muted) {
                void Promise.resolve().then(() => {
                    if (cancelled) return;
                    audioUnlockNeededRef.current = false;
                    setSoundBlocked(false);
                    setIsMuted(false);
                    setIsPlaying(true);
                    cleanupUnlockListeners();
                });
            } else if (!userMutedRef.current) {
                setVideoMuted(video, false);
                if (video.volume === 0) {
                    video.volume = 1;
                }

                void Promise.resolve(video.play())
                    .then(() => {
                        if (cancelled) return;
                        audioUnlockNeededRef.current = false;
                        setSoundBlocked(false);
                        setIsMuted(false);
                        setIsPlaying(true);
                        cleanupUnlockListeners();
                    })
                    .catch(() => {
                        if (cancelled || pausedRef.current) return;
                        audioUnlockNeededRef.current = true;
                        setSoundBlocked(true);
                        attachUnlockListeners();

                        setVideoMuted(video, true);
                        setIsMuted(true);

                        void Promise.resolve(video.play())
                            .then(() => {
                                if (!cancelled) {
                                    setIsPlaying(true);
                                }
                            })
                            .catch(() => {
                                // Browser policy (e.g. Low Power Mode) blocked even muted autoplay;
                                // the unlock gesture or explicit sound button will start playback with sound.
                            });
                    });
            } else {
                setVideoMuted(video, true);
                void Promise.resolve(video.play())
                    .then(() => {
                        if (!cancelled) {
                            setIsMuted(true);
                            setIsPlaying(true);
                        }
                    })
                    .catch(() => undefined);
            }
        } else {
            setVideoMuted(video, true);
            void Promise.resolve(video.play())
                .then(() => {
                    if (!cancelled) {
                        setIsMuted(true);
                        setIsPlaying(true);
                    }
                })
                .catch(() => undefined);
        }

        return () => {
            cancelled = true;
            cleanupUnlockListeners();
        };
    }, [attachUnlockListeners, autoPlay, cleanupUnlockListeners, paused, playWithSound, setVideoMuted, shouldLoad]);

    const enableSoundFromUserAction = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;

        userMutedRef.current = false;
        userPausedRef.current = false;
        audioUnlockNeededRef.current = false;

        if (video.ended) {
            video.currentTime = 0;
            setHasEnded(false);
        }

        setVideoMuted(video, false);
        if (video.volume === 0) {
            video.volume = 1;
        }

        void Promise.resolve(video.play())
            .then(() => {
                setSoundBlocked(false);
                setIsMuted(false);
                setIsPlaying(true);
                cleanupUnlockListeners();
            })
            .catch(() => undefined);
    }, [cleanupUnlockListeners, setVideoMuted]);

    const toggleSoundFromUserAction = useCallback(() => {
        const video = videoRef.current;
        if (!video) return;

        if (!soundBlocked && !isMuted && isPlaying) {
            userMutedRef.current = true;
            audioUnlockNeededRef.current = false;
            setVideoMuted(video, true);
            setIsMuted(true);
            setSoundBlocked(false);
            cleanupUnlockListeners();
            return;
        }

        enableSoundFromUserAction();
    }, [cleanupUnlockListeners, enableSoundFromUserAction, isMuted, isPlaying, setVideoMuted, soundBlocked]);

    const showOverlayAudioButton = autoPlay && playWithSound && soundBlocked && !paused;
    const showFloatingAudioControl = autoPlay && playWithSound && floatingAudioControl && !paused && !hasEnded && (soundBlocked || isPlaying);
    const floatingAudioState = soundBlocked ? 'blocked' : isMuted ? 'muted' : 'unmuted';

    return (
        <>
            <div
                ref={containerRef}
                className={`relative overflow-hidden rounded-[1.25rem] border border-white/20 bg-[#241b1e] shadow-2xl shadow-black/25 sm:rounded-[1.7rem] ${className}`}
            >
                {showOverlayAudioButton && (
                    <button
                        type="button"
                        data-demo-video-audio-control="true"
                        onClick={enableSoundFromUserAction}
                        aria-label="Enable demo video sound"
                        className="absolute right-3 top-3 z-10 inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-black/75 px-3.5 py-2 text-xs font-bold text-white shadow-lg backdrop-blur-md transition hover:bg-black/90"
                    >
                        <VolumeX className="h-4 w-4 text-primary" aria-hidden="true" />
                        <span>Tap for sound</span>
                    </button>
                )}

                <video
                    ref={videoRef}
                    src={shouldLoad ? APP_DEMO_VIDEO_URL : undefined}
                    className="aspect-video h-full w-full object-contain"
                    controls
                    playsInline
                    autoPlay={autoPlay}
                    muted={autoPlay && !playWithSound ? true : undefined}
                    preload={autoPlay ? 'auto' : (shouldLoad ? 'metadata' : 'none')}
                    aria-label="QuickWeds app walkthrough"
                    onPlay={() => {
                        setIsPlaying(true);
                        setHasEnded(false);
                        const video = videoRef.current;
                        if (video && !video.muted && video.volume > 0) {
                            audioUnlockNeededRef.current = false;
                            setSoundBlocked(false);
                            setIsMuted(false);
                            cleanupUnlockListeners();
                        }
                    }}
                    onPause={() => {
                        setIsPlaying(false);
                        const video = videoRef.current;
                        if (video && !video.ended && !pausedRef.current && !audioUnlockNeededRef.current) {
                            userPausedRef.current = true;
                        }
                    }}
                    onEnded={() => {
                        setIsPlaying(false);
                        setHasEnded(true);
                        audioUnlockNeededRef.current = false;
                        setSoundBlocked(false);
                        cleanupUnlockListeners();
                        const video = videoRef.current;
                        if (video && !userMutedRef.current) {
                            setVideoMuted(video, false);
                            setIsMuted(false);
                        }
                    }}
                    onVolumeChange={() => {
                        const video = videoRef.current;
                        if (!video) return;

                        const nextMuted = video.muted || video.volume === 0;
                        setIsMuted(nextMuted);

                        if (
                            lastProgrammaticMutedRef.current !== null &&
                            video.muted === lastProgrammaticMutedRef.current &&
                            performance.now() < programmaticMuteUntilRef.current
                        ) {
                            return;
                        }

                        userMutedRef.current = nextMuted;
                        audioUnlockNeededRef.current = false;
                        setSoundBlocked(false);
                        cleanupUnlockListeners();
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
                        data-demo-audio-state={floatingAudioState}
                        onClick={toggleSoundFromUserAction}
                        aria-label={
                            soundBlocked
                                ? 'Enable demo video sound'
                                : isMuted
                                  ? 'Unmute demo video'
                                  : 'Mute demo video'
                        }
                        className="inline-flex min-h-[44px] max-w-[calc(100vw-1.5rem)] items-center gap-2.5 rounded-full border border-primary/20 bg-[#fffaf7]/95 py-1.5 pl-1.5 pr-4 text-xs font-bold text-foreground shadow-[0_10px_30px_rgba(87,55,62,0.16)] backdrop-blur-md transition hover:border-primary/40 hover:bg-white"
                    >
                        <span
                            className={`flex h-8 w-8 flex-none items-center justify-center rounded-full ${
                                soundBlocked || !isMuted
                                    ? 'bg-primary text-white'
                                    : 'bg-primary/10 text-primary'
                            }`}
                            aria-hidden="true"
                        >
                            {!soundBlocked && !isMuted ? (
                                <Volume2 className="h-4 w-4" />
                            ) : (
                                <VolumeX className="h-4 w-4" />
                            )}
                        </span>
                        <span className="truncate">
                            {soundBlocked
                                ? 'Tap for video sound'
                                : isMuted
                                  ? 'Demo muted'
                                  : 'Demo sound on'}
                        </span>
                    </button>
                </div>
            )}
        </>
    );
}
