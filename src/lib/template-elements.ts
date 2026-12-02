import { resolveTemplateFamily } from '@/lib/theme-engine';

export const TEMPLATE_ELEMENT_PATHS = {
    // Original 11 core elements (kept 1-to-1 with their flagship templates)
    waxSeal: '/templates/elements/element-wax-seal.webp',
    coastalShells: '/templates/elements/element-coastal-shells.webp',
    meadowWreath: '/templates/elements/element-meadow-wreath.webp',
    terracottaFlorals: '/templates/elements/element-terracotta-florals.webp',
    ribbonVelvet: '/templates/elements/element-ribbon-velvet.webp',
    sakuraBranch: '/templates/elements/element-sakura-branch.webp',
    tropicalMonstera: '/templates/elements/element-tropical-monstera.webp',
    celestialAstrolabe: '/templates/elements/element-celestial-astrolabe.webp',
    decoCrest: '/templates/elements/element-deco-crest.webp',
    nordicPine: '/templates/elements/element-nordic-pine.webp',
    vintageCameo: '/templates/elements/element-vintage-cameo.webp',
    paperDeckle: '/templates/elements/texture-paper-deckle.webp',

    // Dedicated theme-aligned assets (unique per template family)
    butterBlueDaisies: '/templates/elements/references/blue-daisies-v1.webp',
    loveLetterBow: '/templates/elements/heroes/silk-bow-v1.webp',
    classicMagnolia: '/templates/elements/references/white-magnolia-v1.webp',
    gardenMeadow: '/templates/elements/references/meadow-flowers-v1.webp',
    botanicalEucalyptus: '/templates/elements/references/sage-eucalyptus-v1.webp',
    bohoPampas: '/templates/elements/accents/pampas-v1.webp',
    rusticDahlias: '/templates/elements/references/autumn-dahlias-v1.webp',
    romanticPeonies: '/templates/elements/references/pink-peonies-v1.webp',
    eleganceCalla: '/templates/elements/heroes/calla-lily-v1.webp',
    editorialRomanceRoses: '/templates/elements/references/olive-roses-v1.webp',
    heirloomBaroque: '/templates/elements/references/baroque-roses-v1.webp',
    estateVilla: '/templates/elements/heroes/villa-engraving-v1.webp',
    rivieraSeaGlass: '/templates/elements/references/sea-glass-v1.webp',
    coastalVowBlush: '/templates/elements/references/blush-coast-v1.webp',
    traditionalPavilion: '/templates/elements/heroes/pavilion-engraving-v1.webp',
    elopementFerns: '/templates/elements/references/forest-ferns-v1.webp',
    whimsicalSongbird: '/templates/elements/heroes/songbird-engraving-v1.webp',
    petalNoteBlush: '/templates/elements/accents/petals-v1.webp',
    lovescriptLace: '/templates/elements/references/linen-lace-v1.webp',
    weekendLights: '/templates/elements/heroes/string-lights-v1.webp',
    sunsetSun: '/templates/elements/heroes/sun-engraving-v1.webp',

    // Editorial, fashion, luxury & heritage distinct assets
    editorialEucalyptus: '/templates/elements/accents/eucalyptus-v1.webp',
    editorialLuxeSageGold: '/templates/elements/references/sage-gold-v1.webp',
    velureOlive: '/templates/elements/accents/olive-v1.webp',
    vogueRibbon: '/templates/elements/accents/ribbon-v1.webp',
    atelierEngraving: '/templates/elements/heroes/botanical-engraving-v1.webp',
    luxuryDeco: '/templates/elements/accents/deco-v1.webp',
    regencyGoldArch: '/templates/elements/accents/gold-arch-v1.webp',
    rsvpSwallows: '/templates/elements/heroes/swallows-v1.webp',

    // Newly generated bespoke theme illustrations (dark, cinema, modern, heritage)
    midnightCrescent: '/templates/elements/themes/midnight-crescent-v1.webp',
    moonlitMoth: '/templates/elements/themes/moonlit-moth-v1.webp',
    filmReel: '/templates/elements/themes/film-reel-v1.webp',
    cinematicSpotlight: '/templates/elements/themes/cinematic-spotlight-v1.webp',
    cinematicVowRings: '/templates/elements/themes/cinematic-vow-rings-v1.webp',
    cinemaNoirRose: '/templates/elements/themes/cinema-noir-rose-v1.webp',
    orchidNoir: '/templates/elements/themes/orchid-noir-v1.webp',
    winterRose: '/templates/elements/themes/winter-rose-v1.webp',
    minimalMonoline: '/templates/elements/themes/minimal-monoline-v1.webp',
    monochromeInk: '/templates/elements/themes/monochrome-ink-v1.webp',
    modernVowArch: '/templates/elements/themes/modern-vow-arch-v1.webp',
    urbanSkyline: '/templates/elements/themes/urban-skyline-v2.webp',
    glitchPrism: '/templates/elements/themes/glitch-prism-v2.webp',
    royalCrown: '/templates/elements/themes/royal-crown-v2.webp',
    saffronMandala: '/templates/elements/themes/saffron-mandala-v2.webp',
    marigoldGarland: '/templates/elements/themes/marigold-garland-v1.webp',
    wildflowerCluster: '/templates/elements/themes/wildflower-cluster-v1.webp',
    papercutBotanical: '/templates/elements/themes/papercut-botanical-v2.webp',
    timelineHourglass: '/templates/elements/themes/timeline-hourglass-v2.webp',
    galleryFrame: '/templates/elements/themes/gallery-frame-v2.webp',
} as const;

export type TemplateElementAssetKey = Exclude<keyof typeof TEMPLATE_ELEMENT_PATHS, 'paperDeckle'>;

export type TemplateElementDividerVariant =
    | 'floral'
    | 'botanical'
    | 'coastal'
    | 'crest'
    | 'stars'
    | 'nordic'
    | 'clean-rule';

export interface TemplateElementTheme {
    assetKey: TemplateElementAssetKey;
    assetSrc: string;
    dividerVariant: TemplateElementDividerVariant;
    paperSurface: boolean;
}

const LIGHT_PAPER_BACKGROUNDS = new Set([
    'white',
    'cream',
    'satin',
    'paper',
    'minimal',
    'rose',
    'linen',
]);

export function isLightBackgroundOverride(backgroundStyle?: string | null): boolean {
    return LIGHT_PAPER_BACKGROUNDS.has((backgroundStyle || '').toLowerCase().trim());
}

/**
 * 1-to-1 theme-aligned mapping for all 60 template families.
 * Every template family has its own unique assetKey, dividerVariant, and surface mode.
 */
const DIRECT_TEMPLATE_ELEMENT_MAP: Record<
    string,
    { assetKey: TemplateElementAssetKey; dividerVariant: TemplateElementDividerVariant; paperSurface: boolean }
> = {
    // Blossom & Nocturnal Florals
    sakura: { assetKey: 'sakuraBranch', dividerVariant: 'floral', paperSurface: true },
    'petal-note': { assetKey: 'petalNoteBlush', dividerVariant: 'floral', paperSurface: true },
    'orchid-noir': { assetKey: 'orchidNoir', dividerVariant: 'floral', paperSurface: false },
    'winter-rose': { assetKey: 'winterRose', dividerVariant: 'floral', paperSurface: false },

    // Tropical & Sunlit Stationery
    tropical: { assetKey: 'tropicalMonstera', dividerVariant: 'botanical', paperSurface: true },
    'butter-blue': { assetKey: 'butterBlueDaisies', dividerVariant: 'floral', paperSurface: true },
    'love-letter': { assetKey: 'loveLetterBow', dividerVariant: 'floral', paperSurface: true },

    // Coastal & Destination
    riviera: { assetKey: 'rivieraSeaGlass', dividerVariant: 'coastal', paperSurface: true },
    'pearl-coastal': { assetKey: 'coastalShells', dividerVariant: 'coastal', paperSurface: true },
    'coastal-vow': { assetKey: 'coastalVowBlush', dividerVariant: 'coastal', paperSurface: true },
    'the-weekend': { assetKey: 'weekendLights', dividerVariant: 'botanical', paperSurface: true },

    // Terracotta, Boho, Wildflower & Warm Heritage
    boho: { assetKey: 'bohoPampas', dividerVariant: 'botanical', paperSurface: true },
    rustic: { assetKey: 'rusticDahlias', dividerVariant: 'botanical', paperSurface: true },
    'torn-paper-terracotta': { assetKey: 'terracottaFlorals', dividerVariant: 'botanical', paperSurface: true },
    wildflower: { assetKey: 'wildflowerCluster', dividerVariant: 'floral', paperSurface: true },
    saffron: { assetKey: 'saffronMandala', dividerVariant: 'crest', paperSurface: true },
    'marigold-house': { assetKey: 'marigoldGarland', dividerVariant: 'floral', paperSurface: true },
    'sunset-ceremony': { assetKey: 'sunsetSun', dividerVariant: 'botanical', paperSurface: true },

    // Meadow & Conservatory Botanicals
    garden: { assetKey: 'gardenMeadow', dividerVariant: 'botanical', paperSurface: true },
    'botanical-arch': { assetKey: 'botanicalEucalyptus', dividerVariant: 'botanical', paperSurface: true },
    'watercolor-meadow': { assetKey: 'meadowWreath', dividerVariant: 'botanical', paperSurface: true },
    heirloom: { assetKey: 'heirloomBaroque', dividerVariant: 'floral', paperSurface: true },
    whimsical: { assetKey: 'whimsicalSongbird', dividerVariant: 'floral', paperSurface: true },

    // Ceremonial Classic & Estate
    'envelope-wax-seal': { assetKey: 'waxSeal', dividerVariant: 'floral', paperSurface: true },
    traditional: { assetKey: 'traditionalPavilion', dividerVariant: 'crest', paperSurface: true },
    estate: { assetKey: 'estateVilla', dividerVariant: 'crest', paperSurface: true },
    classic: { assetKey: 'classicMagnolia', dividerVariant: 'floral', paperSurface: true },

    // Art Deco, Royal & Luxury
    artdeco: { assetKey: 'decoCrest', dividerVariant: 'crest', paperSurface: false },
    royal: { assetKey: 'royalCrown', dividerVariant: 'crest', paperSurface: false },
    regency: { assetKey: 'regencyGoldArch', dividerVariant: 'crest', paperSurface: false },
    luxury: { assetKey: 'luxuryDeco', dividerVariant: 'crest', paperSurface: false },

    // Nordic, Forest, Minimal, Architectural & Cyber
    nordic: { assetKey: 'nordicPine', dividerVariant: 'nordic', paperSurface: true },
    elopement: { assetKey: 'elopementFerns', dividerVariant: 'nordic', paperSurface: true },
    minimal: { assetKey: 'minimalMonoline', dividerVariant: 'clean-rule', paperSurface: false },
    'modern-vow': { assetKey: 'modernVowArch', dividerVariant: 'clean-rule', paperSurface: true },
    monochrome: { assetKey: 'monochromeInk', dividerVariant: 'clean-rule', paperSurface: false },
    urban: { assetKey: 'urbanSkyline', dividerVariant: 'clean-rule', paperSurface: false },
    glitch: { assetKey: 'glitchPrism', dividerVariant: 'clean-rule', paperSurface: false },

    // Vintage, Papercut, Timeline & RSVP
    vintage: { assetKey: 'vintageCameo', dividerVariant: 'floral', paperSurface: true },
    timeline: { assetKey: 'timelineHourglass', dividerVariant: 'clean-rule', paperSurface: false },
    papercut: { assetKey: 'papercutBotanical', dividerVariant: 'botanical', paperSurface: true },
    rsvpfocus: { assetKey: 'rsvpSwallows', dividerVariant: 'clean-rule', paperSurface: false },

    // Celestial, Night & Cinema
    celestial: { assetKey: 'celestialAstrolabe', dividerVariant: 'stars', paperSurface: false },
    midnight: { assetKey: 'midnightCrescent', dividerVariant: 'stars', paperSurface: false },
    moonlit: { assetKey: 'moonlitMoth', dividerVariant: 'stars', paperSurface: false },
    cinematic: { assetKey: 'cinematicSpotlight', dividerVariant: 'clean-rule', paperSurface: false },
    'cinematic-vow': { assetKey: 'cinematicVowRings', dividerVariant: 'clean-rule', paperSurface: false },
    'cinema-noir': { assetKey: 'cinemaNoirRose', dividerVariant: 'clean-rule', paperSurface: false },
    film: { assetKey: 'filmReel', dividerVariant: 'clean-rule', paperSurface: false },

    // Romance, Couture & Editorial
    romantic: { assetKey: 'romanticPeonies', dividerVariant: 'floral', paperSurface: true },
    'ribbon-romance': { assetKey: 'ribbonVelvet', dividerVariant: 'floral', paperSurface: true },
    elegance: { assetKey: 'eleganceCalla', dividerVariant: 'floral', paperSurface: true },
    editorial: { assetKey: 'editorialEucalyptus', dividerVariant: 'clean-rule', paperSurface: false },
    'editorial-luxe': { assetKey: 'editorialLuxeSageGold', dividerVariant: 'clean-rule', paperSurface: false },
    'editorial-romance': { assetKey: 'editorialRomanceRoses', dividerVariant: 'floral', paperSurface: true },
    'velure-editorial': { assetKey: 'velureOlive', dividerVariant: 'crest', paperSurface: true },
    atelier: { assetKey: 'atelierEngraving', dividerVariant: 'clean-rule', paperSurface: false },
    lovescript: { assetKey: 'lovescriptLace', dividerVariant: 'floral', paperSurface: true },
    vogue: { assetKey: 'vogueRibbon', dividerVariant: 'clean-rule', paperSurface: false },
    gallery: { assetKey: 'galleryFrame', dividerVariant: 'clean-rule', paperSurface: false },
};

const STYLE_VARIANT_ASSET_OVERRIDES: Record<
    string,
    { assetKey: TemplateElementAssetKey; dividerVariant: TemplateElementDividerVariant; paperSurface: boolean }
> = {
    'luxury-planner': { assetKey: 'decoCrest', dividerVariant: 'crest', paperSurface: true },
    'editorial-photo': { assetKey: 'ribbonVelvet', dividerVariant: 'clean-rule', paperSurface: false },
    'romantic-estate': { assetKey: 'meadowWreath', dividerVariant: 'floral', paperSurface: true },
};

export function resolveTemplateElementTheme(
    template?: string | null,
    templateStyle?: string | null
): TemplateElementTheme {
    const normalizedStyle = (templateStyle || '').toLowerCase().trim();
    if (normalizedStyle && STYLE_VARIANT_ASSET_OVERRIDES[normalizedStyle]) {
        const match = STYLE_VARIANT_ASSET_OVERRIDES[normalizedStyle];
        return {
            ...match,
            assetSrc: TEMPLATE_ELEMENT_PATHS[match.assetKey],
        };
    }

    const normalizedTemplate = (template || 'classic').toLowerCase().trim();
    const direct =
        DIRECT_TEMPLATE_ELEMENT_MAP[normalizedTemplate] ||
        DIRECT_TEMPLATE_ELEMENT_MAP[resolveTemplateFamily(normalizedTemplate)] ||
        DIRECT_TEMPLATE_ELEMENT_MAP.classic;

    return {
        ...direct,
        assetSrc: TEMPLATE_ELEMENT_PATHS[direct.assetKey],
    };
}
