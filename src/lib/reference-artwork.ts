import type { TemplateIllustrationAsset } from './template-illustrations';

/** Art direction only; saved template IDs and wedding content remain unchanged.
 * Existing collection paintings take precedence. Designs with decoration: none
 * deliberately have no entry. Related invitations share a cached illustration.
 */
export const REFERENCE_ARTWORK = {
    'reference-01': 'oliveRoses',
    'reference-02': 'sageGold',
    'reference-03': 'blushCoast',
    'reference-04': 'terracottaRoses',
    'reference-05': 'meadowFlowers',
    'reference-06': 'navyCompass',
    'reference-07': 'autumnDahlias',
    'reference-08': 'blueDaisies',
    'reference-09': 'westernWildflower',
    'reference-10': 'foliage',
    'reference-11': 'champagneSilk',
    'reference-13': 'magnolia',
    'reference-14': 'baroqueRoses',
    'reference-15': 'sageGold',
    'reference-16': 'foliage',
    'reference-17': 'pinkPeonies',
    'reference-19': 'eucalyptus',
    'reference-20': 'foliage',
    'reference-21': 'magnolia',
    'reference-22': 'eucalyptus',
    'reference-23': 'eucalyptus',
    'reference-24': 'eucalyptus',
    'reference-25': 'sageGold',
    'reference-26': 'forestFerns',
    'reference-27': 'oliveRoses',
    'reference-28': 'blueDaisies',
    'reference-29': 'bow',
    'reference-30': 'linework',
    'reference-32': 'foliage',
    'reference-33': 'eucalyptus',
    'reference-34': 'calla',
    'reference-36': 'pinkPeonies',
    'reference-37': 'oliveRoses',
    'reference-40': 'linework',
    'reference-42': 'burgundyRoses',
    'reference-44': 'seaGlass',
    'reference-47': 'sageGold',
    'reference-50': 'foliage',
    'reference-53': 'pinkPeonies',
    'reference-55': 'eucalyptus',
    'reference-56': 'seaGlass',
    'reference-58': 'oliveRoses',
    'reference-59': 'villa',
    'reference-60': 'forestFerns',
    'reference-61': 'oliveRoses',
    'reference-62': 'linenLace',
} as const satisfies Record<string, TemplateIllustrationAsset>;

export function getReferenceArtwork(style?: string): TemplateIllustrationAsset | undefined {
    return style && Object.hasOwn(REFERENCE_ARTWORK, style)
        ? REFERENCE_ARTWORK[style as keyof typeof REFERENCE_ARTWORK]
        : undefined;
}
