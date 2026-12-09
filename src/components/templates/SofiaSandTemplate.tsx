'use client';

import InvitationContentSections from './InvitationContentSections';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { MonogramMark } from '@/components/MonogramMark';
import { observeInvitationSections } from '@/lib/invitation-motion';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import AttireSection from '@/components/wedding/AttireSection';
import TimelineSection from '@/components/wedding/TimelineSection';
import GallerySection from '@/components/wedding/GallerySection';
import VideoSection from '@/components/wedding/VideoSection';
import GiftSection from '@/components/wedding/GiftSection';
import FAQSection, { parseFAQItems } from '@/components/wedding/FAQSection';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import { copyToClipboard } from '@/lib/client-clipboard';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { SOFIA_SAND_ASSETS as art } from '@/lib/sofia-sand-assets';
import { isSofiaTravelQuestion, sofiaDestination, sofiaViewForSection, type SofiaView } from '@/lib/sofia-sand';
import { formatWeddingDate, getFirstName, SharedNewSections } from './shared';
import styles from './SofiaSandTemplate.module.css';

function Artwork({ src, className = '' }: { src: string; className?: string }) {
    // Original decorative layers stay separate from editable text and photographs.
    // eslint-disable-next-line @next/next/no-img-element
    return <img data-sofia-artwork src={src} alt="" aria-hidden="true" className={className} decoding="async" />;
}

function invitationImages(value?: string) {
    if (!value) return [];
    try {
        const items: unknown = value.trim().startsWith('[') ? JSON.parse(value) : [value];
        return Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string' && Boolean(toSafeHttpUrl(item))) : [];
    } catch { return []; }
}

export default function SofiaSandTemplate({ wedding, gallery, isExpired }: TemplateProps) {
    const rootRef = useRef<HTMLDivElement>(null);
    const [view, setView] = useState<SofiaView>('home');
    const [showAll, setShowAll] = useState(false);
    const [copyStatus, setCopyStatus] = useState('');
    const destination = sofiaDestination(wedding);
    const bride = getFirstName(wedding.bride_name);
    const groom = getFirstName(wedding.groom_name);
    const date = formatWeddingDate(wedding.wedding_date);
    const compactDate = formatWeddingDate(wedding.wedding_date, { month: '2-digit', day: '2-digit', year: '2-digit' }).replaceAll('/', '.');
    const deadline = formatWeddingDate(wedding.rsvp_deadline);
    const couplePhoto = wedding.couple_photo || wedding.hero_image || gallery[0];
    const photos = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false ? [] : gallery;
    const invites = invitationImages(wedding.invitation_image);
    const title = getSectionTitleStyle(wedding);
    const titleProps = { className: title.className, style: title.style };
    const rootStyle = { '--sofia-logo-ink': wedding.logo_color || 'var(--builder-ink)' } as CSSProperties;
    const hashtag = wedding.hashtag?.trim().replace(/^#/, '');
    const initials = Array.from((wedding.logo_initials || `${bride[0] || ''}${groom[0] || ''}`).replace(/[\s+&]/g, ''));
    const faqs = parseFAQItems(wedding.faq_items);
    const travelNotes = faqs.filter(item => isSofiaTravelQuestion(item.question));

    useEffect(() => {
        let timer: number | undefined;
        const syncLocation = () => {
            const params = new URLSearchParams(location.search);
            const review = params.get('review') === '1';
            setShowAll(review);
            const section = location.hash.slice(1) || (review ? params.get('section') || 'home' : 'home');
            setView(wedding.is_thank_you_mode && !location.hash ? 'details' : sofiaViewForSection(section));
            if (timer) window.clearTimeout(timer);
            if (!review) timer = window.setTimeout(() => {
                const target = document.getElementById(section);
                if (target) {
                    target.scrollIntoView({ behavior: 'auto', block: 'start' });
                    if (location.hash) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
                } else window.scrollTo(0, 0);
            }, 50);
        };
        syncLocation();
        window.addEventListener('hashchange', syncLocation);
        return () => { window.removeEventListener('hashchange', syncLocation); if (timer) window.clearTimeout(timer); };
    }, [wedding.id, wedding.is_thank_you_mode]);

    useEffect(() => {
        if (!copyStatus) return;
        const timer = window.setTimeout(() => setCopyStatus(''), 2500);
        return () => window.clearTimeout(timer);
    }, [copyStatus]);

    useEffect(() => {
        if (showAll || !rootRef.current) return;
        return observeInvitationSections(rootRef.current,
            `[data-invitation-reveal], [data-sofia-page] > section:not([data-invitation-composed]), .${styles.shared} section, .${styles.footer}`);
    }, [view, showAll]);

    const copy = async (value: string) => {
        try { await copyToClipboard(value); setCopyStatus('Copied'); }
        catch { setCopyStatus('Could not copy. Please select and copy the text.'); }
    };

    const replyTarget = wedding.is_thank_you_mode ? 'details' : 'rsvp';
    const heroNames = <><span>{bride}</span><span className={styles.ampersand}> &amp; </span><span>{groom}</span></>;
    const backHeader = <header className={styles.pageHeader}><a href="#home" className={styles.backLink}><span>Back to</span> Invitation</a></header>;

    return <div ref={rootRef} data-sofia-sand data-sofia-view={view} data-sofia-card={wedding.card_style || 'default'} data-sofia-title={wedding.section_title_font_style || 'default'} data-sofia-font={wedding.font_style && wedding.font_style !== 'Calligraphy' ? 'custom' : 'original'} className={styles.root} style={rootStyle}>
        <a className={styles.skipLink} href="#sofia-navigation">Skip to wedding navigation</a>
        <div data-sofia-page="home" hidden={!showAll && view !== 'home'}>
            <section id="home" data-invitation-composed className={styles.hero} aria-label="Wedding invitation">
                <div data-invitation-reveal className={styles.compass}>
                    <Artwork src={art.compass} />
                    <div className={styles.initials}>
                        {wedding.logo_shape && wedding.logo_shape !== 'minimal' ? <MonogramMark initials={wedding.logo_initials} brideName={wedding.bride_name} groomName={wedding.groom_name} shape={wedding.logo_shape} animation={wedding.logo_animation} color={wedding.logo_color} fontFamily={wedding.logo_font ? 'var(--wedding-logo-font, var(--builder-heading-font))' : 'var(--builder-heading-font)'} motifColor={wedding.motif_color} size="md" /> : <span className={initials.length === 2 ? styles.letterMonogram : undefined} style={wedding.logo_font ? { fontFamily: 'var(--wedding-logo-font, var(--builder-heading-font))' } : undefined}>{initials.length === 2 ? <><i>{initials[0]}</i><small>+</small><i>{initials[1]}</i></> : wedding.logo_initials}</span>}
                    </div>
                </div>
                <h1 data-invitation-reveal className={styles.names}>{heroNames}</h1>
                <p data-invitation-reveal className={styles.heroDate}>{compactDate}{compactDate && destination.country ? ', ' : ''}{destination.country}</p>
                <a href={`#${replyTarget}`} data-invitation-reveal className={styles.heroReply} aria-label={wedding.is_thank_you_mode ? 'View our memories' : 'RSVP to our wedding'}><Artwork src={art.suitcaseHeart} /></a>
            </section>

            <section className={styles.welcome} aria-label="Welcome">
                <h2>{wedding.is_thank_you_mode ? 'Thank you for celebrating with us' : wedding.is_save_the_date ? 'Save the date for our next adventure' : `Pack your bags${destination.country ? ` for ${destination.country}` : ''}!`}</h2>
                <Artwork src={art.flightDivider} className={styles.flightDivider} />
                <p className={styles.destinationLine}>{wedding.is_thank_you_mode ? wedding.thank_you_message || 'Our greatest adventure is even more beautiful with you in it.' : <>We’re getting married{destination.label ? ` in ${destination.label}` : ''}{date ? <><br />on {date}!</> : '!'}</>}</p>
                <p>Welcome to our wedding website.<br />We can’t wait to celebrate with you.<br />Take a look around and find everything you need for our day.</p>
                <a className={styles.replyButton} href={`#${replyTarget}`}>{wedding.is_thank_you_mode ? 'Our memories' : 'RSVP'}</a>
                <Artwork src={art.stripeDivider} className={styles.stripeDivider} />
            </section>

            <section data-invitation-composed className={styles.passportSpread} aria-label="Passport invitation">
                <div data-invitation-reveal className={styles.envelope}>
                    <Artwork src={art.envelopeBack} className={styles.envelopeBack} />
                    <div className={styles.passportCover}>
                        <Artwork src={art.passportCover} className={styles.coverPaper} />
                        <div className={styles.coverCopy}><h2>Passport<br /><small>Invitation</small></h2><Artwork src={destination.country.toLowerCase() === 'italy' ? art.italy : art.worldMap} className={styles.countryMap} /><p>{destination.label}</p></div>
                        <Artwork src={art.stampHeart} className={styles.coverStamp} />
                    </div>
                    <Artwork src={art.envelopeFront} className={styles.envelopeFront} />
                    <Artwork src={art.waxSeal} className={styles.waxSeal} />
                    <Artwork src={art.stampInvited} className={styles.invitedStamp} />
                </div>
                <div data-invitation-reveal className={styles.openPassport}>
                    <div className={styles.passportTop}><p className={styles.eyebrow}>You are invited to join</p><p className={styles.passportNames}>{bride}<small>and</small>{groom}</p><p>as they begin their greatest<br />adventure together!</p></div>
                    <div className={styles.passportBottom}><h2>Passport to Love</h2><div className={styles.passportRecord}><div className={styles.passportPhoto}><SafeWeddingImage src={couplePhoto} alt={`${wedding.bride_name} and ${wedding.groom_name}`} fallbackText={`${bride[0] || ''}${groom[0] || ''}`} /></div><dl><div><dt>The Bride</dt><dd>{wedding.bride_name}</dd></div><div><dt>The Groom</dt><dd>{wedding.groom_name}</dd></div><div><dt>Destination</dt><dd>{destination.label}</dd></div><div><dt>Date &amp; Time</dt><dd>{date}{wedding.wedding_time ? ` · ${wedding.wedding_time}` : ''}</dd></div></dl></div><p className={styles.passportCode} aria-hidden="true">&lt;&lt;&lt; WE &lt;&lt;&lt; ARE &lt;&lt;&lt; GETTING &lt;&lt;&lt; MARRIED &lt;&lt;&lt;</p></div>
                </div>
            </section>

            <nav className={styles.keepsakes} aria-label="Explore our wedding">
                <a href="#page-story" data-invitation-reveal className={styles.storyCard} aria-label="Read our story"><div className={styles.portraitKeepsake}><SafeWeddingImage src={photos[0] || couplePhoto} alt="" fallbackText={`${bride[0] || ''}${groom[0] || ''}`} /><Artwork src={art.portraitFrame} /></div><span className={styles.note}><Artwork src={art.tornNote} /><small>Click for our</small><strong>Story</strong></span><Artwork src={art.stampSuitcase} className={styles.storyStamp} /></a>
                <a href="#page-details" data-invitation-reveal className={styles.detailsCard} aria-label="See the finer details"><Artwork src={art.luggageTag} className={styles.tag} /><span><small>Click for the</small><strong>Finer<br />Details</strong></span></a>
            </nav>
            <a href={`#${replyTarget}`} data-invitation-reveal className={styles.boardingPass} aria-label={wedding.is_thank_you_mode ? 'View our wedding memories' : 'Open wedding RSVP'}><div><small>Boarding Pass</small><strong>{wedding.is_thank_you_mode ? 'Memories' : 'Rsvp'}</strong><p>The wedding of: <b>{wedding.bride_name} &amp; {wedding.groom_name}</b></p><p>Destination: {destination.label}</p></div><div className={styles.ticketStub}><small>{wedding.is_thank_you_mode ? 'Our wedding' : deadline ? 'RSVP by' : 'Wedding day'}</small><span>{wedding.is_thank_you_mode ? date : deadline || date}</span></div></a>
        </div>

        <div id="page-story" data-sofia-page="story" hidden={!showAll && view !== 'story'}>
            {backHeader}
            <section id="bio" className={styles.story} aria-label="Our story"><h2 {...titleProps}>Our Story</h2>{wedding.quote && <blockquote>{wedding.quote}</blockquote>}{wedding.story ? <p className={styles.storyText}>{wedding.story}</p> : <p>We look forward to sharing our next chapter with you.</p>}{couplePhoto && <div className={styles.storyPortrait}><SafeWeddingImage src={couplePhoto} alt={`${wedding.bride_name} and ${wedding.groom_name}`} /></div>}</section>
            <div className={styles.shared}><VideoSection id="video" video={wedding.teaser_video} poster={wedding.hero_image} wedding={wedding} template={wedding.template} motifColor={wedding.motif_color} templateStyle={wedding.template_style} />{photos.length > 0 && <GallerySection id="gallery" gallery={photos} wedding={wedding} template={wedding.template} motifColor={wedding.motif_color} galleryLayout={wedding.gallery_layout} cardStyle={wedding.card_style} />}</div>
            <div className={styles.pageActions}><a href="#home">Back to invitation</a><a href="#page-details">Finer details</a></div>
        </div>

        <div id="page-details" data-sofia-page="details" hidden={!showAll && view !== 'details'}>
            {backHeader}
            <div className={styles.detailsHeading}><h2 {...titleProps}>Finer Details</h2></div>
            <section id="details" data-wedding-section="details" className={styles.venueSection} aria-label="Wedding details"><h2>Wedding<br />Details</h2><p className={styles.dateLine}>{date}{wedding.wedding_time ? ` · ${wedding.wedding_time}` : ''}</p><div className={styles.venueCards}>{getWeddingVenues(wedding).available.map(venue => <article key={venue.role} data-wedding-card data-wedding-venue={venue.role} className={styles.venueCard}><Artwork src={venue.role === 'ceremony' ? art.ceremony : art.reception} /><h3>{venue.label}</h3>{venue.name && <p className={styles.venueName}>{venue.name}</p>}{venue.time && <p>{venue.time}</p>}{venue.address && <p>{venue.address}</p>}{venue.photos.map((src, index) => <SafeWeddingImage key={index} src={src} alt={`${venue.label} venue ${index + 1}`} className="mt-3 w-full rounded-lg object-cover" loading="lazy" />)}<div className={styles.venueActions}>{venue.directions && <a data-wedding-control="secondary" href={venue.directions} target="_blank" rel="noopener noreferrer">Directions</a>}{(venue.address || venue.name) && <button type="button" onClick={() => void copy(venue.address || venue.name)}>Copy address</button>}</div></article>)}</div></section>
            {invites.length > 0 && <section id="invitation" className={styles.invitationImages}><h2 {...titleProps}>Your Invitation</h2>{invites.map((src, index) => <a key={src} href={src} target="_blank" rel="noopener noreferrer"><SafeWeddingImage src={src} alt={`Wedding invitation ${index + 1}`} /></a>)}</section>}
            {(travelNotes.length > 0 || wedding.contact_person) && <section id="travel" data-wedding-section="travel" className={styles.travel}><h2 {...titleProps}>Travel + Stay</h2><div className={styles.travelLayout}><div className={styles.travelKeepsake}><Artwork src={art.luggageTag} /><div><p className={styles.travelInitials}>{wedding.logo_initials || `${bride[0] || ''}+${groom[0] || ''}`}</p><p>{destination.label}</p><p>{compactDate}</p><small>Fly away with us…</small></div></div><div className={styles.travelNotes}>{travelNotes.map(item => <article key={item.question}><h3>{item.question}</h3><p>{item.answer}</p>{toSafeHttpUrl(item.answer.trim()) && <a href={toSafeHttpUrl(item.answer.trim())!} target="_blank" rel="noopener noreferrer">View details</a>}</article>)}{wedding.contact_person && <p className={styles.travelContact}>Travel questions? {wedding.contact_person}</p>}</div></div></section>}
            <div className={styles.shared}><GiftSection wedding={wedding} id="gift" /><AttireSection wedding={wedding} id="attire" /><TimelineSection wedding={wedding} timeline={wedding.program_timeline || ''} id="timeline" /><SharedNewSections wedding={wedding} isExpired={isExpired} id="sofia-sand" /><FAQSection wedding={wedding} faqItems={faqs.filter(item => !isSofiaTravelQuestion(item.question))} id="faq" /></div>
            <div className={styles.pageActions}><a href="#home">Back to invitation</a><a href="#page-story">Our story</a></div>
        </div>

        {view === 'details' && <InvitationContentSections wedding={wedding} gallery={gallery} designId="sofia-sand" native />}
        <footer data-wedding-footer className={styles.footer}>
            <Artwork src={art.heartDivider} className={styles.heartDivider} />
            <p className={styles.footerNames}>{wedding.bride_name} &amp; {wedding.groom_name}</p><p>{date}{date && destination.label ? ' · ' : ''}{destination.label}</p>
            {hashtag && <button type="button" className={styles.hashtag} onClick={() => void copy(`#${hashtag}`)}>#{hashtag}</button>}
            <nav id="sofia-navigation" aria-label="Wedding pages"><a href="#home" aria-current={view === 'home' ? 'page' : undefined}>Invitation</a><a href="#page-story" aria-current={view === 'story' ? 'page' : undefined}>Our story</a><a href="#page-details" aria-current={view === 'details' ? 'page' : undefined}>Finer details</a>{!wedding.is_thank_you_mode && <a href="#rsvp">RSVP</a>}</nav>
            {!wedding.hide_quickweds_branding && <a className={styles.brand} href="https://www.quickweds.site" target="_blank" rel="noopener noreferrer">Made with QuickWeds</a>}
        </footer>
        <p role="status" className={styles.copyStatus}>{copyStatus}</p>
    </div>;
}
