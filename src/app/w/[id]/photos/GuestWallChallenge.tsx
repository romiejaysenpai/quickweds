'use client';

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Heart, Loader2 } from 'lucide-react';
import { wallPrompts, type WallPrompt } from '@/lib/photo-wall';

type Props = {
    weddingId: string;
    code: string;
    wallVersion: string;
    prompt: WallPrompt;
};

type Reaction = 'idle' | 'sending' | 'sent' | 'cooldown' | 'closed' | 'failed';

export default function GuestWallChallenge({ weddingId, code, wallVersion, prompt }: Props) {
    const [reaction, setReaction] = useState<Reaction>('idle');
    const reducedMotion = useReducedMotion();

    useEffect(() => {
        if (reaction !== 'sent' && reaction !== 'cooldown') return;
        const timeout = window.setTimeout(() => setReaction('idle'), 5000);
        return () => window.clearTimeout(timeout);
    }, [reaction]);

    async function sendHeart() {
        setReaction('sending');
        try {
            const response = await fetch('/api/public/photos/heart', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ weddingId, code, wallVersion }),
                signal: AbortSignal.timeout(8000),
            });
            if (response.status === 429) return setReaction('cooldown');
            if (response.status === 409 || response.status === 403) return setReaction('closed');
            if (!response.ok || !(await response.json()).success) return setReaction('failed');
            setReaction('sent');
        } catch {
            setReaction('failed');
        }
    }

    if (reaction === 'closed') {
        return <p role="status" className="text-center text-sm text-text-secondary">Hearts are unavailable. Refresh to check the wall again.</p>;
    }

    return (
        <section aria-label="Live photo wall" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/20 bg-gradient-to-r from-rose-50 to-white p-4 sm:px-6">
            <div className="min-w-[150px] flex-1">
                <p className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-rose-800">
                    <span className="size-1.5 rounded-full bg-rose-500" /> Live photo wall
                </p>
                <h2 className="mt-1 font-serif text-lg font-bold leading-tight text-foreground sm:text-xl">
                    {wallPrompts[prompt] || 'Send the couple some love'}
                </h2>
            </div>
            <button
                type="button"
                onClick={sendHeart}
                disabled={reaction !== 'idle' && reaction !== 'failed'}
                className="relative inline-flex min-h-11 min-w-36 items-center justify-center gap-2 rounded-full bg-rose-800 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-rose-900 disabled:bg-rose-100 disabled:text-rose-900"
            >
                {reaction === 'sending' ? (
                    <Loader2 aria-hidden className="size-4 motion-safe:animate-spin" />
                ) : (
                    <Heart aria-hidden className="size-4 fill-current" />
                )}
                <span aria-live="polite">
                    {reaction === 'sent' ? 'Heart sent!' : reaction === 'sending' ? 'Sending…' : reaction === 'cooldown' ? 'Wait a moment' : 'Send a heart'}
                </span>
                {reaction === 'sent' && !reducedMotion && [-1, 0, 1].map(side => (
                    <motion.span
                        key={side}
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 text-rose-600"
                        initial={{ opacity: 0, y: 0, scale: 0.5 }}
                        animate={{ opacity: [0, 1, 0], x: side * 32, y: side ? -46 : -62, scale: 1, rotate: side * 15 }}
                        transition={{ duration: 0.85, ease: 'easeOut' }}
                    >
                        <Heart className="size-4 fill-current" />
                    </motion.span>
                ))}
            </button>
            {reaction === 'failed' && (
                <p role="alert" className="w-full text-sm text-rose-800">Couldn’t confirm your heart. Check your connection and try again.</p>
            )}
        </section>
    );
}
