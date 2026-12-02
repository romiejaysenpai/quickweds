import type { Metadata } from 'next';
import SofiaSandDemo from '@/components/templates/SofiaSandDemo';

export const metadata: Metadata = { title: 'Sofia Sand · QuickWeds', robots: { index: false, follow: false } };

export default function SofiaSandPreviewPage() {
    return <SofiaSandDemo />;
}
