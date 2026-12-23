'use client';

import type { CSSProperties, ReactNode } from 'react';
import type { Wedding, WeddingPartyMember } from '@/types/wedding';
import { getInvitationContentContract, invitationNotes, isInvitationContentNote } from '@/lib/invitation-content';
import { getWeddingVenues, venueNoteRaw } from '@/lib/wedding-venues';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import { parseDressCodeValue } from '@/lib/dress-code';
import AttireIllustration from '@/components/AttireIllustration';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import WeddingPartySection from '@/components/wedding/WeddingParty';
import VideoSection from '@/components/wedding/VideoSection';
import PostWeddingMemories from '@/components/wedding/PostWeddingMemories';
import GuestBook from '@/components/wedding/GuestBook';
import './InvitationContentSections.css';

type Props = { wedding: Wedding; gallery: string[]; designId: string; native?: boolean; separateGiftAndGuestBook?: boolean; compactMode?: boolean; completeAttire?: boolean; completeGiftNote?: boolean;
  presented?: { fields: ReadonlySet<string>; photos: ReadonlySet<string> };
  fullInvitation?: boolean;
  attireGuidancePresented?: boolean;
};
const lines = (value = '') => value.split('\n').map(line => line.trim()).filter(Boolean);
function list(value: unknown): unknown[] {
  try { const parsed: unknown = typeof value === 'string' ? JSON.parse(value) : value; return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

/** Configured public content that has no complete slot in a source presentation. No reference facts or planner data. */
export default function InvitationContentSections({ wedding, gallery, designId, native = false, separateGiftAndGuestBook = false, compactMode = false, completeAttire = false, completeGiftNote = false, presented, fullInvitation, attireGuidancePresented = false }: Props) {
  const contract = getInvitationContentContract(designId);
  const compact = compactMode || (contract?.format === 'save-the-date' && !(fullInvitation && contract.renderer === 'istudio' && !wedding.is_save_the_date));
  const world = contract?.renderer === 'world';
  const bindings = new Set(native ? [] : contract?.bindings || []);
  presented?.fields.forEach(field => bindings.add(field));
  const sections = new Set(native ? [] : contract?.sections || []);
  const notes = invitationNotes(wedding);
  const covered = (binding: string) => bindings.has(binding) && (contract?.bindingScopes?.[binding] || [[]]).some(scope => scope.every(section => {
    if (section === 'story') return Boolean(wedding.story?.trim() || notes['story moments']?.replace(/[|\s]/g, ''));
    if (section === 'venue') return getWeddingVenues(wedding).available.length > 0;
    if ((section === 'photo' || section === 'gallery') && contract?.renderer === 'original') return Boolean(wedding.hero_image || wedding.couple_photo || gallery.length);
    return true;
  }));
  const title = getSectionTitleStyle(wedding);
  const chapters: ReactNode[] = [];
  const chapter = (field: string, heading: string, content: ReactNode) => chapters.push(<section key={field} data-invitation-field={field} className="qw-content-chapter"><h2 className={title.className} style={title.style}>{heading}</h2>{content}</section>);
  const prose = (field: string, heading: string, value?: string, covered = false) => { if (value?.trim() && !covered) chapter(field, heading, <p className="qw-content-prose">{value}</p>); };
  const rows = (field: string, heading: string, value?: string, linked = false) => {
    if (!value?.replace(/[|\s]/g, '')) return;
    chapter(field, heading, <div className="qw-content-rows">{lines(value).map((line, i) => {
      const cells = line.split('|').map(part => part.trim());
      const href = linked ? toSafeHttpUrl(cells[3]) : null;
      return <article key={i}><h3>{cells[0]}</h3>{cells.slice(1, linked ? 3 : undefined).map((cell, j) => cell && <p key={j}>{cell}</p>)}{href && <a href={href} target="_blank" rel="noopener noreferrer">Booking details</a>}</article>;
    })}</div>);
  };
  if (wedding.is_thank_you_mode) {
    // Source venue and invitation chapters are hidden in this mode; shared memories obey both privacy switches.
    if (!native || compact) chapters.push(<PostWeddingMemories key="memories" wedding={wedding} />);
  } else {
    prose('invitation wording', compact ? 'Save the date' : 'You are invited', notes['invitation wording'], covered('invitation'));
    prose('welcome message', 'Welcome', notes['welcome message'], covered('welcome'));
    if (!compact) {
      prose('venue note', 'About the venue', notes['venue note'], covered('venueNote'));
      // A source milestone carousel may show only one moment at a time. Keep the complete saved narrative available.
      prose('story', 'Our story', wedding.story, native || covered('story') || bindings.has('repeat.story') || (world && sections.has('story')));
      prose('quote', 'A few words from us', wedding.quote, covered('quote') || native);
      if (notes['story moments'] && !bindings.has('repeat.story')) rows('story moments', 'Our story in moments', notes['story moments']);
      if (notes.menu && !sections.has('menu')) rows('menu', 'The menu', notes.menu);
      prose('transport', 'Getting there', notes.transport || notes.travel, sections.has('travel') || native);
      if (notes.accommodation && !bindings.has('repeat.stay') && !bindings.has('slot.stay-list')) rows('accommodation', 'Where to stay', notes.accommodation, true);
      const welcomeLocation = [notes['welcome venue'], notes['welcome address']].filter(Boolean).join(', ');
      const welcomeParts = ['welcome event', 'welcome date', 'welcome venue', 'welcome address', 'welcome time'].map(key => notes[key]).filter(Boolean);
      if (welcomeParts.length) chapter('welcome event', 'Welcome gathering', <div className="qw-content-prose">{welcomeParts.map((part, i) => <p key={i}>{part}</p>)}{welcomeLocation && <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(welcomeLocation)}`} target="_blank" rel="noopener noreferrer">Directions to the gathering</a>}</div>);
      // These notes can coexist with an event invitation and must not mask one another.
      prose('recovery day', 'The day after', notes['recovery day'] || notes['day-after event']);
      if (notes.traditions && (!sections.has('traditions') || lines(notes.traditions).length > 4)) rows('traditions', 'Our traditions', notes.traditions);
      prose('attire guidance', 'Attire guidance', notes['attire guidance'], attireGuidancePresented);
      if (wedding.dress_code && !native && !completeAttire && !(world && sections.has('attire'))) {
        const attire = parseDressCodeValue(wedding.dress_code, wedding.motif_color);
        const portraits = bindings.has('slot.attire-portrait') || designId === 'cinematic-emerald-lace';
        const hasNativeAttire = sections.has('attire') || presented?.fields.has('attire');
        const groups = (['sponsors', 'guests', 'bridesmaids', 'groomsmen'] as const).filter(key => {
          if (!attire[key]) return false;
          if (!hasNativeAttire) return true;
          if (key === 'guests') return false;
          if ((key === 'bridesmaids' || key === 'groomsmen') && portraits) return false;
          return true;
        });
        if (groups.length) chapter('dress_code', 'Wedding attire', <div className="qw-content-rows">{groups.map(key => {
          const group = attire[key]!;
          return <article key={key} data-invitation-attire={key}><h3>{{ sponsors: 'Principal sponsors', guests: 'Guests', bridesmaids: 'Bridesmaids', groomsmen: 'Groomsmen' }[key]}</h3>{(key === 'sponsors' || key === 'guests' && portraits || (key === 'bridesmaids' || key === 'groomsmen') && !portraits) && <AttireIllustration variant={key} color={group.dressColor || group.color} suitColor={group.suitColor} artwork={group.artwork} />}<p>{group.attire}</p>{group.notes && <p>{group.notes}</p>}</article>;
        })}</div>);
      }
      prose('gift note', 'Gifts', notes['gift note'], completeGiftNote || bindings.has('giftNote') && Boolean(wedding.gift_account_number));
      prose('gift_bank', 'Bank', wedding.gift_bank, native || separateGiftAndGuestBook || world || bindings.has('bank') || bindings.has('bankLabel'));
      prose('bank code', 'Bank BIC / SWIFT', notes['bank code'], bindings.has('bankCode') && Boolean(wedding.gift_account_number));
      if (!native && wedding.include_entourage_section !== false) {
        const members = list(wedding.wedding_party).flatMap(item => {
          if (!item || typeof item !== 'object' || !('name' in item) || typeof item.name !== 'string') return [];
          const member = item as WeddingPartyMember;
          return [{ name: member.name, role: member.role, bio: member.bio, photo: member.photo }];
        });
        if (members.length) chapters.push(<WeddingPartySection key="party" members={members} wedding={wedding} />);
      }
      const publicFaqs = list(wedding.faq_items).flatMap(item => {
        if (!item || typeof item !== 'object' || !('question' in item) || !('answer' in item) || typeof item.question !== 'string' || typeof item.answer !== 'string' || isInvitationContentNote(item.question) || !item.question.trim() || !item.answer.trim()) return [];
        return [{ question: item.question, answer: item.answer }];
      });
      if (!native && contract?.renderer !== 'original' && !sections.has('faq') && publicFaqs.length) chapter('faq_items', 'Good to know', <div className="qw-content-faq">{publicFaqs.map((item, i) => <details key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div>);
      if (!native && !separateGiftAndGuestBook && !sections.has('wishes')) chapters.push(<GuestBook key="guestbook" weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} />);
      prose('contact_person', 'Contact', wedding.contact_person, bindings.has('contact') || native);
      prose('public phone', 'Contact telephone', notes['public phone']);
      if (notes['guest group']) { const groupUrl = toSafeHttpUrl(notes['guest group']); chapter('guest group', 'Stay in touch', groupUrl ? <a href={groupUrl} target="_blank" rel="noopener noreferrer">Join our guest group</a> : <p>{notes['guest group']}</p>); }
      prose('hashtag', 'Share the celebration', wedding.hashtag, native || (world || contract?.renderer === 'source') && covered('hashtag'));
      if (!native && toSafeHttpUrl(wedding.spotify_playlist_url)) chapter('spotify_playlist_url', 'Our playlist', <a href={toSafeHttpUrl(wedding.spotify_playlist_url)!} target="_blank" rel="noopener noreferrer">Listen to our wedding playlist</a>);
    }
    const primaryPhotos = [...new Set([wedding.hero_image, wedding.couple_photo].filter((url): url is string => Boolean(url) && !gallery.includes(url!)))]
      .filter(url => contract?.renderer !== 'istudio' || !presented?.photos.has(toSafeHttpUrl(url) || url));
    // A blank line leaves that upload uncaptioned, including the first one.
    const captions = contract?.renderer === 'istudio' && notes['photo captions']
      ? venueNoteRaw(wedding.faq_items, 'Photo captions').split(/\r?\n/).map(line => line.trim())
      : lines(notes['photo captions']);
    const photos = [...primaryPhotos, ...gallery].filter(url => captions.length || !presented?.photos.has(toSafeHttpUrl(url) || url));
    const galleryCovered = !compact && sections.has('gallery') && !captions.length && photos.length <= Math.max(contract?.photoSlots || 0, 6);
    if ((!native || compact || captions.length) && photos.length && !galleryCovered && !(world && sections.has('gallery'))) chapter('gallery_images', compact ? 'A moment together' : 'Our memories', <div className="qw-content-photos" data-gallery-layout={wedding.gallery_layout}>{photos.map((src, i) => { const caption = i >= primaryPhotos.length ? captions[i - primaryPhotos.length] || '' : ''; return <figure key={`${src}-${i}`}><SafeWeddingImage src={src} alt={caption || `Our memory ${i + 1}`} loading="lazy" />{caption && <figcaption>{caption}</figcaption>}</figure>; })}</div>);
    if (!native && wedding.teaser_video) chapters.push(<VideoSection key="video" wedding={wedding} id="invitation-video" video={wedding.teaser_video} poster={wedding.hero_image} />);
    const scans = list(wedding.invitation_image?.trim().startsWith('[') ? wedding.invitation_image : wedding.invitation_image ? [wedding.invitation_image] : []).filter((value): value is string => typeof value === 'string' && (Boolean(toSafeHttpUrl(value)) || (wedding.id === 'preview' && value.startsWith('blob:'))));
    if (!compact && !native && scans.length) chapter('invitation_image', 'Your invitation', <div className="qw-content-photos">{scans.map(src => <a key={src} href={src} target="_blank" rel="noopener noreferrer"><SafeWeddingImage src={src} alt="Wedding invitation" loading="lazy" /></a>)}</div>);
  }
  if (!chapters.length) return null;
  return <div data-invitation-content={designId} className="qw-invitation-content" style={{ '--qw-content-accent': wedding.motif_color || 'currentColor' } as CSSProperties}>{chapters}</div>;
}
