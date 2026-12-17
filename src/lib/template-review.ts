import type { Wedding } from '@/types/wedding';
import { getTemplateStyleVariants, TEMPLATES } from './template-catalog';
import { serializeDressCodeValue, type AttireArtworkStyle } from './dress-code';
import { CANVA_WEDDING_DESIGNS } from './canva-wedding-designs';
import { CINEMATIC_INVITATIONS } from './cinematic-invitations';

export const TEMPLATE_REVIEW_DESIGNS = TEMPLATES.flatMap(template => getTemplateStyleVariants(template.id).map(style => ({
    key: `${template.id}:${style.id}`, template: template.id, style: style.id, name: template.name, styleName: style.name,
})));

/** Synthetic content only: this gallery never loads a couple's wedding. */
export function makeTemplateReviewWedding(template: string, style: string, options: { longNames?: boolean; photos?: boolean; attireStyle?: AttireArtworkStyle } = {}): Wedding {
    const canvaDesign = [...CANVA_WEDDING_DESIGNS, ...CINEMATIC_INVITATIONS].find(design => design.id === style && design.templateId === template);
    const samplePhoto = canvaDesign && 'samplePhoto' in canvaDesign ? canvaDesign.samplePhoto : undefined;
    const palette = ['#657A54', '#A65572', '#6B8EAA', '#C86D51', '#B57EDC', '#D8C5A6'];
    const artwork = { style: options.attireStyle || 'formal', dressColors: palette, suitColors: ['#1D2330', '#276749', '#6A1A24', '#324F73', '#8B8589', '#744210'] };
    return {
        id: 'preview', user_id: '', bride_name: options.longNames ? 'Isabella Maria Alexandra' : 'Isabella', groom_name: options.longNames ? 'Julian Antonio Christopher' : 'Julian',
        template, template_style: style, wedding_date: '2027-06-20', wedding_time: '4:30 PM', venue_name: 'The Garden Conservatory', venue_address: 'Sample venue · Manila, Philippines',
        font_style: canvaDesign ? canvaDesign.fontStyle : 'Elegant', motif_color: canvaDesign ? canvaDesign.accent : ['royal', 'midnight', 'artdeco'].includes(template) ? '#D6B87C' : '#A65572', rsvp_deadline: '2027-05-20', is_premium: false, created_at: '2026-11-30T00:00:00.000Z',
        hero_image: options.photos ? samplePhoto || '/feature-heroes/website-builder-couple-hero.png' : '', couple_photo: '',
        story: 'A sample story for comparing invitation layouts, typography and artwork. Every celebration begins with a moment worth remembering.', quote: 'Together is our favorite place to be.',
        program_timeline: '4:30 PM - Ceremony\n5:30 PM - Cocktails\n7:00 PM - Dinner',
        dress_code: serializeDressCodeValue({ sponsors: { attire: 'Formal celebration attire', color: palette[0], suitColor: '#1D2330', artwork }, guests: { attire: 'Garden formal', color: palette[1], suitColor: '#324F73', artwork }, bridesmaids: { attire: 'Coordinated gowns', color: palette[2], artwork }, groomsmen: { attire: 'Coordinated formal attire', color: '#276749', artwork } }),
        gallery_images: options.photos ? (samplePhoto ? [samplePhoto] : ['/feature-heroes/website-builder-couple-hero.png', '/feature-heroes/checklist-couple-hero.png']) : [],
        logo_initials: 'IJ', accent_style: 'none', include_entourage_section: true,
        wedding_party: [{ name: 'Sofia', role: 'Maid of Honor', bio: 'A lifelong friend.' }], faq_items: [{ question: 'Is this a real wedding?', answer: 'This page uses sample content to compare template designs.' }],
        rsvp_search_guest_list: false, contact_person: 'Sample coordinator',
    };
}
