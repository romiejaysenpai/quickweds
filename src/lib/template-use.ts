import { TEMPLATES, getTemplateStyleVariants } from '@/lib/template-catalog';
import { isProPublishTemplate } from '@/lib/pro-templates';

export type TemplateUseIntent = {
    name: string;
    templateId: string;
    style?: string;
    requiresPro: boolean;
};

const intentOrigin = 'https://quickweds.invalid';
const unavailablePath = '/templates?unavailable=1';

function parseLocalPath(path: string | null | undefined): URL | null {
    if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\') || /[\u0000-\u001f\u007f]/.test(path)) return null;
    try {
        const url = new URL(path, intentOrigin);
        return url.origin === intentOrigin ? url : null;
    } catch {
        return null;
    }
}

export function hasTemplateUseIntent(path: string | null | undefined): boolean {
    return parseLocalPath(path)?.searchParams.getAll('intent').includes('use-template') || false;
}

export function getTemplateUseIntent(path: string | null | undefined): TemplateUseIntent | null {
    const url = parseLocalPath(path);
    if (!url || url.pathname !== '/builder' || url.hash || url.searchParams.get('intent') !== 'use-template') return null;
    const allowedKeys = new Set(['template', 'style', 'intent']);
    for (const key of url.searchParams.keys()) {
        if (!allowedKeys.has(key) || url.searchParams.getAll(key).length !== 1) return null;
    }
    const templateId = url.searchParams.get('template');
    const template = TEMPLATES.find(item => item.id === templateId);
    if (!template) return null;
    const style = url.searchParams.get('style');
    const variant = style ? getTemplateStyleVariants(template.id).find(item => item.id === style) : undefined;
    if (style !== null && (!style || (style !== 'default' && !variant))) return null;
    return {
        name: variant?.name || template.name,
        templateId: template.id,
        ...(style ? { style } : {}),
        requiresPro: isProPublishTemplate({ template: template.id, template_style: style }),
    };
}

export function getTemplateUsePath(templateId: string, style?: string): string {
    const query = new URLSearchParams({ template: templateId });
    if (style !== undefined) query.set('style', style);
    query.set('intent', 'use-template');
    const path = `/builder?${query.toString()}`;
    return getTemplateUseIntent(path) ? path : unavailablePath;
}
