import { publicPageMetadata } from '@/lib/seo';
import Link from 'next/link';
import CinematicInvitationCatalog from '@/components/CinematicInvitationCatalog';

export const metadata = publicPageMetadata(
  '/templates/cinematic',
  'Cinematic Wedding Invitations & Save the Dates | QuickWeds',
  'Explore interactive wedding invitations, cinematic save the dates and illustrated stationery with editable wedding details and QuickWeds RSVP.',
);

export default async function CinematicTemplatesPage({ searchParams }: {
  searchParams: Promise<{ collection?: string | string[] }>;
}) {
  const { collection } = await searchParams;
  const signature = collection === 'signature';
  return <main className={`min-h-screen bg-neutral px-4 text-foreground sm:px-6 ${signature ? 'py-3 sm:py-5' : 'py-12'}`}>
    <div className="mx-auto max-w-6xl">
      <Link href="/templates" className={`inline-flex min-h-11 items-center text-sm text-[#933f56] ${signature ? 'mb-1' : 'mb-8'}`}>← All templates</Link>
      <h1 className={`font-serif font-bold ${signature ? 'mb-3 text-3xl sm:text-5xl' : 'mb-8 text-4xl sm:text-6xl'}`}>
        {signature ? 'Signature collection' : 'Cinematic Wedding Invitations'}
      </h1>
      <CinematicInvitationCatalog collection={typeof collection === 'string' ? collection : 'all'} />
    </div>
  </main>;
}
