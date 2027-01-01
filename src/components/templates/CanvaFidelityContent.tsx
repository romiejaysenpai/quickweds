'use client';

import type { CSSProperties } from 'react';
import type { Wedding } from '@/types/wedding';
import RSVPForm from '../RSVPForm';
import GuestBook from '../wedding/GuestBook';
import GiftSection from '../wedding/GiftSection';
import InvitationContentSections from './InvitationContentSections';
import { getCanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { formatWeddingDate } from './shared';

export function CanvaFidelityReply({ wedding, isExpired }: { wedding: Wedding; isExpired: boolean }) {
  if (wedding.is_save_the_date || wedding.is_thank_you_mode) return null;
  return <section id="rsvp" data-wedding-section="rsvp" className="qw-fidelity-reply">
    <h2>Kindly reply</h2>
    {wedding.rsvp_deadline && <p>Please reply by {formatWeddingDate(wedding.rsvp_deadline)}</p>}
    {isExpired ? <p>Replies for this invitation are closed.</p> : <>
      {wedding.id === 'preview' && <p>Sample invitation · replies are not sent.</p>}
      <RSVPForm weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper', ...(wedding.id === 'preview' ? { rsvp_search_guest_list:false } : {}) }}/>
    </>}
  </section>;
}

/** Saved content without a measured source slot extends the same stationery before its closing card. */
export default function CanvaFidelityContent({ wedding, gallery }: { wedding: Wedding; gallery: string[] }) {
  const venues = getWeddingVenues(wedding).available;
  const design = getCanvaWeddingDesign(wedding);
  const customAccent = design && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase();
  const paper = customAccent && wedding.template_style === 'cinematic-the-vow-gazette' ? `color-mix(in srgb, ${wedding.motif_color} 18%, white)` : wedding.template_style === 'cinematic-the-vow-gazette' ? '#f0d0e6' : wedding.template_style === 'cinematic-confetti-post' ? '#fffef0' : '#ffffff';
  return <div className="qw-fidelity-content" style={{ '--qw-paper': paper, '--builder-paper': paper, '--builder-ink': '#302a26', '--wedding-ink': '#302a26', '--wedding-heading': wedding.motif_color || '#302a26' } as CSSProperties}>
    {!wedding.is_thank_you_mode && !wedding.is_save_the_date && venues.length > 0 && <section className="qw-fidelity-venues" id="details"><h2>Our celebration</h2>{venues.map(venue => <article key={venue.role} id={venue.role === 'ceremony' ? 'venue' : 'reception-venue'}><h3>{venue.name}</h3><p>{[venue.time, venue.address].filter(Boolean).join(' · ')}</p>{toSafeHttpUrl(venue.directions) && <a href={toSafeHttpUrl(venue.directions)!} target="_blank" rel="noopener noreferrer">View map</a>}</article>)}</section>}
    {!wedding.is_thank_you_mode && !wedding.is_save_the_date && <GiftSection wedding={{ ...wedding, template:'classic', background_style:'paper' }} id="gift"/>}
    <InvitationContentSections wedding={{ ...wedding, gift_bank:'', template:'classic', background_style:'paper' }} gallery={gallery} designId={wedding.template_style || ''} compactMode={wedding.is_save_the_date} separateGiftAndGuestBook/>
    {!wedding.is_thank_you_mode && !wedding.is_save_the_date && <GuestBook weddingId={wedding.id} wedding={{ ...wedding, template:'classic', background_style:'paper' }}/>}
  </div>;
}
