'use client';

import { useState, type CSSProperties } from 'react';
import { safeAttireReference, type AttireArtworkSettings } from '@/lib/dress-code';
import { ATTIRE_COLOR_REGIONS } from '@/lib/attire-color-regions';

export type AttireIllustrationVariant = 'builder' | 'sponsors' | 'guests' | 'bridesmaids' | 'groomsmen';

type AttireIllustrationProps = {
    color?: string;
    suitColor?: string;
    variant?: AttireIllustrationVariant;
    className?: string;
    artwork?: AttireArtworkSettings;
    layout?: 'lineup' | 'portrait';
};

type AttireAssetSet = {
    base: string;
    dressMask?: string;
    suitMask?: string;
    defaultSuitColor?: string;
    width: number;
    height: number;
    aspectClass: string;
};

export const ATTIRE_ILLUSTRATION_ASSETS: Record<Exclude<AttireIllustrationVariant, 'builder'>, AttireAssetSet> = {
    sponsors: {
        base: '/templates/elements/attire/attire-sponsors-base-v2.webp',
        dressMask: '/templates/elements/attire/attire-sponsors-dress-mask-v2.webp',
        suitMask: '/templates/elements/attire/attire-sponsors-suit-mask-v2.webp',
        defaultSuitColor: '#2B3240',
        width: 630,
        height: 507,
        aspectClass: 'aspect-[2/1]',
    },
    guests: {
        base: '/templates/elements/attire/attire-guests-base-v3.webp',
        dressMask: '/templates/elements/attire/attire-guests-dress-mask-v3.webp',
        suitMask: '/templates/elements/attire/attire-guests-suit-mask-v3.webp',
        defaultSuitColor: '#3A4352',
        width: 960,
        height: 480,
        aspectClass: 'aspect-[2/1]',
    },
    bridesmaids: {
        base: '/templates/elements/attire/attire-bridesmaids-base-v3.webp',
        dressMask: '/templates/elements/attire/attire-bridesmaids-dress-mask-v3.webp',
        width: 960,
        height: 480,
        aspectClass: 'aspect-[2/1]',
    },
    groomsmen: {
        base: '/templates/elements/attire/attire-groomsmen-base-v1.webp',
        suitMask: '/templates/elements/attire/attire-groomsmen-suit-mask-v1.webp',
        defaultSuitColor: '#1D2330',
        width: 960,
        height: 480,
        aspectClass: 'aspect-[2/1]',
    },
};

export function getAttireAsset(variant: Exclude<AttireIllustrationVariant, 'builder'>, style = 'formal'): AttireAssetSet {
    if ((style !== 'filipino' && style !== 'modest') || (style === 'modest' && variant === 'groomsmen')) return ATTIRE_ILLUSTRATION_ASSETS[variant];
    const group = variant === 'sponsors' ? 'guests' : variant;
    const id = style === 'filipino' ? (group === 'bridesmaids' ? 'filipiniana' : group === 'groomsmen' ? 'barong' : 'filipino-guests') : group === 'bridesmaids' ? 'modest' : 'modest-guests';
    const base = `/templates/elements/attire/attire-${id}`;
    return { base: `${base}-base-v1.webp`, dressMask: group === 'groomsmen' ? undefined : `${base}-dress-mask-v1.webp`, suitMask: group === 'bridesmaids' ? undefined : `${base}-suit-mask-v1.webp`, defaultSuitColor: style === 'filipino' ? '#F1E7D1' : '#3A4352', width: 960, height: 480, aspectClass: 'aspect-[2/1]' };
}

function normalizeColor(color?: string, fallback = '#D16C78') {
    const value = color?.trim().replace('#', '') || '';
    return /^[0-9a-fA-F]{6}$/.test(value) ? `#${value}` : fallback;
}

function maskLayerStyle(maskSrc: string, fillColor: string): CSSProperties {
    const maskUrl = `url("${maskSrc}")`;
    return {
        backgroundColor: fillColor,
        maskImage: maskUrl,
        WebkitMaskImage: maskUrl,
        maskSize: 'contain',
        WebkitMaskSize: 'contain',
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
        maskPosition: 'center',
        WebkitMaskPosition: 'center',
        mixBlendMode: 'multiply',
    };
}

/**
 * Layered editorial fashion illustrations for wedding dress codes.
 * Uses transparent WebP base artwork + aligned dress/suit alpha masks so
 * couples' chosen dress and suit colors tint live while preserving fabric shading.
 */
export default function AttireIllustration({
    color,
    suitColor,
    variant = 'guests',
    className = '',
    artwork,
    layout = 'lineup',
}: AttireIllustrationProps) {
    const resolvedVariant = variant === 'builder' ? 'guests' : variant;
    const asset = getAttireAsset(resolvedVariant, artwork?.style);
    const dressTint = normalizeColor(color, '#D16C78');
    const suitTint = asset.suitMask
        ? normalizeColor(suitColor || (resolvedVariant === 'groomsmen' ? color : undefined), asset.defaultSuitColor || '#3A4352')
        : null;

    const reference = safeAttireReference(artwork?.referenceImage, true);
    const tintLayers = (kind: 'dress' | 'suit', mask: string, fallback: string) => {
        const colors = kind === 'dress' ? artwork?.dressColors : artwork?.suitColors;
        if (!colors?.length) return <span data-attire-tint={kind} className="pointer-events-none absolute inset-0 block opacity-90" style={maskLayerStyle(mask, fallback)} />;
        const regions = ATTIRE_COLOR_REGIONS[mask] || [0, 1];
        return regions.slice(0, -1).map((start, index) => <span key={index} data-attire-tint={kind} data-attire-person={index + 1} className="pointer-events-none absolute inset-0 block opacity-90" style={{ ...maskLayerStyle(mask, normalizeColor(colors[index], fallback)), clipPath: `inset(0 ${(1 - regions[index + 1]) * 100}% 0 ${start * 100}%)` }} />);
    };
    const layers = () => <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={asset.base} alt="" width={asset.width} height={asset.height} loading="lazy" decoding="async" className="pointer-events-none block h-full w-full object-contain" />
        {asset.dressMask && tintLayers('dress', asset.dressMask, dressTint)}
        {asset.suitMask && suitTint && tintLayers('suit', asset.suitMask, suitTint)}
    </>;
    return (
        <div className="min-w-0" data-attire-artwork-style={artwork?.style || 'formal'}>
            <div aria-hidden="true" data-attire-illustration={resolvedVariant} data-attire-layout={layout} className={`relative mx-auto ${layout === 'portrait' ? 'aspect-[3/4]' : asset.aspectClass} w-full isolate select-none ${className}`}>
                {layout === 'portrait' ? <div className="grid h-full grid-rows-2">
                    {/* Keep the six-person artwork and colour masks aligned in two rows of three. */}
                    {[0, 1].map(row => <div key={row} className="relative mx-auto aspect-square w-2/3 overflow-hidden">
                        <div className="absolute top-0 h-full w-[200%]" style={{ left: row === 0 ? 0 : '-100%' }}>{layers()}</div>
                    </div>)}
                </div> : layers()}
            </div>
            {reference && <AttireReference key={reference} src={reference} caption={artwork?.referenceCaption} />}
        </div>
    );
}

function AttireReference({ src, caption }: { src: string; caption?: string }) {
    const [failed, setFailed] = useState(false);
    return <figure className="mx-auto mt-4 w-full max-w-sm rounded-xl border border-current/10 p-3" data-attire-reference="true">
        {failed ? <p className="text-sm">Outfit reference is unavailable.</p> : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={src} alt={caption || 'Wedding outfit reference'} loading="lazy" decoding="async" width={600} height={600} onError={() => setFailed(true)} className="max-h-72 w-full rounded-lg object-contain" />
        )}
        <figcaption className="mt-2 text-center text-xs leading-5">{caption || 'Outfit inspiration'}</figcaption>
    </figure>;
}
