import type { Metadata } from 'next';
import TemplateReviewGallery from '@/components/TemplateReviewGallery';

export const metadata: Metadata = { title: 'Template Review Gallery | QuickWeds', robots: { index: false, follow: false } };

export default function TemplateReviewPage() {
    return <TemplateReviewGallery />;
}
