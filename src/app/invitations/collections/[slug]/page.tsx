import { notFound } from 'next/navigation';
import { INVITATION_COLLECTIONS } from '@/lib/invitation-pages';
import { Gallery, invitationMetadata } from '../../Gallery';

type Props = { params: Promise<{ slug: string }> };

function findCollection(slug: string) {
  return INVITATION_COLLECTIONS.find(item => item.slug === slug) ?? notFound();
}

export function generateStaticParams() {
  return INVITATION_COLLECTIONS.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  return invitationMetadata(findCollection((await params).slug));
}

export default async function CollectionPage({ params }: Props) {
  return <Gallery collection={findCollection((await params).slug)} />;
}
