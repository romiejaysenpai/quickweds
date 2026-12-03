'use client';

import dynamic from 'next/dynamic';
import { MotionConfig } from 'framer-motion';
import { WeddingAccentProvider } from '@/components/wedding/SectionTemplateElement';
import type { CSSProperties, ComponentType } from 'react';

import type { TemplateProps, Wedding } from '@/types/wedding';
import { getBuilderTheme, getInvitationTheme } from '@/lib/invitation-theme';
import { getTemplateDesignFamily } from '@/lib/template-design';
import { getCanvaWeddingDesign, getCanvaWeddingPageStyle } from '@/lib/canva-wedding-designs';
import { getSofiaSandPageStyle, isSofiaSand } from '@/lib/sofia-sand';
import invitationStyles from './InvitationTheme.module.css';
import { getReferenceInvitation } from '@/lib/reference-invitations';
import { getTemplateVisualProfile } from '@/lib/theme-engine';
import { FONT_STYLE_OVERRIDES, getWeddingFontStyleVariables } from '@/components/WeddingFontProvider';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';

const ComposedTemplate = dynamic(() => import('./ComposedTemplate'));

const CollectionInvitationTemplate = dynamic(() => import('./CollectionInvitationTemplate'));

const ReferenceInvitationTemplate = dynamic(() => import('./ReferenceInvitationTemplate'));

const StationeryTemplate = dynamic(() => import('./StationeryTemplate'));

const PremiumTemplate = dynamic(() => import('./PremiumTemplate'));
const CanvaWeddingTemplate = dynamic(() => import('./CanvaWeddingTemplate'));
const SofiaSandTemplate = dynamic(() => import('./SofiaSandTemplate'));
const CinematicInvitationTemplate = dynamic(() => import('./CinematicInvitationRouter'));

export type TemplateId = keyof typeof TEMPLATE_COMPONENTS;
export type ThemeFontVars = Record<'--font-serif' | '--font-sans', string>;
export type WeddingPageStyle = CSSProperties & Record<`--${string}`, string> & ThemeFontVars;

export const TEMPLATE_COMPONENTS = {
    'love-letter': StationeryTemplate,
    'butter-blue': StationeryTemplate,
    'ribbon-romance': StationeryTemplate,
    classic: dynamic(() => import('./ClassicTemplate')),
    minimal: dynamic(() => import('./MinimalTemplate')),
    vintage: dynamic(() => import('./VintageTemplate')),
    editorial: dynamic(() => import('./EditorialTemplate')),
    royal: dynamic(() => import('./RoyalTemplate')),
    whimsical: dynamic(() => import('./WhimsicalTemplate')),
    urban: dynamic(() => import('./UrbanTemplate')),
    tropical: dynamic(() => import('./TropicalTemplate')),
    midnight: dynamic(() => import('./MidnightTemplate')),
    sakura: dynamic(() => import('./SakuraTemplate')),
    vogue: dynamic(() => import('./VogueTemplate')),
    rustic: dynamic(() => import('./RusticTemplate')),
    film: dynamic(() => import('./FilmTemplate')),
    glitch: dynamic(() => import('./GlitchTemplate')),
    garden: dynamic(() => import('./GardenTemplate')),
    romantic: dynamic(() => import('./RomanticTemplate')),
    luxury: dynamic(() => import('./LuxuryTemplate')),
    elopement: dynamic(() => import('./ElopementTemplate')),
    traditional: dynamic(() => import('./TraditionalTemplate')),
    timeline: dynamic(() => import('./TimelineTemplate')),
    rsvpfocus: dynamic(() => import('./RSVPFocusTemplate')),
    cinematic: dynamic(() => import('./CinematicTemplate')),
    elegance: dynamic(() => import('./EleganceTemplate')),
    artdeco: dynamic(() => import('./ArtDecoTemplate')),
    boho: dynamic(() => import('./BohoTemplate')),
    nordic: dynamic(() => import('./NordicTemplate')),
    celestial: dynamic(() => import('./CelestialTemplate')),
    riviera: dynamic(() => import('./RivieraTemplate')),
    'editorial-luxe': dynamic(() => import('./EditorialLuxeTemplate')),
    'editorial-romance': dynamic(() => import('./EditorialRomanceTemplate')),
    'envelope-wax-seal': dynamic(() => import('./EnvelopeWaxSealTemplate')),
    'pearl-coastal': dynamic(() => import('./PearlCoastalTemplate')),
    'watercolor-meadow': dynamic(() => import('./WatercolorMeadowTemplate')),
    'velure-editorial': dynamic(() => import('./VelureEditorialTemplate')),
    'torn-paper-terracotta': dynamic(() => import('./TornPaperTerracottaTemplate')),
    monochrome: dynamic(() => import('./MonochromeTemplate')),
    'botanical-arch': dynamic(() => import('./BotanicalArchTemplate')),
    'cinematic-vow': dynamic(() => import('./CinematicVowTemplate')),
    heirloom: PremiumTemplate,
    estate: PremiumTemplate,
    moonlit: PremiumTemplate,
    saffron: PremiumTemplate,
    'cinema-noir': PremiumTemplate,
    'modern-vow': PremiumTemplate,
    atelier: PremiumTemplate,
    wildflower: PremiumTemplate,
    regency: PremiumTemplate,
    lovescript: PremiumTemplate,
    'coastal-vow': PremiumTemplate,
    'orchid-noir': PremiumTemplate,
    papercut: PremiumTemplate,
    'marigold-house': PremiumTemplate,
    'the-weekend': PremiumTemplate,
    'winter-rose': PremiumTemplate,
    gallery: PremiumTemplate,
    'petal-note': PremiumTemplate,
    'sunset-ceremony': PremiumTemplate,
} satisfies Record<string, ComponentType<TemplateProps>>;

const TEMPLATE_ID_ALIASES: Record<string, TemplateId> = {
    minimalist: 'minimal',
    bohemian: 'boho',
    'art-deco': 'artdeco',
    'classic-noir': 'cinema-noir',
    autumn: 'rustic',
    coastal: 'coastal-vow',
    'modern-luxe': 'modern-vow',
};

const FONT_VARIABLES: Record<string, ThemeFontVars> = {
    Elegant: { '--font-serif': 'var(--font-playfair)', '--font-sans': 'var(--font-inter)' },
    Classic: { '--font-serif': 'var(--font-cinzel)', '--font-sans': 'var(--font-cormorant)' },
    Modern: { '--font-serif': 'var(--font-montserrat)', '--font-sans': 'var(--font-inter)' },
    Romantic: { '--font-serif': 'var(--font-script)', '--font-sans': 'var(--font-playfair)' },
    Traditional: { '--font-serif': 'var(--font-cormorant)', '--font-sans': 'var(--font-inter)' },
    Renaissance: { '--font-serif': 'var(--font-eb)', '--font-sans': 'var(--font-cormorant)' },
    Luxe: { '--font-serif': 'var(--font-bodoni)', '--font-sans': 'var(--font-inter)' },
    Poetic: { '--font-serif': 'var(--font-prata)', '--font-sans': 'var(--font-lora)' },
    Storyteller: { '--font-serif': 'var(--font-lora)', '--font-sans': 'var(--font-inter)' },
    Academic: { '--font-serif': 'var(--font-cardo)', '--font-sans': 'var(--font-eb)' },
    Editorial: { '--font-serif': 'var(--font-libre)', '--font-sans': 'var(--font-inter)' },
    Deco: { '--font-serif': 'var(--font-marcellus)', '--font-sans': 'var(--font-montserrat)' },
    Ancient: { '--font-serif': 'var(--font-forum)', '--font-sans': 'var(--font-cardo)' },
    Fairytale: { '--font-serif': 'var(--font-alice)', '--font-sans': 'var(--font-montserrat)' },
    Artistic: { '--font-serif': 'var(--font-spectral)', '--font-sans': 'var(--font-syne)' },
    Nature: { '--font-serif': 'var(--font-fauna)', '--font-sans': 'var(--font-lora)' },
    Chic: { '--font-serif': 'var(--font-tenor)', '--font-sans': 'var(--font-lora)' },
    Clean: { '--font-serif': 'var(--font-questrial)', '--font-sans': 'var(--font-inter)' },
    Bold: { '--font-serif': 'var(--font-syne)', '--font-sans': 'var(--font-inter)' },
    Calligraphy: { '--font-serif': 'var(--font-alex)', '--font-sans': 'var(--font-playfair)' },
    SoftScript: { '--font-serif': 'var(--font-allura)', '--font-sans': 'var(--font-eb)' },
    Whimsy: { '--font-serif': 'var(--font-arizonia)', '--font-sans': 'var(--font-inter)' },
    Handwritten: { '--font-serif': 'var(--font-dancing)', '--font-sans': 'var(--font-montserrat)' },
    Italian: { '--font-serif': 'var(--font-italianno)', '--font-sans': 'var(--font-cinzel)' },
    PremiumScript: { '--font-serif': 'var(--font-pinyon)', '--font-sans': 'var(--font-playfair)' },
    MinimalScript: { '--font-serif': 'var(--font-sacramento)', '--font-sans': 'var(--font-inter)' },
    Ornate: { '--font-serif': 'var(--font-tangerine)', '--font-sans': 'var(--font-cormorant)' },
    Paris: { '--font-serif': 'var(--font-parisienne)', '--font-sans': 'var(--font-montserrat)' },
    Abril: { '--font-serif': 'var(--font-abril)', '--font-sans': 'var(--font-inter)' },
    Upright: { '--font-serif': 'var(--font-cormorant-upright)', '--font-sans': 'var(--font-lora)' },
    Vintage: { '--font-serif': 'var(--font-old-standard)', '--font-sans': 'var(--font-eb-garamond)' },
    Josefin: { '--font-serif': 'var(--font-playfair)', '--font-sans': 'var(--font-josefin)' },
    Caslon: { '--font-serif': 'var(--font-caslon)', '--font-sans': 'var(--font-inter)' },
    Quattro: { '--font-serif': 'var(--font-quattrocento)', '--font-sans': 'var(--font-lora)' },
    Saint: { '--font-serif': 'var(--font-mrs-saint)', '--font-sans': 'var(--font-playfair)' },
    Monsieur: { '--font-serif': 'var(--font-monsieur)', '--font-sans': 'var(--font-eb-garamond)' },
    Handmade: { '--font-serif': 'var(--font-homemade)', '--font-sans': 'var(--font-inter)' },
    Mueller: { '--font-serif': 'var(--font-herr)', '--font-sans': 'var(--font-playfair)' },
    Lavish: { '--font-serif': 'var(--font-lavishly)', '--font-sans': 'var(--font-outfit)' },
    RoyalSC: { '--font-serif': 'var(--font-cormorant-sc)', '--font-sans': 'var(--font-montserrat)' },
    ModernGrotesk: { '--font-serif': 'var(--font-fraunces)', '--font-sans': 'var(--font-space)' },
    VogueEdit: { '--font-serif': 'var(--font-bodoni)', '--font-sans': 'var(--font-outfit)' },
    Estate: { '--font-serif': 'var(--font-fraunces)', '--font-sans': 'var(--font-inter)' },
};

const BACKGROUND_COLOR_MAP: Record<string, string> = {
    white: '#FFFFFF',
    cream: '#FFF8F4',
    satin: '#FDF5E6',
    paper: '#F4F1EA',
    minimal: '#F9F9F9',
    rose: '#FFF5F5',
    linen: '#FAF9F6',
};

export function normalizeTemplateId(template?: string): TemplateId {
    const normalized = (template || 'classic').toLowerCase();
    if (normalized in TEMPLATE_ID_ALIASES) {
        return TEMPLATE_ID_ALIASES[normalized];
    }
    return normalized in TEMPLATE_COMPONENTS ? normalized as TemplateId : 'classic';
}

export function getWeddingFontVariables(style?: string): ThemeFontVars {
    const key = style
        ? Object.keys(FONT_VARIABLES).find((k) => k.toLowerCase() === style.toLowerCase())
        : undefined;
    const baseVars = (key ? FONT_VARIABLES[key] : undefined) || FONT_VARIABLES.Elegant;
    const overrideKey = style
        ? Object.keys(FONT_STYLE_OVERRIDES).find((k) => k.toLowerCase() === style.toLowerCase())
        : undefined;
    const overrides = overrideKey ? FONT_STYLE_OVERRIDES[overrideKey] : undefined;
    return {
        ...baseVars,
        ...(overrides as Partial<ThemeFontVars>),
    };
}

export function getWeddingThemeAttributes(wedding: Wedding) {
    const theme = getInvitationTheme(wedding);
    return { className: `${invitationStyles.builder} ${theme ? invitationStyles.theme : ''}`,
        'data-invitation-theme': theme?.reference.layout,
        'data-invitation-style': theme?.reference.id,
        'data-invitation-decoration': theme?.reference.decoration,
        'data-builder-template': normalizeTemplateId(wedding.template),
        'data-design-family': getTemplateDesignFamily(normalizeTemplateId(wedding.template)),
        'data-special-template': getCanvaWeddingDesign(wedding)?.id || getCinematicInvitation(wedding)?.id,
        'data-builder-background': wedding.background_style,
        'data-builder-card': wedding.card_style || 'default',
        'data-builder-font': wedding.font_style,
        'data-builder-title-font': wedding.section_title_font_style };
}

export function getWeddingPageStyle(wedding: Wedding, options?: { includeGradient?: boolean }): WeddingPageStyle {
    const fontVars = getWeddingFontVariables(wedding.font_style);
    const fontStyleVars = getWeddingFontStyleVariables(wedding.font_style, wedding.logo_font);
    const backgroundKey = String((wedding as Wedding & { background_style?: string }).background_style || 'cream');
    const profileTemplate = wedding.template_style === 'luxury-planner' ? 'luxury-planner' : wedding.template;
    const visual = getTemplateVisualProfile(profileTemplate, wedding.motif_color);
    const hasLightBackgroundOverride = Boolean(wedding.background_style && BACKGROUND_COLOR_MAP[wedding.background_style]);
    const effectiveIsDark = visual.isDark && !hasLightBackgroundOverride;
    const backgroundColor = BACKGROUND_COLOR_MAP[wedding.background_style || ''] || (visual.isDark ? '#151315' : BACKGROUND_COLOR_MAP[backgroundKey] || '#FFF8F4');

    return {
        ...getBuilderTheme(wedding),
        ...fontVars,
        ...fontStyleVars,
        '--primary': wedding.motif_color || '#D16C78',
        '--color-primary': wedding.motif_color || '#D16C78',
        '--accent': '#D6B87C',
        '--color-accent': '#D6B87C',
        '--secondary': '#F2C1CC',
        '--color-secondary': '#F2C1CC',
        '--white': '#FFFFFF',
        '--color-white': '#FFFFFF',
        '--foreground': effectiveIsDark ? '#FFF8F0' : '#3A2A2D',
        '--color-foreground': effectiveIsDark ? '#FFF8F0' : '#3A2A2D',
        '--background': backgroundColor,
        '--color-background': backgroundColor,
        '--neutral': backgroundColor,
        '--color-neutral': backgroundColor,
        '--text-secondary': effectiveIsDark ? '#D8CFC8' : '#6B5E58',
        '--color-text-secondary': effectiveIsDark ? '#D8CFC8' : '#6B5E58',
        '--border': effectiveIsDark ? '#514748' : '#DED4CD',
        '--color-border': effectiveIsDark ? '#514748' : '#DED4CD',
        '--wedding-heading': effectiveIsDark ? '#FFF8F0' : '#352C2C',
        '--wedding-ink': effectiveIsDark ? '#F1EAE2' : '#463D3B',
        color: effectiveIsDark ? '#F1EAE2' : '#463D3B',
        colorScheme: effectiveIsDark ? 'dark' : 'light',
        backgroundColor,
        ...(options?.includeGradient && !effectiveIsDark && (!wedding.background_style || wedding.background_style === 'gradient')
            ? {
                backgroundImage: 'radial-gradient(circle at top, rgba(255,255,255,0.65), transparent 32%), linear-gradient(180deg, #fffaf6 0%, #fff5ef 52%, #f8ece7 100%)',
            }
            : {}),
        ...getInvitationTheme(wedding)?.vars,
        ...getSofiaSandPageStyle(wedding),
        ...getCanvaWeddingPageStyle(wedding),
    };
}

export function hasInlineMusicPlayer(wedding: Wedding): boolean {
    const cinematic = getCinematicInvitation(wedding);
    if (cinematic) return cinematic.renderer !== 'canva';
    const template = normalizeTemplateId(wedding.template);
    if (template !== 'envelope-wax-seal' && template !== 'velure-editorial') return false;
    const reference = getReferenceInvitation(wedding.template_style);
    if (reference?.templateId === template) return false;
    const hasPortrait = Boolean(wedding.hero_image?.trim() || wedding.couple_photo?.trim());
    const composition = wedding.template_style?.match(/(?:^|_)v([2-5])$/)?.[1] || (!hasPortrait ? '5' : undefined);
    return !composition;
}

export function renderWeddingTemplate(props: TemplateProps) {
    // Apply visibility once so every native and composed gallery obeys the builder.
    if (props.wedding.is_thank_you_mode && props.wedding.show_photos_in_thank_you_mode === false) props = { ...props, gallery: [] };
    const template = normalizeTemplateId(props.wedding.template);
    const Component = TEMPLATE_COMPONENTS[template];
    const reference = getReferenceInvitation(props.wedding.template_style);
    const isReference = reference?.templateId === template;
    const ReferenceComponent = reference && reference.reference >= 31 ? CollectionInvitationTemplate : ReferenceInvitationTemplate;
    const hasPortrait = Boolean(props.wedding.hero_image?.trim() || props.wedding.couple_photo?.trim());
    const hasStationeryFallback = ['love-letter', 'butter-blue', 'ribbon-romance'].includes(template);
    const composition = props.wedding.template_style?.match(/(?:^|_)v([2-5])$/)?.[1] || (!hasPortrait && !hasStationeryFallback ? '5' : undefined);
    const composed = Boolean(composition && (template !== 'classic' || !hasPortrait));
    return <MotionConfig reducedMotion="user"><WeddingAccentProvider accent={props.wedding.accent_style}><div className="wedding-template" data-template={template} data-template-style={props.wedding.template_style || 'default'}>
        {getCinematicInvitation(props.wedding) ? <CinematicInvitationTemplate key={props.wedding.template_style} {...props} /> : isSofiaSand(props.wedding) ? <SofiaSandTemplate {...props} /> : getCanvaWeddingDesign(props.wedding) ? <CanvaWeddingTemplate {...props} /> : isReference ? <ReferenceComponent {...props} /> : composed ? <ComposedTemplate {...props} composition={`v${composition}` as 'v2' | 'v3' | 'v4' | 'v5'} /> : <Component {...props} />}
    </div></WeddingAccentProvider></MotionConfig>;
}
