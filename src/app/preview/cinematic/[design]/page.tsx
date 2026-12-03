import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CINEMATIC_INVITATIONS } from '@/lib/cinematic-invitations';
import CinematicInvitationDemo from '@/components/templates/CinematicInvitationDemo';

export const metadata: Metadata = { title: 'Cinematic Invitation Preview | QuickWeds', robots: { index: false, follow: false } };
export function generateStaticParams() { return CINEMATIC_INVITATIONS.map(design => ({ design: design.slug })); }
export default async function CinematicPreview({ params }: { params: Promise<{ design: string }> }) {
  const { design } = await params;
  if (!CINEMATIC_INVITATIONS.some(item => item.slug === design)) notFound();
  return <CinematicInvitationDemo slug={design} />;
}
