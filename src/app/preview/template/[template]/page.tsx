import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TEMPLATES, DEFAULT_TEMPLATE_STYLE } from '@/lib/template-catalog';
import { makeTemplateReviewWedding } from '@/lib/template-review';
import PublicTemplatePreview from '@/components/templates/PublicTemplatePreview';

export const metadata: Metadata = { title: 'Wedding Template Preview', robots: { index: false, follow: false } };
export function generateStaticParams() { return TEMPLATES.map((template) => ({ template: template.id })); }

export default async function TemplatePreview({ params }: { params: Promise<{ template: string }> }) {
    const { template: templateId } = await params;
    const template = TEMPLATES.find((item) => item.id === templateId);
    if (!template) notFound();
    const wedding = makeTemplateReviewWedding(templateId, DEFAULT_TEMPLATE_STYLE, { photos: true });
    return <PublicTemplatePreview templateId={templateId} name={template.name} wedding={wedding} />;
}
