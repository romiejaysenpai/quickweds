import type { CSSProperties } from 'react';
import DecorativeArtwork from '@/components/DecorativeArtwork';
import { TEMPLATE_ILLUSTRATIONS, type TemplateIllustrationAsset } from '@/lib/template-illustrations';

interface TemplateIllustrationProps {
    asset: TemplateIllustrationAsset;
    className?: string;
    style?: CSSProperties;
    color?: string;
    mode?: 'natural' | 'tint' | 'mask';
}

/** Illustration only: names, initials, dates and interactive controls stay in HTML. */
export default function TemplateIllustration({ asset, className = '', style, color = 'currentColor', mode = 'natural' }: TemplateIllustrationProps) {
    const image = TEMPLATE_ILLUSTRATIONS[asset];
    return (
        <span
            aria-hidden="true"
            data-template-illustration={asset}
            className={`pointer-events-none select-none block shrink-0 ${className}`}
            style={{ aspectRatio: `${image.width} / ${image.height}`, ...style }}
        >
            {mode === 'natural' ? (
                // Pre-sized local WebP artwork is shared and cached across repeated ornaments.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image.src} alt="" width={image.width} height={image.height} loading="lazy" decoding="async" className="h-full w-full object-contain" />
            ) : <DecorativeArtwork src={image.src} mode={mode} color={color} className="h-full w-full" />}
        </span>
    );
}
