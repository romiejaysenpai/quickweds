import { getCanvaWeddingDesign } from './canva-wedding-designs';
import { getCinematicInvitation } from './cinematic-invitations';

export type TemplateSelection = {
    template?: string | null;
    template_style?: string | null;
};

/**
 * Canva-style and Cinematic templates are free to build and preview,
 * and require Pro (Account Pro, per-wedding Pro, or grandfathered existing site) to publish.
 */
export function getProPublishTemplateLabel(selection: TemplateSelection): 'Cinematic' | 'Canva-style' | null {
    const normalized = {
        template: selection.template || 'classic',
        template_style: selection.template_style || undefined,
    };
    if (getCinematicInvitation(normalized)) return 'Cinematic';
    if (getCanvaWeddingDesign(normalized)) return 'Canva-style';
    return null;
}

export function isProPublishTemplate(selection: TemplateSelection): boolean {
    return getProPublishTemplateLabel(selection) !== null;
}

export function canPublishWeddingTemplate(input: TemplateSelection & {
    isAdmin?: boolean;
    accountIsPro?: boolean;
    weddingIsPro?: boolean;
    grandfathered?: boolean;
}): boolean {
    if (!isProPublishTemplate(input)) return true;
    return Boolean(input.isAdmin || input.accountIsPro || input.weddingIsPro || input.grandfathered);
}
