import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CANVA_WEDDING_DESIGNS } from '@/lib/canva-wedding-designs';
import CanvaWeddingDemo from '@/components/templates/CanvaWeddingDemo';

export const metadata: Metadata = { title: 'Wedding Invitation Preview | QuickWeds', robots: { index: false, follow: false } };
export function generateStaticParams() { return CANVA_WEDDING_DESIGNS.filter(design => design.id !== 'sofia-sand').map(design => ({ design: design.id })); }
export default async function CanvaPreview({ params }: { params: Promise<{ design: string }> }) {
    const { design } = await params;
    if (!CANVA_WEDDING_DESIGNS.some(item => item.id === design && item.id !== 'sofia-sand')) notFound();
    return <CanvaWeddingDemo designId={design} />;
}
