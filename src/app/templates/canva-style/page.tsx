import { publicPageMetadata } from '@/lib/seo';
import CanvaWeddingCatalog from '@/components/CanvaWeddingCatalog';

export const metadata = publicPageMetadata(
  '/templates/canva-style',
  'Canva-style Wedding Pages | QuickWeds',
  'Explore artwork-led wedding invitations with editable content and QuickWeds RSVP.',
);
export default function CanvaWeddingPages() { return <CanvaWeddingCatalog />; }
