/** Section presentation follows the saved template, including premium wrappers. */
export const TEMPLATE_DESIGN_FAMILIES = {
    'love-letter': 'letter', 'envelope-wax-seal': 'letter', lovescript: 'letter', papercut: 'letter', 'petal-note': 'letter',
    'ribbon-romance': 'ribbon', romantic: 'ribbon', 'editorial-romance': 'ribbon', elegance: 'ribbon',
    garden: 'botanical', 'botanical-arch': 'botanical', 'watercolor-meadow': 'botanical', wildflower: 'botanical', whimsical: 'botanical',
    'butter-blue': 'floral', sakura: 'floral', 'winter-rose': 'floral',
    'pearl-coastal': 'coastal', riviera: 'coastal', 'coastal-vow': 'coastal', tropical: 'coastal', 'the-weekend': 'coastal',
    boho: 'organic', rustic: 'organic', 'torn-paper-terracotta': 'organic', 'sunset-ceremony': 'organic',
    classic: 'engraved', traditional: 'engraved', vintage: 'engraved', heirloom: 'engraved', estate: 'engraved',
    royal: 'gilded', regency: 'gilded', artdeco: 'gilded', luxury: 'gilded',
    editorial: 'editorial', 'editorial-luxe': 'editorial', 'velure-editorial': 'editorial', vogue: 'editorial', atelier: 'editorial',
    minimal: 'minimal', monochrome: 'minimal', 'modern-vow': 'minimal', gallery: 'minimal',
    film: 'cinema', cinematic: 'cinema', 'cinematic-vow': 'cinema', 'cinema-noir': 'cinema',
    midnight: 'nocturne', celestial: 'nocturne', moonlit: 'nocturne', 'orchid-noir': 'nocturne',
    nordic: 'landscape', elopement: 'landscape',
    saffron: 'ceremonial', 'marigold-house': 'ceremonial',
    urban: 'architectural', glitch: 'architectural',
    timeline: 'functional', rsvpfocus: 'functional',
} as const;

export type TemplateDesignFamily = typeof TEMPLATE_DESIGN_FAMILIES[keyof typeof TEMPLATE_DESIGN_FAMILIES];

export function getTemplateDesignFamily(template?: string): TemplateDesignFamily {
    return TEMPLATE_DESIGN_FAMILIES[(template || 'classic').toLowerCase() as keyof typeof TEMPLATE_DESIGN_FAMILIES] || 'engraved';
}

export function usesQuietSectionOrnaments(template?: string) {
    return ['editorial', 'minimal', 'landscape', 'architectural', 'functional'].includes(getTemplateDesignFamily(template));
}
