/** Small, transparent derivatives; version filenames when replacing cached artwork. */
const accentPath = (name: string) => `/templates/elements/accents/${name}-v1.webp`;

export const DECORATIVE_ACCENT_ASSETS = {
    olive: { src: accentPath('olive'), mode: 'tint' },
    eucalyptus: { src: accentPath('eucalyptus'), mode: 'tint' },
    pampas: { src: accentPath('pampas'), mode: 'tint' },
    pearls: { src: accentPath('pearls'), mode: 'tint' },
    coastal: { src: accentPath('coastal'), mode: 'tint' },
    deco: { src: accentPath('deco'), mode: 'mask' },
    ribbon: { src: accentPath('ribbon'), mode: 'tint' },
    monstera: { src: accentPath('monstera'), mode: 'tint' },
    sakura: { src: accentPath('sakura'), mode: 'tint' },
    'gold-arch': { src: accentPath('gold-arch'), mode: 'mask' },
    sparkles: { src: accentPath('sparkles'), mode: 'mask' },
    petals: { src: accentPath('petals'), mode: 'tint' },
    dots: { src: accentPath('dots'), mode: 'mask' },
} as const;

export type DecorativeAccent = keyof typeof DECORATIVE_ACCENT_ASSETS;

// Retain the accent values saved by older builder versions.
const LEGACY_ACCENTS: Record<string, DecorativeAccent> = {
    floral: 'sakura',
    boho: 'pampas',
    tropical: 'monstera',
    minimal: 'gold-arch',
};

export function resolveDecorativeAccent(type?: string): DecorativeAccent | undefined {
    if (!type) return undefined;
    if (Object.hasOwn(DECORATIVE_ACCENT_ASSETS, type)) return type as DecorativeAccent;
    return Object.hasOwn(LEGACY_ACCENTS, type) ? LEGACY_ACCENTS[type] : undefined;
}

export const DIVIDER_ARTWORK = {
    floral: accentPath('divider-floral'),
    botanical: accentPath('divider-botanical'),
    coastal: accentPath('divider-coastal'),
    crest: accentPath('divider-crest'),
    stars: accentPath('divider-stars'),
    nordic: accentPath('divider-nordic'),
} as const;
