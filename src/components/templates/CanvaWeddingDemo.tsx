'use client';

import PublicTemplatePreview from './PublicTemplatePreview';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import { CANVA_WEDDING_DESIGNS } from '@/lib/canva-wedding-designs';
import { makeTemplateReviewWedding } from '@/lib/template-review';
import { getWeddingPageStyle, getWeddingThemeAttributes, renderWeddingTemplate } from './TemplateRenderer';

export default function CanvaWeddingDemo({ designId }: { designId: string }) {
    const design = CANVA_WEDDING_DESIGNS.find(item => item.id === designId)!;
    const wedding = { ...makeTemplateReviewWedding(design.templateId, design.id, { photos: true }), font_style: design.fontStyle, motif_color: design.accent,
        logo_initials: '', logo_shape: 'minimal', reception_venue_name: 'The Glasshouse', reception_venue_address: 'Sample reception · Manila, Philippines',
        faq_items: [{ question: 'Flights', answer: 'The couple can add airport and arrival information here.' }, { question: 'Accommodation', answer: 'The couple can add hotel recommendations and booking details here.' }, { question: 'Is this a real wedding?', answer: 'This is a sample invitation. Forms are for preview only.' }],
    };
    if (designId === 'vintage-photobooth') {
        wedding.gallery_images = ['reception', 'meadow'].map(name => `/templates/canva-pages/previews/couple-${name}.webp`);
    }
    const { className, ...attributes } = getWeddingThemeAttributes(wedding);
    return <PublicTemplatePreview templateId={design.templateId} style={design.id} name={design.name}><WeddingFontProvider fontStyle={wedding.font_style}><div className={`wedding-page ${className}`} {...attributes} style={getWeddingPageStyle(wedding)} onSubmitCapture={event => { event.preventDefault(); event.stopPropagation(); }}>

        {renderWeddingTemplate({ wedding, gallery: wedding.gallery_images as string[], isExpired: false })}
    </div></WeddingFontProvider></PublicTemplatePreview>;
}
