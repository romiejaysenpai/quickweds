'use client';

import type { CSSProperties } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import { getInvitationCouplePhoto, invitationInitials } from '@/lib/invitation-content';
import { DetailsSection, TimelineSection, GiftSection } from '../wedding';
import SafeWeddingImage from '../wedding/SafeWeddingImage';
import WeddingFooter from '../wedding/WeddingFooter';
import GuestBook from '../wedding/GuestBook';
import RSVPForm from '../RSVPForm';
import InvitationContentSections from './InvitationContentSections';
import { formatWeddingDate } from './shared';
import styles from './StudioInvitation.module.css';

export default function StudioInvitation({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getCinematicInvitation(wedding)!;
  const thanks = wedding.is_thank_you_mode;
  const portrait = getInvitationCouplePhoto(wedding, gallery);
  const photos = portrait ? [portrait] : [];
  if (portrait && design.slug === 'cinema-club') {
    const others = [...new Set(gallery.filter(src => src && src !== portrait))];
    if (others.length >= 2) photos.splice(0, 1, others[0], portrait, others[1]);
  }
  const details = { ...wedding, template: 'classic', background_style: 'paper' };
  const preview = wedding.id === 'preview';
  const accent = wedding.motif_color || design.accent;

  return <div data-cinematic-invitation={design.slug} data-cinematic-phase="open" className={styles.page}
    style={{ '--qw-paper': design.paper, '--studio-accent': accent } as CSSProperties}
    onSubmitCapture={preview ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>
    <header className={styles.cover}>
      <p className={styles.label}>{thanks ? 'With our thanks' : wedding.is_save_the_date ? 'Save the date' : 'The wedding of'}</p>
      <h1>{wedding.bride_name} <em>&amp;</em> {wedding.groom_name}</h1>
      <div className={styles.frames} aria-hidden="true">
        {photos.length ? photos.map(src => <SafeWeddingImage key={src} src={src} alt="" fetchPriority="high" />)
          : <span>{invitationInitials(wedding).join(' · ')}</span>}
      </div>
      <div className={styles.meta}>
        {wedding.wedding_date && <time dateTime={wedding.wedding_date}>{formatWeddingDate(wedding.wedding_date)}</time>}
        {!thanks && <p>{wedding.venue_name}</p>}
        {!thanks && <nav>
          {!wedding.is_save_the_date && !isExpired && <a href="#rsvp">RSVP</a>}
          <a href="#details">Details</a>
        </nav>}
      </div>
    </header>
    {!thanks && <>
      <DetailsSection wedding={details} id="details" />
      <TimelineSection wedding={details} timeline={wedding.program_timeline || ''} id="timeline" />
      {!wedding.is_save_the_date && <GiftSection wedding={details} id="gift" />}
    </>}
    <InvitationContentSections wedding={details} gallery={gallery} designId={design.id} separateGiftAndGuestBook />
    {!thanks && !wedding.is_save_the_date && <section id="rsvp" className={styles.reply}>
      {isExpired ? <p>Replies for this invitation are closed.</p> : <>
        {wedding.rsvp_deadline && <p>Please reply by {formatWeddingDate(wedding.rsvp_deadline)}</p>}
        {preview && <p>Sample invitation · replies are not sent.</p>}
        <RSVPForm weddingId={wedding.id} wedding={preview ? { ...details, rsvp_search_guest_list: false } : details} />
      </>}
    </section>}
    {!thanks && <GuestBook weddingId={wedding.id} wedding={details} />}
    <WeddingFooter wedding={details} />
  </div>;
}
