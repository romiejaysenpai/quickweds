'use client';

import { parseDecorationSettings, showDecorationAt } from '@/lib/decoration-settings';
import { createContext, useContext, type ReactNode } from 'react';
import {
    isLightBackgroundOverride,
    resolveTemplateElementTheme,
    type TemplateElementDividerVariant,
} from '@/lib/template-elements';
import DecorativeLayer from '@/components/DecorativeLayer';
import DecorativeArtwork from '@/components/DecorativeArtwork';
import { DIVIDER_ARTWORK, resolveDecorativeAccent } from '@/lib/decorative-assets';
import type { Wedding } from '@/types/wedding';
import { usesQuietSectionOrnaments } from '@/lib/template-design';

const AccentOverrideContext = createContext<string | undefined>(undefined);

export function WeddingAccentProvider({ accent, children }: { accent?: string; children: ReactNode }) {
    return <AccentOverrideContext.Provider value={accent}>{children}</AccentOverrideContext.Provider>;
}

const TemplateElementOverrideContext = createContext<string | undefined>(undefined);

/** Preserves the active template/sub-theme key inside wrappers like PremiumTemplate. */
export function TemplateElementProvider({
    template,
    children,
}: {
    template?: string;
    children: ReactNode;
}) {
    return (
        <TemplateElementOverrideContext.Provider value={template}>
            {children}
        </TemplateElementOverrideContext.Provider>
    );
}

export type SectionElementPlacement =
    | 'corner-top-right'
    | 'corner-bottom-left'
    | 'header-crest'
    | 'card-seal'
    | 'divider';

interface SectionTemplateElementProps {
    wedding?: Partial<Pick<Wedding, 'template' | 'template_style' | 'background_style' | 'motif_color' | 'accent_style'>>;
    template?: string;
    templateStyle?: string;
    motifColor?: string;
    isDark?: boolean;
    placement: SectionElementPlacement;
    className?: string;
}

function DividerOrnament({
    variant,
    color,
}: {
    variant: TemplateElementDividerVariant;
    color: string;
}) {
    // Hairline geometry stays CSS; the illustrated variants use transparent artwork.
    if (variant === 'clean-rule') {
        return <span aria-hidden="true" className="block h-1.5 w-1.5 shrink-0 rotate-45 border" style={{ borderColor: color }} />;
    }
    return (
        <DecorativeArtwork
            src={DIVIDER_ARTWORK[variant]}
            color={color}
            mode="mask"
            className="h-7 w-10 shrink-0"
        />
    );
}

/**
 * Renders template-matched illustrations and image-based dividers inside page
 * sections while keeping dark/light blending safe and layout pointer-transparent.
 */
function SectionTemplateElementContent({
    wedding,
    template,
    templateStyle,
    motifColor,
    isDark = false,
    placement,
    className = '',
}: SectionTemplateElementProps) {
    const savedAccent = useContext(AccentOverrideContext) ?? wedding?.accent_style;
    const settings = parseDecorationSettings(savedAccent);
    const accent = settings.accent;
    const accentLabel = savedAccent && !savedAccent.trim().startsWith('{') ? savedAccent : accent;
    const contextTemplate = useContext(TemplateElementOverrideContext);
    const effectiveTemplate = contextTemplate || template || wedding?.template || 'classic';
    const effectiveStyle = templateStyle ?? wedding?.template_style;
    const effectiveDark = Boolean(isDark && !isLightBackgroundOverride(wedding?.background_style));
    const ornamentStyle = { ...(settings.size !== 100 ? { scale: settings.size / 100 } : {}), ...(settings.opacity !== 100 ? { filter: `opacity(${settings.opacity}%)${effectiveDark ? ' brightness(1.1)' : ''}` } : {}) };
    const color = motifColor || wedding?.motif_color || '#D16C78';
    const theme = resolveTemplateElementTheme(effectiveTemplate, effectiveStyle);
    const decorationSource = accent === 'none' && settings.size === 100 && settings.opacity === 100 && settings.placement === 'template' ? 'template' : 'custom';

    if (!showDecorationAt(settings, placement)) return null;
    const customAccent = resolveDecorativeAccent(accent);
    if (customAccent) {
        const positions = {
            'header-crest': 'relative mx-auto h-14 w-14',
            'card-seal': 'absolute right-3 top-3 h-14 w-14 opacity-30',
            'corner-top-right': 'absolute right-0 top-0 h-20 w-20 sm:h-28 sm:w-28 opacity-25',
            'corner-bottom-left': 'absolute bottom-0 left-0 h-20 w-20 sm:h-28 sm:w-28 opacity-25',
            divider: 'relative h-8 w-8',
        };
        const ornament = <span style={ornamentStyle} data-decoration-source="custom" data-section-ornament={placement} className={`block pointer-events-none select-none ${positions[placement]} ${placement === 'divider' ? '' : className}`} aria-hidden="true" data-section-accent={accentLabel}>
            <DecorativeLayer type={customAccent} color={color} position="center" static className="!h-full !w-full" />
        </span>;
        return placement === 'divider' ? <div aria-hidden="true" className={`flex items-center justify-center gap-3 pointer-events-none ${className}`}>
            <span className="h-px w-12 opacity-40" style={{ background: color }} />{ornament}<span className="h-px w-12 opacity-40" style={{ background: color }} />
        </div> : ornament;
    }

    if (placement === 'divider') {
        return (
            <div
                aria-hidden="true"
                style={ornamentStyle}
                data-section-ornament={placement}
                data-decoration-source={decorationSource}
                className={`pointer-events-none select-none flex items-center justify-center gap-3 ${className}`}
            >
                <span className="h-px w-10 sm:w-14 opacity-45" style={{ backgroundColor: color }} />
                <DividerOrnament variant={decorationSource === 'template' && usesQuietSectionOrnaments(effectiveTemplate) ? 'clean-rule' : theme.dividerVariant} color={color} />
                <span className="h-px w-10 sm:w-14 opacity-45" style={{ backgroundColor: color }} />
            </div>
        );
    }

    const blendClass = effectiveDark
        ? 'opacity-[0.22] brightness-110'
        : 'opacity-[0.26] mix-blend-multiply';

    if (placement === 'header-crest') {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={theme.assetSrc}
                style={ornamentStyle}
                data-section-ornament={placement}
                data-decoration-source={decorationSource}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className={`pointer-events-none select-none mx-auto h-12 w-12 object-contain sm:h-14 sm:w-14 ${
                    effectiveDark ? 'opacity-80 brightness-110' : 'opacity-85 mix-blend-multiply'
                } ${className}`}
            />
        );
    }

    if (placement === 'card-seal') {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={theme.assetSrc}
                style={ornamentStyle}
                data-section-ornament={placement}
                data-decoration-source={decorationSource}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className={`pointer-events-none select-none absolute right-3 top-3 z-0 h-14 w-14 rotate-6 object-contain sm:right-4 sm:top-4 sm:h-16 sm:w-16 ${
                    effectiveDark ? 'opacity-[0.28] brightness-110' : 'opacity-[0.36] mix-blend-multiply'
                } ${className}`}
            />
        );
    }

    if (placement === 'corner-bottom-left') {
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={theme.assetSrc}
                style={ornamentStyle}
                data-section-ornament={placement}
                data-decoration-source={decorationSource}
                alt=""
                aria-hidden="true"
                loading="lazy"
                decoding="async"
                className={`pointer-events-none select-none absolute -bottom-3 -left-3 z-0 h-20 w-20 object-contain sm:-bottom-4 sm:-left-4 sm:h-28 sm:w-28 ${blendClass} ${className}`}
            />
        );
    }

    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={theme.assetSrc}
            style={ornamentStyle}
            data-section-ornament={placement}
            data-decoration-source={decorationSource}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className={`pointer-events-none select-none absolute -right-3 -top-3 z-0 h-20 w-20 object-contain sm:-right-4 sm:-top-4 sm:h-28 sm:w-28 ${blendClass} ${className}`}
        />
    );
}


export function SectionTemplateElement(props: SectionTemplateElementProps) {
    const settings = parseDecorationSettings(useContext(AccentOverrideContext) ?? props.wedding?.accent_style);
    const isCorner = props.placement === 'corner-top-right' || props.placement === 'corner-bottom-left';
    if (isCorner && settings.placement === 'top-right') return <SectionTemplateElementContent {...props} placement="corner-top-right" />;
    if (isCorner && settings.placement === 'bottom-left') return <SectionTemplateElementContent {...props} placement="corner-bottom-left" />;
    if (isCorner && settings.placement === 'both-corners') return <><SectionTemplateElementContent {...props} placement="corner-top-right" /><SectionTemplateElementContent {...props} placement="corner-bottom-left" /></>;
    return <SectionTemplateElementContent {...props} />;
}
