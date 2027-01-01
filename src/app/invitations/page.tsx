import { Gallery, galleryHome, invitationMetadata } from './Gallery';

export const metadata = invitationMetadata(galleryHome);

export default function InvitationGalleryPage() {
  return <Gallery />;
}
