import type { CSSProperties } from 'react';
import type { Wedding } from '@/types/wedding';

export const SOFIA_SAND_PRESET = {
    id: 'sofia-sand', templateId: 'elopement', name: 'Sofia Sand · Passport to Love',
    accent: '#8c6e56', paper: '#fbf8f3', ink: '#6f5644',
    fontStyle: 'Calligraphy', titleFontStyle: 'default',
} as const;

export function isSofiaSand(wedding: Pick<Wedding, 'template' | 'template_style'>) {
    return wedding.template === SOFIA_SAND_PRESET.templateId && wedding.template_style === SOFIA_SAND_PRESET.id;
}

/** Presentation only. Existing wedding fields and save format remain unchanged. */
export function getSofiaSandPageStyle(wedding: Wedding): CSSProperties & Record<`--${string}`, string> {
    if (!isSofiaSand(wedding)) return {};
    const useOriginalFonts = !wedding.font_style || wedding.font_style === SOFIA_SAND_PRESET.fontStyle;
    const papers: Record<string, string> = { white: '#ffffff', cream: '#fff8f4', satin: '#fdf5e6', paper: '#f4f1ea', minimal: '#f9f9f9', rose: '#fff5f5', linen: '#faf9f6' };
    const paper = papers[wedding.background_style || ''] || SOFIA_SAND_PRESET.paper;
    return {
        '--builder-paper': paper, '--builder-ink': SOFIA_SAND_PRESET.ink,
        '--builder-border': 'color-mix(in srgb, var(--builder-ink) 22%, var(--builder-paper))',
        '--wedding-heading': SOFIA_SAND_PRESET.ink, '--wedding-ink': SOFIA_SAND_PRESET.ink,
        ...(useOriginalFonts ? {
            '--font-serif': '"Sofia Serif", Georgia, serif', '--font-sans': '"Sofia Sans", sans-serif',
            '--builder-heading-font': '"Sofia Script", cursive', '--builder-body-font': '"Sofia Sans", sans-serif',
        } : {}),
        ...(!wedding.section_title_font_style || wedding.section_title_font_style === 'default' ? { '--builder-title-font': '"Sofia Script", cursive' } : {}),
        backgroundColor: paper, backgroundImage: 'none', color: SOFIA_SAND_PRESET.ink,
    };
}

export type SofiaView = 'home' | 'story' | 'details';
export function isSofiaTravelQuestion(question: string) {
    return /^(flights?|travel(?:\s*(?:\+|&|and)\s*stay)?|accommodation|hotels?|transport(?:ation)?|airports?|shuttles?)\s*[:?]?$/i.test(question.trim());
}

export function sofiaViewForSection(section: string): SofiaView {
    if (['page-story', 'bio', 'story', 'gallery', 'video'].includes(section)) return 'story';
    if (['page-details', 'details', 'attire', 'gift', 'entourage', 'venue', 'reception-venue', 'guestbook', 'rsvp', 'faq', 'timeline', 'invitation', 'travel'].includes(section)) return 'details';
    return 'home';
}

export function sofiaDestination(wedding: Pick<Wedding, 'venue_name' | 'venue_address'>) {
    const parts = (wedding.venue_address || '').split(',').map(part => part.trim()).filter(Boolean);
    return { label: parts.length > 1 ? parts.slice(-2).join(', ') : wedding.venue_name, country: parts.length > 1 ? parts[parts.length - 1] : wedding.venue_name };
}
