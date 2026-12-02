import type { CSSProperties } from 'react';

interface DecorativeArtworkProps {
    src: string;
    color: string;
    mode?: 'tint' | 'mask';
    className?: string;
}

/** Alpha masks keep the chosen motif color and never paint a rectangular backdrop. */
export default function DecorativeArtwork({ src, color, mode = 'tint', className = '' }: DecorativeArtworkProps) {
    const mask: CSSProperties = {
        backgroundColor: color,
        maskImage: `url("${src}")`,
        WebkitMaskImage: `url("${src}")`,
        maskSize: 'contain',
        WebkitMaskSize: 'contain',
        maskPosition: 'center',
        WebkitMaskPosition: 'center',
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
    };

    return (
        <span
            aria-hidden="true"
            data-decorative-artwork={mode}
            className={`pointer-events-none select-none relative isolate block ${className}`}
        >
            {mode === 'tint' && (
                // Keep painted shading and material detail underneath the motif tint.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={src} alt="" width={512} height={512} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-contain" />
            )}
            <span className="absolute inset-0" style={{ ...mask, ...(mode === 'tint' ? { mixBlendMode: 'color' } : {}) }} />
        </span>
    );
}
