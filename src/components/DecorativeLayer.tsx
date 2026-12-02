'use client';

import { parseDecorationSettings, showDecorationAt } from '@/lib/decoration-settings';
import { motion, useReducedMotion } from 'framer-motion';
import DecorativeArtwork from '@/components/DecorativeArtwork';
import { DECORATIVE_ACCENT_ASSETS, resolveDecorativeAccent } from '@/lib/decorative-assets';

export type AccentType = 'olive' | 'pearls' | 'coastal' | 'deco' | 'clean' | 'none' | 'eucalyptus' | 'pampas' | 'ribbon' | 'monstera' | 'sakura' | 'gold-arch' | 'sparkles' | 'petals' | 'dots';

interface DecorativeLayerProps {
    type: AccentType | string;
    position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center' | 'top-edge' | 'bottom-edge';
    color: string;
    opacity?: number;
    className?: string;
    static?: boolean;
}

export default function DecorativeLayer({ type, position, color, opacity = 1, className = '', static: isStatic = false }: DecorativeLayerProps) {
    const reducedMotion = useReducedMotion();
    const settings = parseDecorationSettings(type);
    const accent = resolveDecorativeAccent(settings.accent);
    if (!accent || !showDecorationAt(settings, position)) return null;
    const asset = DECORATIVE_ACCENT_ASSETS[accent];
    const artwork = <div data-decoration-controls="true" style={{ width: '100%', height: '100%', scale: settings.size / 100, opacity: settings.opacity / 100 }}><DecorativeArtwork {...asset} color={color} className="h-full w-full" /></div>;

    const positionClasses = {
        'top-left': 'top-0 left-0 -translate-x-[20%] -translate-y-[20%]',
        'top-right': 'top-0 right-0 translate-x-[20%] -translate-y-[20%] scale-x-[-1]',
        'bottom-left': 'bottom-0 left-0 -translate-x-[10%] translate-y-[10%] scale-y-[-1]',
        'bottom-right': 'bottom-0 right-0 translate-x-[10%] translate-y-[10%] scale-x-[-1] scale-y-[-1]',
        'top-edge': 'top-0 left-1/2 -translate-x-1/2 -translate-y-[30%] rotate-90',
        'bottom-edge': 'bottom-0 left-1/2 -translate-x-1/2 translate-y-[30%] -rotate-90',
        'center': 'top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2'
    };

    if (isStatic || reducedMotion) return <div aria-hidden="true" style={{ opacity }} className={`absolute h-32 w-32 pointer-events-none z-0 ${positionClasses[position]} ${className}`}>{artwork}</div>;

    return (
        <motion.div
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.9, rotate: -5 }}
            animate={{ 
                opacity: opacity, 
                scale: [1, 1.05, 1], 
                rotate: [0, 3, -1, 0],
                y: [0, -10, 0]
            }}
            transition={{ 
                opacity: { duration: 1.2, ease: "easeOut" },
                scale: { duration: 8, repeat: Infinity, ease: "easeInOut" },
                rotate: { duration: 12, repeat: Infinity, ease: "easeInOut" },
                y: { duration: 6, repeat: Infinity, ease: "easeInOut" }
            }}
            className={`absolute h-32 w-32 pointer-events-none z-0 overflow-visible sm:h-40 sm:w-40 md:h-56 md:w-56 ${positionClasses[position]} ${className}`}
        >
            {artwork}
        </motion.div>
    );
}
