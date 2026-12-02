import { resolveDecorativeAccent } from './decorative-assets';

export type DecorationPlacement = 'template' | 'top-right' | 'bottom-left' | 'both-corners';
export type DecorationSettings = { accent: string; size: number; opacity: number; placement: DecorationPlacement };
export const DEFAULT_DECORATION_SETTINGS: DecorationSettings = { accent: 'none', size: 100, opacity: 100, placement: 'template' };
const clamp = (value: unknown, min: number, max: number, fallback: number) => typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Plain saved accent names remain valid; custom controls share the same text field. */
export function parseDecorationSettings(value?: string | null): DecorationSettings {
    let raw: Partial<DecorationSettings> = { accent: value || 'none' };
    if (value?.trim().startsWith('{')) {
        try { raw = JSON.parse(value) || {}; } catch { raw = {}; }
    }
    const accent = raw.accent === 'clean' ? 'clean' : resolveDecorativeAccent(raw.accent) || 'none';
    return { accent, size: clamp(raw.size, 60, 140, 100), opacity: clamp(raw.opacity, 0, 100, 100), placement: ['template', 'top-right', 'bottom-left', 'both-corners'].includes(raw.placement || '') ? raw.placement! : 'template' };
}

export function serializeDecorationSettings(value: DecorationSettings): string {
    const normalized = parseDecorationSettings(JSON.stringify(value));
    if (normalized.size === 100 && normalized.opacity === 100 && normalized.placement === 'template') return normalized.accent;
    return JSON.stringify({ v: 1, ...normalized });
}

export function showDecorationAt(settings: DecorationSettings, placement: string) {
    if (settings.accent === 'clean' || settings.opacity === 0) return false;
    if (!['corner-top-right', 'corner-bottom-left', 'top-right', 'bottom-left'].includes(placement)) return true;
    if (settings.placement === 'template' || settings.placement === 'both-corners') return true;
    return placement.endsWith(settings.placement);
}
