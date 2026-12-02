import type { Metadata } from 'next';
import CanvaWeddingCatalog from '@/components/CanvaWeddingCatalog';

export const metadata: Metadata = { title: 'Canva-style Wedding Pages | QuickWeds', description: 'Explore artwork-led wedding invitations with editable content and QuickWeds RSVP.' };
export default function CanvaWeddingPages() { return <CanvaWeddingCatalog />; }
