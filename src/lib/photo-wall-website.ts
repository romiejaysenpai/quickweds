import 'server-only';
import { getCanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import { colorLuminance, getBuilderTheme } from '@/lib/invitation-theme';
import { getReferenceInvitation } from '@/lib/reference-invitations';
import { TEMPLATE_LOOKUP } from '@/lib/template-catalog';
import { resolveTemplateElementTheme } from '@/lib/template-elements';
import type { Wedding } from '@/types/wedding';
import type { WallWebsite } from '@/lib/photo-wall';

const hex = (value: unknown) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
const slug = (value: unknown) => typeof value === 'string' && /^[a-z\d-][a-z\d_-]{0,99}$/i.test(value)
    && !Object.hasOwn(Object.prototype, value.toLowerCase()) ? value : '';

function contrast(a: string, b: string) {
    const x = colorLuminance(a), y = colorLuminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

// Use the builder's own palette and template artwork. The projection never
// accepts user-provided CSS, image URLs or the wedding record itself.
export function resolveWallWebsite(input: Partial<Wedding> | null): WallWebsite | null {
    if (!input || !slug(input.template)) return null;
    const template = slug(input.template);
    const template_style = slug(input.template_style);
    const meta = Object.hasOwn(TEMPLATE_LOOKUP, template) ? TEMPLATE_LOOKUP[template] : undefined;
    const source = { template, template_style };
    const special = getCanvaWeddingDesign(source) || getCinematicInvitation(source);
    const reference = getReferenceInvitation(template_style);
    const style = special || (reference?.templateId === template ? reference : undefined);
    const motif = typeof input.motif_color === 'string' && /^#([a-f\d]{3}|[a-f\d]{6})$/i.test(input.motif_color)
        ? input.motif_color : style?.accent || meta?.accent || '#D16C78';
    const wedding = {
        ...source, motif_color: motif,
        font_style: slug(input.font_style) || style?.fontStyle || 'Elegant',
        section_title_font_style: slug(input.section_title_font_style) || style?.titleFontStyle || 'default',
        background_style: slug(input.background_style),
    };
    const theme = getBuilderTheme(wedding as Wedding);
    const paper = special && (!wedding.background_style || wedding.background_style === 'default') && hex(special.paper)
        ? special.paper : theme['--builder-paper'];
    const base = hex(paper) ? paper : '#fff8f4';
    const ink = contrast(base, theme['--builder-ink']) >= 4.5 ? theme['--builder-ink']
        : colorLuminance(base) < 0.18 ? '#ffffff' : '#111111';
    const accent = theme['--builder-link'];
    const ornament = resolveTemplateElementTheme(template, template_style).assetSrc;
    return {
        name: style?.name || meta?.name || 'Wedding website',
        paper: base, ink, motif: theme['--builder-motif'],
        accent: contrast(base, accent) >= 4.5 ? accent : ink,
        font: wedding.font_style,
        titleFont: theme['--builder-title-font'],
        ornament: ornament?.startsWith('/templates/elements/') ? ornament : undefined,
    };
}
