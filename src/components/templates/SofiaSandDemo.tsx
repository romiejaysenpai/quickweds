'use client';

import PublicTemplatePreview from './PublicTemplatePreview';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import { getWeddingPageStyle, getWeddingThemeAttributes, renderWeddingTemplate } from './TemplateRenderer';
import { makeTemplateReviewWedding } from '@/lib/template-review';
import { SOFIA_SAND_PRESET } from '@/lib/sofia-sand';

const sample = {
    ...makeTemplateReviewWedding('elopement', SOFIA_SAND_PRESET.id, { photos: true }),
    bride_name: 'Amanda', groom_name: 'Robert', wedding_date: '2027-08-10', wedding_time: '11:00 AM',
    font_style: SOFIA_SAND_PRESET.fontStyle, motif_color: SOFIA_SAND_PRESET.accent,
    logo_initials: '', logo_shape: 'minimal', venue_name: 'Basilica di Santa Maria', venue_address: 'Rome, Italy',
    reception_venue_name: 'Villa Aurelia', reception_venue_address: 'Rome, Italy', rsvp_deadline: '2027-06-08',
    story: 'A chance meeting became our favorite adventure. From quiet afternoons to faraway places, each chapter has brought us closer. Now we look forward to celebrating our next chapter with the people we love.',
    quote: 'Our greatest adventure begins together.',
    gift_registry_links: [{ title: 'Sample home registry', url: 'https://example.com/registry' }],
    faq_items: [
        { question: 'Flights', answer: 'Sample travel note: the couple can share arrival dates and airport suggestions here.' },
        { question: 'Accommodation', answer: 'Sample hotel note: the couple can share recommended places to stay and booking details here.' },
        { question: 'Is this a real wedding?', answer: 'This is a sample invitation for exploring Sofia Sand. No RSVPs are sent from this preview.' },
    ],
};

/** A synthetic demo: navigation works, and form submissions cannot leave the page. */
export default function SofiaSandDemo() {
    const { className, ...attributes } = getWeddingThemeAttributes(sample);
    return <PublicTemplatePreview templateId="elopement" style={SOFIA_SAND_PRESET.id} name="Sofia Sand"><WeddingFontProvider fontStyle={sample.font_style}>
        <div className={`wedding-page ${className}`} {...attributes} style={getWeddingPageStyle(sample)} onSubmitCapture={event => { event.preventDefault(); event.stopPropagation(); }}>

            {renderWeddingTemplate({ wedding: sample, gallery: sample.gallery_images as string[], isExpired: false })}
        </div>
    </WeddingFontProvider></PublicTemplatePreview>;
}
