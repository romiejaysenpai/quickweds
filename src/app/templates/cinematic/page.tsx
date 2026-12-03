import type { Metadata } from 'next';
import Link from 'next/link';
import CinematicInvitationCatalog from '@/components/CinematicInvitationCatalog';

export const metadata: Metadata = { title: 'Cinematic Wedding Invitations & Save the Dates | QuickWeds', description: 'Explore interactive wedding invitations, cinematic save the dates and illustrated stationery with editable wedding details and QuickWeds RSVP.' };
export default function CinematicTemplatesPage() {
  return <main className="min-h-screen bg-neutral px-4 py-12 text-foreground sm:px-6"><div className="mx-auto max-w-6xl"><Link href="/templates" className="mb-8 inline-flex min-h-11 items-center text-sm text-primary">← All templates</Link><h1 className="mb-8 font-serif text-4xl font-bold sm:text-6xl">Cinematic Wedding Invitations</h1><CinematicInvitationCatalog /></div></main>;
}
