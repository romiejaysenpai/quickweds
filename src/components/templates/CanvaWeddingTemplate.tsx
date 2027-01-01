'use client';

import { getInvitationContentContract, getInvitationCouplePhoto, invitationNotes, isInvitationContentNote } from '@/lib/invitation-content';
import InvitationContentSections from './InvitationContentSections';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import type { TemplateProps, Wedding } from '@/types/wedding';
import { CANVA_LAYOUT_REVISION, getCanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { canvaViewForHash, resolveCanvaLayerMotion, resolveCanvaRegionHrefs, type CanvaLayer, type CanvaRegion, type CanvaScene, type CanvaView } from '@/lib/canva-scene';
import { observeInvitationMotion, observeInvitationSections } from '@/lib/invitation-motion';
import { referenceContent, resolveReferenceVenueRegion } from '@/lib/canva-reference-content';
import { parseDressCodeValue } from '@/lib/dress-code';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { MonogramMark } from '@/components/MonogramMark';
import { buildSmartCalendarLinks } from '@/components/wedding/SmartCalendar';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import AttireSection from '@/components/wedding/AttireSection';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import { copyToClipboard } from '@/lib/client-clipboard';
import { toSafeHttpUrl } from '@/lib/url-safety';
import GiftSection from '@/components/wedding/GiftSection';
import TimelineSection from '@/components/wedding/TimelineSection';
import FAQSection, { parseFAQItems } from '@/components/wedding/FAQSection';
import GallerySection from '@/components/wedding/GallerySection';
import VideoSection from '@/components/wedding/VideoSection';
import RSVPForm from '@/components/RSVPForm';
import { isSofiaTravelQuestion } from '@/lib/sofia-sand';
import { formatWeddingDate, getFirstName, SharedNewSections, useCountdown } from './shared';
import styles from './CanvaWeddingTemplate.module.css';
import './CanvaFidelity.css';
import CanvaFidelityContent, { CanvaFidelityReply } from './CanvaFidelityContent';

function textValue(binding: string | undefined, wedding: Wedding) {
    if (binding === 'receptionNote') {
        const venue = getWeddingVenues(wedding).reception;
        return venue.hasContent ? [venue.name || venue.address, venue.time].filter(Boolean).join(' · ') : '';
    }
    if (binding?.startsWith('paletteColor.')) {
        return wedding.dress_code ? parseDressCodeValue(wedding.dress_code, wedding.motif_color).guests.colors?.[Number(binding.split('.')[1])] || '' : '';
    }
    const date = wedding.wedding_date ? new Date(`${wedding.wedding_date.slice(0, 10)}T12:00:00`) : null;
    const validDate = date && !Number.isNaN(date.getTime());
    const calendar = binding?.match(/^calendar(Day|Month)\.(-?\d+)$/);
    if (calendar) {
        if (!validDate) return '';
        date.setDate(date.getDate() + Number(calendar[2]));
        return calendar[1] === 'Day' ? String(date.getDate()) : date.toLocaleDateString('en-US', { month: 'short' });
    }
    const bride = getFirstName(wedding.bride_name), groom = getFirstName(wedding.groom_name);
    const initials = (wedding.logo_initials || `${bride[0] || ''}${groom[0] || ''}`).replace(/[\s+&]/g, '');
    const values: Record<string, string> = {
        deadlineDate: wedding.rsvp_deadline && !wedding.is_thank_you_mode ? formatWeddingDate(wedding.rsvp_deadline) : '',
        musicTitle: wedding.background_music_enabled && toSafeHttpUrl(wedding.background_music_url) ? wedding.background_music_title || '' : '',
        musicPrompt: wedding.background_music_enabled && toSafeHttpUrl(wedding.background_music_url) ? 'C\nL\nI\nC\nK\n \nT\nO\n \nL\nI\nS\nT\nE\nN' : '',
        brideAmpSuffix: `${wedding.bride_name} &`, monthNumeric: validDate ? String(date.getMonth() + 1).padStart(2, '0') : '', yearShort: validDate ? String(date.getFullYear()).slice(-2) : '',
        names: `${wedding.bride_name} & ${wedding.groom_name}`, firstNames: `${bride} & ${groom}`,
        firstNamesBreak: `${bride}\n& ${groom}`,
        bride: wedding.bride_name, groom: wedding.groom_name, brideAmp: `& ${bride}`, groomAmp: `& ${groom}`, groomAmpBreak: `&\n${groom}`, brideFirst: bride, groomFirst: groom,
        brideRest: bride.slice(1), groomRest: groom.slice(1), brideInitial: bride[0] || '', groomInitial: groom[0] || '',
        initialOne: initials[0] || '', initialTwo: initials[1] || '', initials, initialsBar: `${initials[0] || ''}|${initials[1] || ''}`,
        date: formatWeddingDate(wedding.wedding_date), dateCompact: formatWeddingDate(wedding.wedding_date, { month: '2-digit', day: '2-digit', year: '2-digit' }).replaceAll('/', '.'),
        dateNumeric: validDate ? [String(date.getDate()).padStart(2, '0'), String(date.getMonth() + 1).padStart(2, '0'), date.getFullYear()].join('.') : '',
        dateShort: validDate ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '',
        month: validDate ? date.toLocaleDateString('en-US', { month: 'long' }) : '', day: validDate ? String(date.getDate()) : '', year: validDate ? String(date.getFullYear()) : '',
        time: wedding.wedding_time || '', venue: wedding.venue_name || '', address: wedding.venue_address || '',
        dateVenue: [formatWeddingDate(wedding.wedding_date), wedding.venue_name].filter(Boolean).join(' | '),
        destination: (wedding.venue_address || wedding.venue_name || '').split(',').slice(-2).join(',').trim(),
        deadline: !wedding.is_thank_you_mode && wedding.rsvp_deadline ? `Please reply by ${formatWeddingDate(wedding.rsvp_deadline)}` : '',
        quote: wedding.quote || '', story: wedding.story || '', hashtag: wedding.hashtag || '',
    };
    return values[binding || ''] || '';
}

/** Play the reference's decorative film only while it is visible and motion is welcome. */
function ReferenceVideo({ layer, active, style }: { layer: CanvaLayer; active: boolean; style: CSSProperties }) {
    const ref = useRef<HTMLVideoElement>(null);
    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        let visible = false;
        const update = () => {
            if (active && visible && !preference.matches && !document.hidden) {
                // A poster remains visible when the browser declines decorative playback.
                void video.play().catch(() => {});
            } else video.pause();
        };
        const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; update(); });
        observer.observe(video);
        preference.addEventListener('change', update);
        document.addEventListener('visibilitychange', update);
        update();
        return () => { observer.disconnect(); preference.removeEventListener('change', update); document.removeEventListener('visibilitychange', update); video.pause(); };
    }, [active, layer.src]);
    return <video ref={ref} data-canva-video src={layer.src} poster={layer.poster} muted loop playsInline preload="none" aria-hidden="true" style={style} />;
}

function ReferenceCountdown({ wedding, layer }: { wedding: Wedding; layer: CanvaLayer }) {
    const { timeLeft, isPast } = useCountdown(wedding.wedding_date, wedding.wedding_time);
    if (!wedding.wedding_date || wedding.is_thank_you_mode || isPast) return null;
    return <div data-reference-countdown className={styles.referenceCountdown} style={{ color: layer.color, fontSize: Math.min(layer.w / 7.1, 70) }} aria-label="Time until our wedding">
        {Object.entries(timeLeft).map(([label, value]) => <div key={label}><strong>{String(value).padStart(2, '0')}</strong><span>{label}</span></div>)}
    </div>;
}

function TextLayer({ layer, wedding }: { layer: CanvaLayer; wedding: Wedding }) {
    const ref = useRef<HTMLSpanElement>(null);
    const wording = layer.binding === 'invitationWording' || layer.binding === 'welcomeHeading';
    const displayText = wording
        ? invitationNotes(wedding)[layer.binding === 'invitationWording' ? 'invitation wording' : 'welcome message'] || layer.text || ''
        : layer.binding === 'invitationHeading'
            ? wedding.is_thank_you_mode ? 'Thank you' : wedding.is_save_the_date ? 'Save the date' : layer.text || ''
            : layer.content ? referenceContent(layer, wedding) : layer.binding ? textValue(layer.binding, wedding) : layer.text || '';
    const value = displayText === '\uE053n\uE030' && wedding.font_style && wedding.font_style !== 'Calligraphy' ? 'and' : displayText;
    const leadingSpace = (layer.leadingLines || 0) * (layer.lineHeight || (layer.fontSize || 20) * 1.3);
    const design = getCanvaWeddingDesign(wedding);
    const customAccent = design && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase();
    const celebration = design && 'collection' in design && design.collection === 'celebration';
    const fidelityName = (celebration || (design && 'stationery' in design) || ['cinematic-passport-to-always', 'cinematic-confetti-post', 'cinematic-the-vow-gazette'].includes(design?.id || '')) && ['names', 'bride', 'groom', 'brideAmpSuffix', 'groomAmp'].includes(layer.binding || '');
    const title = getSectionTitleStyle(wedding);
    const singleLine = layer.fit === 'width' && !(celebration && layer.binding === 'names' && value.length > 28);
    const titleOverride = fidelityName && Boolean(wedding.section_title_font_style && wedding.section_title_font_style !== 'default');
    const rgb = layer.color?.match(/\d+/g)?.slice(0, 3).map(Number) || [];
    const isAccent = celebration ? layer.color === design.accent || fidelityName : rgb.length === 3 && Math.max(...rgb) - Math.min(...rgb) > 25;
    useEffect(() => {
        const node = ref.current;
        if (!node) return;
        let cancelled = false;
        const fit = () => {
            if (cancelled || !node.clientWidth || !node.clientHeight) return;
            const maximum = layer.fontSize || 20;
            const leading = (layer.lineHeight || maximum * 1.3) / maximum;
            const apply = (size: number) => {
                node.style.fontSize = `${size}px`;
                node.style.lineHeight = `${size * leading}px`;
                node.style.letterSpacing = `${(layer.letterSpacing || 0) * size / maximum}px`;
            };
            apply(maximum);
            const fits = () => node.scrollWidth <= node.clientWidth + 1 && (singleLine || node.scrollHeight <= node.clientHeight + 2);
            if (fits()) return;
            // Bound the layout measurements while fitting names into their artwork slot.
            let low = maximum * (singleLine || celebration ? .2 : .48), high = maximum;
            for (let attempt = 0; attempt < 7; attempt += 1) {
                const size = (low + high) / 2; apply(size);
                if (!fits()) high = size;
                else low = size;
            }
            apply(celebration ? low * .97 : low);
        };
        const observer = new ResizeObserver(fit);
        observer.observe(node);
        document.fonts.addEventListener('loadingdone', fit);
        void document.fonts.ready.then(fit);
        // WebKit can resolve fonts.ready before a newly shown artwork layer swaps fonts.
        if (celebration && node.clientWidth) {
            const style = getComputedStyle(node);
            const font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            void document.fonts.load(font, value).then(() => {
                if (!cancelled) requestAnimationFrame(fit);
            }, fit);
        }
        return () => { cancelled = true; observer.disconnect(); document.fonts.removeEventListener('loadingdone', fit); };
    }, [value, layer.fontSize, layer.lineHeight, layer.letterSpacing, singleLine, celebration, wedding.font_style, wedding.section_title_font_style]);
    if (!value) return null;
    return <span ref={ref} data-canva-text={layer.binding || layer.content?.field || 'label'} className={`${styles.text} ${fidelityName ? title.className : ''}`} style={{ ...(leadingSpace ? { top: leadingSpace, height: `calc(100% - ${leadingSpace}px)` } : {}), whiteSpace: singleLine ? 'pre' : undefined, fontFamily: titleOverride ? 'var(--builder-title-font)' : layer.font, fontSize: layer.fontSize, lineHeight: layer.lineHeight ? `${layer.lineHeight}px` : 1.3, fontWeight: Number(layer.weight) || 400, fontStyle: layer.fontStyle, color: customAccent && (isAccent || (fidelityName && !celebration)) ? wedding.motif_color : layer.color, textAlign: layer.align as CSSProperties['textAlign'], letterSpacing: layer.letterSpacing, textTransform: titleOverride ? undefined : layer.textTransform as CSSProperties['textTransform'], ...(fidelityName && wedding.section_title_color_style && wedding.section_title_color_style !== 'default' && wedding.section_title_color_style !== 'motif' ? title.style : {}) }}>{value}</span>;
}

function ariaLabelForHref(href: string) {
    if (href === '#stay' || href === '#travel') return 'Travel and accommodation';
    if (href === '#music') return 'Play or pause invitation music';
    if (href === '#gift') return 'See wedding gift information';
    if (href === '#venue') return 'See wedding venue directions';
    if (href === '#invitation') return 'Open wedding invitation';
    if (href === '#details' || href === '#page-details') return 'See wedding details';
    if (href === '#story') return 'Read our story';
    if (href === '#envelope') return 'Back to envelope';
    return 'Reply to the wedding invitation';
}

function ReferenceNavigation({ view, hasEnvelope, showRsvp, compact, onNavigate }: {
    view: CanvaView; hasEnvelope: boolean; showRsvp: boolean; compact: boolean;
    onNavigate: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    const links: { label: string; href: string; view: CanvaView }[] = [
        ...(hasEnvelope ? [{ label: 'Welcome Page', href: '#envelope', view: 'envelope' as const }] : []),
        { label: 'Invitation Flatlay', href: '#invitation', view: 'invitation' },
        ...(!compact ? [{ label: 'Details', href: '#page-details', view: 'details' as const }] : []),
        ...(showRsvp ? [{ label: 'RSVP', href: '#page-rsvp', view: 'rsvp' as const }] : []),
    ];
    return <header className={styles.referenceNavigation} onKeyDown={event => {
        if (event.key === 'Escape') { setOpen(false); button.current?.focus(); }
    }}>
        <button ref={button} type="button" aria-label="Wedding navigation" aria-expanded={open} aria-controls="reference-wedding-navigation" onClick={() => setOpen(value => !value)}>☰</button>
        <nav id="reference-wedding-navigation" data-open={open ? 'true' : undefined} aria-label="Primary wedding navigation">
            {links.map(link => <a key={link.href} href={link.href} aria-current={view === link.view ? 'page' : undefined} onClick={event => { setOpen(false); onNavigate(link.href, event); }}>{link.label}</a>)}
        </nav>
    </header>;
}

function SceneLayer({
    layer,
    index,
    href,
    wedding,
    gallery,
    active,
    isExpired,
    onNavigate,
}: {
    layer: CanvaLayer;
    index: number;
    href?: string;
    wedding: Wedding;
    gallery: string[];
    active: boolean;
    isExpired: boolean;
    onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const photosHidden = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false;
    if (layer.kind === 'map' && !wedding.venue_address && !wedding.venue_name) return null;
    if (layer.kind === 'rsvp') return wedding.is_thank_you_mode || wedding.is_save_the_date ? null : <div className={styles.referenceForm} style={{ left: layer.x, top: layer.y, width: layer.w, height: layer.h }}>
        <section id="rsvp" data-wedding-section="rsvp" aria-label="Wedding reply form">
            {isExpired ? <p>RSVP has closed for this celebration.</p> : <RSVPForm weddingId={wedding.id} wedding={{ ...wedding, background_style: 'white', ...(wedding.id === 'preview' ? { rsvp_search_guest_list: false } : {}) }} />}
        </section>
    </div>;
    if (layer.paletteIndex !== undefined) {
        const color = wedding.dress_code
            ? parseDressCodeValue(wedding.dress_code, wedding.motif_color).guests.colors?.[layer.paletteIndex]
            : layer.color;
        if (!color) return null;
        const box = layer.clip || layer;
        return <span data-canva-palette={layer.paletteIndex} className={styles.layer} aria-hidden="true" style={{
            left: box.x, top: box.y, width: box.w, height: box.h, backgroundColor: color,
            ...(layer.maskSrc ? { maskImage: `url("${layer.maskSrc}")`, maskSize: '100% 100%', maskRepeat: 'no-repeat' } : { borderRadius: '50%' }),
        }} />;
    }
    const photo = photosHidden ? '' : layer.photo === 0 ? wedding.hero_image || wedding.couple_photo || gallery[0] : gallery[(layer.photo || 1) - 1] || wedding.couple_photo || wedding.hero_image;
    const venuePhoto = layer.venueRole && !photosHidden ? getWeddingVenues(wedding)[layer.venueRole].photos[0] : undefined;
    const src = layer.photo !== undefined ? photo : venuePhoto || layer.src;
    if (layer.kind === 'image' && !src) return null;
    const targetHref = href || layer.href;
    if (targetHref === '#music' && (!wedding.background_music_enabled || !toSafeHttpUrl(wedding.background_music_url))) return null;
    if (wedding.is_save_the_date && (targetHref === '#page-details' || targetHref === '#story')) {
        const design = getCanvaWeddingDesign(wedding);
        if (design && 'collection' in design && design.collection === 'celebration') return null;
    }
    if ((wedding.is_thank_you_mode || wedding.is_save_the_date) && (targetHref === '#rsvp' || targetHref === '#page-rsvp')) return null;
    const clip = layer.clip;
    const box = clip || layer;
    const artworkTransform = `${layer.rotate ? `rotate(${layer.rotate}deg)` : ''}${layer.flipY ? ' scaleY(-1)' : ''}`.trim() || undefined;
    const frameTransform = clip ? `${clip.rotate ? `rotate(${clip.rotate}deg)` : ''}${clip.flipY ? ' scaleY(-1)' : ''}`.trim() || undefined : artworkTransform;
    const mediaStyle: CSSProperties = { position: 'absolute', width: layer.w, height: layer.h, left: layer.x - box.x, top: layer.y - box.y, maxWidth: 'none', objectFit: 'cover', transform: clip ? artworkTransform : undefined };
    const portrait = layer.photoFrame ? <div style={mediaStyle}>
        {/* The measured paper surround stays separate from the couple's editable photograph. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-canva-artwork src={layer.photoFrame.src} alt="" aria-hidden="true" loading="lazy" decoding="async" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        <SafeWeddingImage src={src!} alt={`${wedding.bride_name} and ${wedding.groom_name}`} style={{ position: 'absolute', left: `${layer.photoFrame.x * 100}%`, top: `${layer.photoFrame.y * 100}%`, width: `${layer.photoFrame.w * 100}%`, height: `${layer.photoFrame.h * 100}%`, objectFit: 'cover' }} />
    </div> : <SafeWeddingImage src={src!} alt={`${wedding.bride_name} and ${wedding.groom_name}`} style={mediaStyle} />;
    const content = layer.kind === 'countdown' ? <ReferenceCountdown wedding={wedding} layer={layer} /> : layer.kind === 'map' ? <iframe title="Wedding venue map" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${encodeURIComponent(wedding.venue_address || wedding.venue_name || '')}&output=embed`} style={{ width: '100%', height: '100%', border: 0 }} /> : layer.kind === 'text' ? <TextLayer layer={layer} wedding={wedding} /> : layer.kind === 'video' ? <ReferenceVideo layer={layer} active={active} style={mediaStyle} /> : layer.photo !== undefined ? portrait :
        // Decorative layers use real, local artwork; never contain wedding copy.
        // eslint-disable-next-line @next/next/no-img-element
        <img data-canva-artwork src={src} alt="" aria-hidden="true" decoding="async" loading="lazy" style={{ position: 'absolute', width: layer.w, height: layer.h, left: layer.x - box.x, top: layer.y - box.y, maxWidth: 'none', transform: clip ? artworkTransform : undefined }} />;
    return <div data-canva-layer={index} data-canva-photo={layer.photo} className={styles.layer} style={{ left: box.x, top: box.y, width: box.w, height: box.h, opacity: layer.opacity, transform: frameTransform, ...(clip ? { overflow: 'hidden', borderRadius: clip.radius } : {}), ...(layer.maskSrc ? { maskImage: `url('${layer.maskSrc}')`, maskSize: '100% 100%', maskRepeat: 'no-repeat' } : {}) }}>
        {targetHref ? <a href={targetHref} onClick={event => onNavigate?.(targetHref, event)} data-canva-hotspot={targetHref.replace(/^#/, '')} className={styles.artLink} aria-label={targetHref.startsWith('#reference-') || targetHref.startsWith('#casa-page-') ? layer.text || 'Wedding details' : ariaLabelForHref(targetHref)}>{content}</a> : content}
    </div>;
}

function parseInvitationImages(value?: string) {
    if (!value) return [];
    try {
        const items: unknown = value.trim().startsWith('[') ? JSON.parse(value) : [value];
        return Array.isArray(items) ? items.filter((item): item is string => typeof item === 'string' && Boolean(toSafeHttpUrl(item))) : [];
    } catch { return []; }
}

type FooterStyle = 'botanical' | 'editorial' | 'luxury' | 'destination' | 'zen';

function getFooterPresentation(designId: string, templateId: string): { style: FooterStyle; divider?: string } {
    if (designId === 'midnight-velvet') return { style: 'luxury', divider: '/templates/elements/accents/divider-stars-v1.webp' };
    if (['old-money-black', 'old-money-olive', 'old-money-burgundy', 'old-money-black-invitation', 'chinoiserie-toile'].includes(designId) || templateId === 'luxury') {
        return { style: 'luxury', divider: '/templates/elements/accents/divider-crest-v1.webp' };
    }
    if (designId === 'kyoto-washi') return { style: 'zen', divider: '/templates/elements/accents/sakura-v1.webp' };
    if (designId === 'parisian-bow') return { style: 'zen', divider: '/templates/elements/accents/ribbon-v1.webp' };
    if (['boarding-pass', 'beach', 'marisol', 'sofia-gold', 'sofia-card'].includes(designId) || ['elopement', 'pearl-coastal', 'riviera'].includes(templateId)) {
        return { style: 'destination', divider: '/templates/elements/accents/divider-coastal-v1.webp' };
    }
    if (['wedding-gazette', 'polaroid-keepsake', 'cloe', 'ella', 'dora', 'ambra'].includes(designId) || ['vogue', 'film', 'editorial', 'editorial-romance', 'minimal', 'elegance'].includes(templateId)) {
        return { style: 'editorial' };
    }
    return { style: 'botanical', divider: '/templates/elements/accents/divider-botanical-v1.webp' };
}

function CanvaCountdown({ weddingDate, weddingTime }: { weddingDate?: string; weddingTime?: string }) {
    const { timeLeft, isPast } = useCountdown(weddingDate || '', weddingTime);
    if (!weddingDate || isPast) return null;
    return (
        <section className={styles.countdownStrip} data-canva-countdown aria-label="Wedding countdown">
            <p className={styles.countdownLabel}>Counting down to our forever</p>
            <div className={styles.countdownGrid} style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
                <div><strong>{timeLeft.days}</strong><span>Days</span></div>
                <div><strong>{timeLeft.hours}</strong><span>Hours</span></div>
                <div><strong>{timeLeft.minutes}</strong><span>Minutes</span></div>
                <div><strong>{timeLeft.seconds}</strong><span>Seconds</span></div>
            </div>
        </section>
    );
}

function CanvaVenueDetails({ wedding }: { wedding: Wedding }) {
    const [message, setMessage] = useState('');
    const title = getSectionTitleStyle(wedding);
    useEffect(() => { if (!message) return; const timer = window.setTimeout(() => setMessage(''), 2500); return () => window.clearTimeout(timer); }, [message]);
    const venues = getWeddingVenues(wedding).available;
    const calendarLinks = !wedding.is_thank_you_mode ? buildSmartCalendarLinks(wedding) : null;
    return <section id="details" data-wedding-section="details" className={styles.venueSection}>
        <h2 className={title.className} style={title.style}>Wedding Details</h2>
        <p className={styles.venueDate}>{formatWeddingDate(wedding.wedding_date)}{wedding.wedding_time ? ` · ${wedding.wedding_time}` : ''}</p>
        {calendarLinks && (
            <div className={styles.calendarActions} data-canva-calendar>
                <a href={calendarLinks.google} target="_blank" rel="noopener noreferrer">Add to Google Calendar</a>
                <a href={calendarLinks.apple} download="wedding-invitation.ics">Apple / .ics</a>
                <a href={calendarLinks.outlook} target="_blank" rel="noopener noreferrer">Outlook</a>
            </div>
        )}
        <div className={styles.venues}>{venues.map(venue => <article key={venue.role} data-wedding-card data-wedding-venue={venue.role} className={styles.venueCard}><h3>{venue.label}</h3>{venue.name && <p className={styles.venueName}>{venue.name}</p>}{venue.time && <p>{venue.time}</p>}{venue.address && <p>{venue.address}</p>}{venue.photos.map((src, index) => <SafeWeddingImage key={index} src={src} alt={`${venue.label} venue ${index + 1}`} className="mt-3 w-full rounded-lg object-cover" loading="lazy" />)}<div>{venue.directions && <a href={venue.directions} target="_blank" rel="noopener noreferrer">Directions</a>}{(venue.address || venue.name) && <button type="button" onClick={() => { void copyToClipboard(venue.address || venue.name).then(success => setMessage(success ? 'Address copied.' : 'Could not copy. Please select the address.')).catch(() => setMessage('Could not copy. Please select the address.')); }}>Copy address</button>}</div></article>)}</div>
        <p role="status">{message}</p>
    </section>;
}

function NativeRegion({ region, wedding, gallery }: { region: CanvaRegion; wedding: Wedding; gallery: string[] }) {
    const faqs = parseFAQItems(wedding.faq_items);
    const title = getSectionTitleStyle(wedding);
    const travel = faqs.filter(item => isSofiaTravelQuestion(item.question));
    const isTravel = region.kind === 'travel' || region.kind === 'stay';
    if (isTravel && !travel.length && !wedding.contact_person) return null;
    if (region.kind === 'story') {
        const storyPhoto = getInvitationCouplePhoto(wedding, gallery);
        return <section id="bio" className={styles.story}><h2 className={title.className} style={title.style}>{region.heading || 'Our story'}</h2>{wedding.quote && <blockquote>{wedding.quote}</blockquote>}{wedding.story && <p>{wedding.story}</p>}{storyPhoto && <SafeWeddingImage src={storyPhoto} alt={`${wedding.bride_name} and ${wedding.groom_name}`} />}</section>;
    }
    if (region.kind === 'details') return <CanvaVenueDetails wedding={wedding} />;
    if (region.kind === 'gift') return <GiftSection wedding={wedding} id="gift" />;
    if (region.kind === 'attire') return <AttireSection wedding={wedding} id="attire" />;
    if (region.kind === 'timeline') return <TimelineSection wedding={wedding} timeline={wedding.program_timeline || ''} id="timeline" />;
    if (region.kind === 'faq') return <FAQSection wedding={wedding} faqItems={faqs.filter(item => !isSofiaTravelQuestion(item.question))} id="faq" />;
    if (isTravel) return <section id={region.kind === 'stay' ? 'stay' : 'travel'} className={styles.travel}><h2 className={title.className} style={title.style}>{region.heading || 'Travel + Stay'}</h2>{travel.map(item => <article key={item.question}><h3>{item.question}</h3><p>{item.answer}</p></article>)}{wedding.contact_person && <p>{wedding.contact_person}</p>}</section>;
    return null;
}

function Region({
    region,
    pageView,
    active,
    openingEnvelope,
    continuous,
    hasEnvelope,
    hasStory,
    isExpired,
    wedding,
    gallery,
    onNavigate,
}: {
    region: CanvaRegion;
    pageView: CanvaView;
    active: boolean;
    openingEnvelope?: boolean;
    continuous?: boolean;
    hasEnvelope: boolean;
    hasStory: boolean;
    isExpired: boolean;
    wedding: Wedding;
    gallery: string[];
    onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(region.width);
    useEffect(() => {
        if (!ref.current) return;
        const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width));
        observer.observe(ref.current);
        return () => observer.disconnect();
    }, []);
    const scale = width / region.width;
    const fluid = region.kind !== 'scene';
    const fontOverride = wedding.font_style && wedding.font_style !== 'Calligraphy';
    const design = getCanvaWeddingDesign(wedding);
    const fidelityRegion = ['cinematic-passport-to-always', 'cinematic-confetti-post', 'cinematic-the-vow-gazette'].includes(design?.id || '');
    const sourceEnvelope = pageView === 'envelope' && ['cinematic-passport-to-always', 'cinematic-confetti-post'].includes(design?.id || '');
    const customAccent = design && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase();
    const backgroundChannels = region.background.match(/\d+/g)?.slice(0,3).map(Number) || [];
    const tintedBackground = fidelityRegion && customAccent && backgroundChannels.length === 3 && Math.max(...backgroundChannels) - Math.min(...backgroundChannels) > 25 ? `color-mix(in srgb, ${wedding.motif_color} 18%, white)` : region.background;
    const titleOverride = wedding.section_title_font_style && wedding.section_title_font_style !== 'default';
    const layerHrefs = useMemo(
        () => resolveCanvaRegionHrefs(region, pageView, { continuous, hasEnvelope, hasStory }),
        [region, pageView, continuous, hasEnvelope, hasStory]
    );
    const layerMotions = useMemo(
        () => region.layers.map((layer, index) => resolveCanvaLayerMotion(layer, region, pageView, index)),
        [region, pageView]
    );
    useEffect(() => {
        if (!active || !ref.current) return;
        const root = ref.current;
        if (fluid) return observeInvitationSections(root, `.${styles.nativeBody}`);
        return observeInvitationMotion(Array.from(root.querySelectorAll<HTMLElement>('[data-canva-layer]')).flatMap(element => {
            const motion = layerMotions[Number(element.dataset.canvaLayer)];
            return motion ? [{ element, motion }] : [];
        }));
    }, [active, fluid, layerMotions]);
    return <div ref={ref} id={region.anchor} data-canva-region={region.kind} data-canva-source-region={region.id} data-canva-opening={pageView === 'envelope' && openingEnvelope ? 'true' : undefined} className={fluid ? styles.fluid : styles.region} style={{ backgroundColor: wedding.background_style && wedding.background_style !== 'gradient' && !['cinematic-passport-to-always', 'cinematic-confetti-post', 'cinematic-the-vow-gazette'].includes(wedding.template_style || '') ? 'var(--builder-paper)' : tintedBackground, ...(fluid ? { '--canva-region-heading': titleOverride ? 'var(--builder-title-font)' : fontOverride ? 'var(--builder-heading-font)' : region.headingFont, '--canva-region-body': fontOverride ? 'var(--builder-body-font)' : region.bodyFont, '--canva-region-ink': customAccent ? wedding.motif_color : region.headingColor, '--canva-body-ink': region.bodyColor } : { height: sourceEnvelope ? '100svh' : region.height * scale }) } as CSSProperties}>
        <div className={styles.canvas} aria-hidden={fluid || undefined} style={{ width: region.width, height: region.height, top: sourceEnvelope ? `calc(50% - ${region.height * scale / 2}px)` : undefined, transform: `scale(${scale})` }}>{region.layers.map((layer, index) => <SceneLayer key={index} layer={layer} index={index} href={layerHrefs[index]} wedding={wedding} gallery={gallery} active={active} isExpired={isExpired} onNavigate={onNavigate} />)}</div>
        {pageView === 'envelope' && region.kind === 'scene' && (
            <a
                href="#invitation"
                onClick={event => onNavigate?.('#invitation', event)}
                data-canva-open-envelope
                className={styles.envelopeStageLink}
                aria-label="Open wedding invitation"
            >
                <span className={styles.envelopeCta}>Open Invitation →</span>
            </a>
        )}
        {fluid && <div className={styles.nativeBody}><NativeRegion region={region} wedding={wedding} gallery={gallery} /></div>}
    </div>;
}

export default function CanvaWeddingTemplate({ wedding, gallery, isExpired }: TemplateProps) {
    const rootRef = useRef<HTMLDivElement>(null);
    const design = getCanvaWeddingDesign(wedding);
    const fidelity = ['cinematic-passport-to-always', 'cinematic-confetti-post', 'cinematic-the-vow-gazette'].includes(wedding.template_style || '');
    const celebration = design && 'collection' in design && design.collection === 'celebration';
    const compact = getInvitationContentContract(wedding.template_style || '')?.format === 'save-the-date' || Boolean((fidelity || celebration) && wedding.is_save_the_date);
    const [loaded, setLoaded] = useState<CanvaScene | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [mobile, setMobile] = useState(false);
    const [hash, setHash] = useState('');
    const [navSeq, setNavSeq] = useState(0);
    const [openingEnvelope, setOpeningEnvelope] = useState(false);
    const [hashtagCopied, setHashtagCopied] = useState('');
    const [review, setReview] = useState(false);
    const envelopeTimerRef = useRef<number | null>(null);
    useEffect(() => {
        if (!hashtagCopied) return;
        const timer = window.setTimeout(() => setHashtagCopied(''), 2500);
        return () => window.clearTimeout(timer);
    }, [hashtagCopied]);
    useEffect(() => {
        if (!design) return;
        const controller = new AbortController();
        fetch(`/templates/canva-pages/${design.id}/layout.json?v=${CANVA_LAYOUT_REVISION}`, { signal: controller.signal }).then(response => { if (!response.ok) throw Error('Design unavailable'); return response.json() as Promise<CanvaScene>; }).then(scene => { setLoaded(scene); setLoadError(false); }).catch(error => { if (error.name !== 'AbortError') setLoadError(true); });
        return () => controller.abort();
    }, [design]);
    useEffect(() => {
        const media = window.matchMedia('(max-width: 639px)');
        const resize = () => setMobile(media.matches);
        const navigate = () => { if (envelopeTimerRef.current) window.clearTimeout(envelopeTimerRef.current); setOpeningEnvelope(false); setHash(location.hash); setReview(new URLSearchParams(location.search).get('review') === '1'); };
        resize(); navigate(); media.addEventListener('change', resize); window.addEventListener('hashchange', navigate);
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'REPLAY_ENTRANCE') {
                setOpeningEnvelope(false);
                if (window.location.hash !== '#envelope') window.location.hash = '#envelope';
                setHash('#envelope');
                setNavSeq(seq => seq + 1);
            }
        };
        window.addEventListener('message', onMessage);
        return () => {
            media.removeEventListener('change', resize);
            window.removeEventListener('hashchange', navigate);
            window.removeEventListener('message', onMessage);
            if (envelopeTimerRef.current) window.clearTimeout(envelopeTimerRef.current);
        };
    }, []);
    const scene = loaded?.id === design?.id ? loaded : null;
    const anchorView = scene?.variants[mobile ? 'mobile' : 'desktop'].find(page => page.sections.some(region => region.anchor === hash.slice(1)))?.view;
    const requestedView = anchorView || canvaViewForHash(hash, scene?.entry || 'invitation');
    const view = wedding.is_thank_you_mode && !hash ? compact || scene?.continuous ? 'invitation' : 'details' : compact && !['envelope', 'invitation'].includes(requestedView) ? 'invitation' : scene?.continuous && ((!celebration && requestedView === 'details') || requestedView === 'rsvp') ? 'invitation' :
        requestedView === 'envelope' && scene && !scene.variants[mobile ? 'mobile' : 'desktop'].some(page => page.view === 'envelope') ? scene.entry : requestedView;
    const handleNavigate = useCallback((href: string, event: MouseEvent<HTMLAnchorElement>) => {
        if (!href.startsWith('#')) return;
        event.preventDefault();
        if (href === '#music') { document.querySelector<HTMLButtonElement>('button[aria-label="Play invitation music"],button[aria-label="Pause invitation music"]')?.click(); return; }
        if (envelopeTimerRef.current) window.clearTimeout(envelopeTimerRef.current);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const commit = () => {
            if (window.location.hash !== href) {
                window.location.hash = href;
            }
            setHash(href);
            setNavSeq(seq => seq + 1);
        };
        if (view === 'envelope' && href === '#invitation' && !reduced) {
            setOpeningEnvelope(true);
            if (envelopeTimerRef.current) window.clearTimeout(envelopeTimerRef.current);
            envelopeTimerRef.current = window.setTimeout(() => {
                setOpeningEnvelope(false);
                commit();
            }, 340);
            return;
        }
        setOpeningEnvelope(false);
        commit();
    }, [view]);
    useEffect(() => {
        if (!scene || review) return;
        // Finish page changes before the next tap. Only in-page anchors need
        // to wait for the scene to resize before scrolling to their content.
        if (celebration && !hash) {
            window.scrollTo({ top: 0, behavior: 'instant' });
            return;
        }
        const pageTarget = hash && document.getElementById(hash.slice(1));
        if (celebration && pageTarget && pageTarget.hasAttribute('data-canva-page') && !pageTarget.hidden) {
            pageTarget.scrollIntoView({ block: 'start', behavior: 'instant' });
            pageTarget.focus({ preventScroll: true });
            return;
        }
        const timer = window.setTimeout(() => {
            const targetId = hash.slice(1);
            const target = targetId ? document.getElementById(targetId)
                || (targetId === 'stay' ? document.getElementById('travel') : null) : null;
            if (target) {
                // A guest may have started using a field before this delayed navigation settles.
                // Keep their focus and scroll position instead of jumping back to the section.
                if (document.activeElement !== target && target.contains(document.activeElement)) return;
                target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                target.tabIndex = -1;
                target.focus({ preventScroll: true });
            } else {
                window.scrollTo({ top: 0, behavior: 'auto' });
            }
        }, 80);
        return () => window.clearTimeout(timer);
    }, [hash, view, scene, review, navSeq, celebration]);
    useEffect(() => {
        if (!scene || review || !rootRef.current) return;
        return observeInvitationSections(rootRef.current, `.${styles.extras} section, .${styles.footer}`);
    }, [scene, view, review, mobile]);
    if (!design) return null;
    if (!scene) return <div className={styles.loading} role={loadError ? 'alert' : 'status'}>{loadError ? <>This invitation could not load. <button type="button" onClick={() => location.reload()}>Try again</button></> : `Loading ${design.name}…`}</div>;
    const photosHidden = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false;
    const photos = photosHidden ? [] : gallery;
    const invites = parseInvitationImages(wedding.invitation_image);
    const faqs = parseFAQItems(wedding.faq_items);
    const hasTravel = faqs.some(item => isSofiaTravelQuestion(item.question)) || Boolean(wedding.contact_person);
    const variantPages = scene.variants[mobile ? 'mobile' : 'desktop'];
    const pages = celebration && compact
        ? variantPages.filter(page => page.view === 'invitation' || page.view === 'envelope')
        : variantPages;
    const invitation = variantPages.find(page => page.view === 'invitation')?.sections[0];
    const stationery = 'stationery' in design ? invitation?.layers[0]?.src : undefined;
    const hasEnvelope = scene.entry === 'envelope' || pages.some(page => page.view === 'envelope');
    const hasStory = !compact && pages.some(page => page.view === 'story');
    const detailsHref = !celebration && (scene.presentation === 'reference' || scene.continuous) ? '#details' : '#page-details';
    const hasReferenceDetails = scene.variants[mobile ? 'mobile' : 'desktop'].some(page => page.view === 'details' && page.sections.some(region => region.kind === 'scene'));
    const hasReferenceRsvp = pages.some(page => page.sections.some(region => region.layers.some(layer => layer.kind === 'rsvp')));
    const showReferenceTools = view === 'details' || view === 'story' || review || scene.presentation !== 'reference' || !hasReferenceDetails || /^#(?:details|attire|timeline|gift|faq|travel|venue|entourage|guestbook|invitation-images)$/.test(hash);
    const coupleLabel = `${getFirstName(wedding.bride_name)} & ${getFirstName(wedding.groom_name)}`;
    const isDarkPaper = ['#141826', '#610d22'].includes(design.paper.toLowerCase()) && (!wedding.background_style || wedding.background_style === 'gradient');
    const nativeWedding: Wedding = isDarkPaper ? wedding : { ...wedding, template: 'classic', background_style: wedding.background_style || 'paper' };
    const hasVenue = getWeddingVenues(wedding).available.length > 0;
    const hasAttire = Boolean(wedding.dress_code || wedding.motif_color);
    const hasTimeline = Boolean(wedding.program_timeline?.trim());
    const hasGift = Boolean(wedding.gift_bank || wedding.gift_account_number || wedding.gift_qr_image ||
        [wedding.gift_registry_links, wedding.payment_links, wedding.cash_funds].some(value => {
            try {
                const entries = typeof value === 'string' ? JSON.parse(value || '[]') : value;
                return Array.isArray(entries) && entries.length > 0;
            } catch { return false; }
        }));
    const hasNonTravelFaq = faqs.some(item => !isSofiaTravelQuestion(item.question) && !isInvitationContentNote(item.question));
    const compactCalendarUrl = compact && !wedding.is_thank_you_mode ? buildSmartCalendarLinks(wedding)?.google : undefined;
    const cleanHashtag = wedding.hashtag?.trim().replace(/^#/, '');
    const title = getSectionTitleStyle(wedding);
    const footerPresentation = getFooterPresentation(design.id, design.templateId);
    const footerAccent = wedding.motif_color || design.accent;
    const footerInitials = (wedding.logo_initials || `${getFirstName(wedding.bride_name)[0] || ''}${getFirstName(wedding.groom_name)[0] || ''}`).replace(/[\s+&]/g, '');
    return <div ref={rootRef} onSubmitCapture={(fidelity || celebration) && wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined} data-canva-custom-accent={fidelity && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase() ? 'true' : undefined} data-canva-fidelity={fidelity ? 'true' : undefined} data-canva-wedding={design.id} data-canva-stationery={stationery ? 'true' : undefined} data-canva-collection={celebration ? 'celebration' : undefined} data-canva-reference={scene.presentation === 'reference' ? 'true' : undefined} data-canva-source-navigation={scene.navigation ? 'true' : undefined} data-canva-view={view} data-canva-dark={isDarkPaper ? 'true' : undefined} data-canva-title-gradient={wedding.section_title_color_style && !['default', 'motif'].includes(wedding.section_title_color_style) ? 'true' : undefined} data-canva-custom-font={wedding.font_style && wedding.font_style !== 'Calligraphy' ? 'true' : undefined} className={styles.root} style={{ '--canva-accent': footerAccent, ...(stationery ? { '--stationery-sheet': `url("${stationery}")` } : {}), ...(fidelity ? { '--primary':footerAccent, '--color-primary':footerAccent, '--wedding-heading':footerAccent } : {}) } as CSSProperties}>
        <link rel="stylesheet" href={scene.fonts} />
        <a className={styles.skipLink} href="#wedding-pages">Skip to wedding navigation</a>
        {!review && scene.presentation === 'reference' && scene.navigation && <ReferenceNavigation compact={compact} view={view} hasEnvelope={hasEnvelope} showRsvp={!compact && !wedding.is_thank_you_mode} onNavigate={handleNavigate} />}
        {!review && scene.presentation !== 'reference' && (
            <header className={styles.topNav} data-canva-topbar>
                <div className={styles.topNavInner}>
                    <a href="#invitation" onClick={event => handleNavigate('#invitation', event)} className={styles.topNavBrand}>
                        {(wedding.logo_initials || (wedding.logo_shape && wedding.logo_shape !== 'minimal')) && (
                            <span className={styles.topNavMonogram} aria-hidden="true">
                                <MonogramMark
                                    initials={wedding.logo_initials}
                                    brideName={wedding.bride_name}
                                    groomName={wedding.groom_name}
                                    shape={wedding.logo_shape}
                                    animation="none"
                                    color={wedding.logo_color || 'currentColor'}
                                    motifColor={wedding.motif_color}
                                    size="sm"
                                />
                            </span>
                        )}
                        <span>{coupleLabel}</span>
                    </a>
                    <nav aria-label="Primary wedding navigation" className={styles.topNavLinks}>
                        {hasEnvelope && (
                            <a href="#envelope" onClick={event => handleNavigate('#envelope', event)} aria-current={view === 'envelope' ? 'page' : undefined}>
                                Envelope
                            </a>
                        )}
                        <a href="#invitation" onClick={event => handleNavigate('#invitation', event)} aria-current={view === 'invitation' ? 'page' : undefined}>
                            Invitation
                        </a>
                        {hasStory && (
                            <a href="#story" onClick={event => handleNavigate('#story', event)} aria-current={view === 'story' ? 'page' : undefined}>
                                Our story
                            </a>
                        )}
                        {!compact && <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)} aria-current={view === 'details' ? 'page' : undefined}>
                            Finer details
                        </a>}
                        {!compact && !wedding.is_thank_you_mode && (
                            <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} aria-current={view === 'rsvp' ? 'page' : undefined} className={styles.topNavRsvp}>
                                RSVP
                            </a>
                        )}
                    </nav>
                </div>
            </header>
        )}
        {!review && wedding.is_save_the_date && !compact && !wedding.is_thank_you_mode && (
            <div className={styles.saveTheDateBar} data-canva-save-the-date>
                Save the Date · {formatWeddingDate(wedding.wedding_date)}{wedding.venue_name ? ` · ${wedding.venue_name}` : ''} · Formal invitation to follow
            </div>
        )}
        {pages.map(page => <div key={page.view} id={page.view === 'details' ? 'page-details' : page.view === 'rsvp' ? 'page-rsvp' : page.view} data-canva-page={page.view} tabIndex={celebration ? -1 : undefined} hidden={!review && page.view !== view}>
            {!fidelity && !review && page.view === 'details' && (
                <nav aria-label="Wedding details sections" className={styles.detailsSubNav} data-canva-details-nav>
                    {hasVenue && <a href="#details" onClick={event => handleNavigate('#details', event)}>Venue</a>}
                    {invites.length > 0 && <a href="#invitation-images" onClick={event => handleNavigate('#invitation-images', event)}>Invitation</a>}
                    {hasTravel && <a href="#travel" onClick={event => handleNavigate('#travel', event)}>Travel</a>}
                    {hasAttire && <a href="#attire" onClick={event => handleNavigate('#attire', event)}>Attire</a>}
                    {hasTimeline && <a href="#timeline" onClick={event => handleNavigate('#timeline', event)}>Timeline</a>}
                    {hasGift && <a href="#gift" onClick={event => handleNavigate('#gift', event)}>Gifts</a>}
                    {hasNonTravelFaq && <a href="#faq" onClick={event => handleNavigate('#faq', event)}>FAQ</a>}
                    {!compact && !wedding.is_thank_you_mode && <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)}>RSVP</a>}
                </nav>
            )}
            {page.sections.map((source, regionIndex) => {
                if ((source.optionalField === 'timeline' && !hasTimeline) || (source.optionalField === 'faq' && !hasNonTravelFaq)) return null;
                const region = resolveReferenceVenueRegion(source, wedding);
                if (celebration && region) region.layers = region.layers.filter(layer =>
                    !(layer.href === '#gift' && !hasGift) &&
                    !(['#travel', '#stay'].includes(layer.href || '') && !hasTravel) &&
                    !(layer.href === '#venue' && !hasVenue));
                const supplement = fidelity && regionIndex === page.sections.length - 1 && (page.view === 'details' || scene.continuous && page.view === 'invitation'); const inlineReply = fidelity && (design.id === 'cinematic-confetti-post' && page.view === 'invitation' && regionIndex === 2 || design.id === 'cinematic-the-vow-gazette' && regionIndex === 5); return region && <div key={region.id} hidden={region.kind !== 'scene' && !showReferenceTools}>
                {supplement && <CanvaFidelityContent wedding={wedding} gallery={photos}/>}
                <Region region={region} pageView={page.view} active={!review && page.view === view && (region.kind === 'scene' || showReferenceTools)} openingEnvelope={openingEnvelope} continuous={scene.continuous} hasEnvelope={hasEnvelope} hasStory={hasStory} wedding={region.kind === 'scene' ? wedding : nativeWedding} gallery={photos} isExpired={isExpired} onNavigate={handleNavigate} />
                {inlineReply && !compact && <CanvaFidelityReply wedding={wedding} isExpired={isExpired}/>}
            </div>; })}
            {!review && scene.presentation !== 'reference' && page.view === 'invitation' && !compact && !wedding.is_thank_you_mode && (
                <CanvaCountdown weddingDate={wedding.wedding_date} weddingTime={wedding.wedding_time} />
            )}
            {!fidelity && page.view === 'details' && showReferenceTools && invites.length > 0 && (
                <section id="invitation-images" className={styles.invitationScans} data-canva-invitation-scans>
                    <h2 className={title.className} style={title.style}>Your Invitation</h2>
                    <div className={styles.invitationScanGrid}>
                        {invites.map((src, index) => (
                            <a key={src} href={src} target="_blank" rel="noopener noreferrer">
                                <SafeWeddingImage src={src} alt={`Wedding invitation ${index + 1}`} />
                            </a>
                        ))}
                    </div>
                </section>
            )}
            {!fidelity && (page.view === 'story' || (!hasStory && (page.view === 'details' || (scene.continuous && page.view === 'invitation')))) && (wedding.teaser_video || photos.length > 0) && <div className={styles.extras}><VideoSection wedding={nativeWedding} id="video" video={wedding.teaser_video} poster={photosHidden ? undefined : wedding.hero_image} template={nativeWedding.template} motifColor={wedding.motif_color} />{photos.length > 0 && <GallerySection wedding={nativeWedding} id="gallery" gallery={photos} template={nativeWedding.template} motifColor={wedding.motif_color} galleryLayout={wedding.gallery_layout} cardStyle={wedding.card_style} />}</div>}
            {!fidelity && !review && (page.view === 'story' || page.view === 'details') && (
                <div className={styles.pageActions} data-canva-page-actions>
                    <a href="#invitation" onClick={event => handleNavigate('#invitation', event)}>← Back to invitation</a>
                    {page.view === 'story' ? (
                        <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)}>Finer details →</a>
                    ) : hasStory ? (
                        <a href="#story" onClick={event => handleNavigate('#story', event)}>Our story</a>
                    ) : null}
                    {!compact && !wedding.is_thank_you_mode && (
                        <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} className={styles.pageActionPrimary}>RSVP now →</a>
                    )}
                </div>
            )}
        </div>)}
        {!fidelity && !compact && <div data-canva-page={hasReferenceRsvp ? undefined : "rsvp"} hidden={!review && view !== 'rsvp' && !(view === 'details' && showReferenceTools) && !(scene.continuous && view === 'invitation')} className={styles.extras}>
            <SharedNewSections wedding={nativeWedding} isExpired={isExpired} id={design.id} showRsvp={!hasReferenceRsvp} />
        </div>}
        {!fidelity && (compact && view === 'invitation' || view === 'details' || wedding.is_thank_you_mode || scene.continuous && view === 'invitation') && <InvitationContentSections wedding={nativeWedding} gallery={photos} designId={wedding.template_style || design.id} native />}
        {compact && !wedding.is_thank_you_mode && view === 'invitation' && (compactCalendarUrl || wedding.contact_person) && <div className={styles.calendarActions} data-invitation-announcement>{compactCalendarUrl && <a href={compactCalendarUrl} target="_blank" rel="noopener noreferrer">Save to calendar</a>}{wedding.contact_person && <p>{wedding.contact_person}</p>}</div>}
        <footer data-wedding-footer data-canva-footer-style={footerPresentation.style} className={styles.footer}>
            <div className={styles.footerInner}>
                {footerPresentation.divider && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={footerPresentation.divider} alt="" aria-hidden="true" loading="lazy" decoding="async" className={styles.footerOrnament} />
                )}
                {footerInitials && (
                    <div className={styles.footerMonogram} aria-hidden="true">
                        {wedding.logo_shape && wedding.logo_shape !== 'minimal' ? (
                            <MonogramMark
                                initials={wedding.logo_initials}
                                brideName={wedding.bride_name}
                                groomName={wedding.groom_name}
                                shape={wedding.logo_shape}
                                animation="none"
                                color={wedding.logo_color || footerAccent}
                                motifColor={footerAccent}
                                size="sm"
                            />
                        ) : (
                            <span>{footerInitials.length === 2 ? `${footerInitials[0]} & ${footerInitials[1]}` : footerInitials}</span>
                        )}
                    </div>
                )}
                <p className={styles.footerNames}>{wedding.bride_name} &amp; {wedding.groom_name}</p>
                <p className={styles.footerMeta}>{formatWeddingDate(wedding.wedding_date)}{wedding.venue_name ? ` · ${wedding.venue_name}` : ''}</p>
                <nav id="wedding-pages" aria-label="Wedding pages" className={styles.footerNav}>
                    {hasEnvelope && <a href="#envelope" onClick={event => handleNavigate('#envelope', event)} aria-current={view === 'envelope' ? 'page' : undefined}>Envelope</a>}
                    <a href="#invitation" onClick={event => handleNavigate('#invitation', event)} aria-current={view === 'invitation' ? 'page' : undefined}>Invitation</a>
                    {hasStory && <a href="#story" onClick={event => handleNavigate('#story', event)} aria-current={view === 'story' ? 'page' : undefined}>Our story</a>}
                    {!compact && <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)} aria-current={view === 'details' ? 'page' : undefined}>Finer details</a>}
                    {!compact && !wedding.is_thank_you_mode && <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} className={styles.footerRsvp}>RSVP</a>}
                </nav>
                <div className={styles.footerExtras}>
                    {cleanHashtag && <button type="button" className={styles.hashtagButton} data-canva-hashtag onClick={() => { void copyToClipboard(`#${cleanHashtag}`).then(ok => setHashtagCopied(ok ? `Copied #${cleanHashtag}` : 'Could not copy hashtag.')).catch(() => setHashtagCopied('Could not copy hashtag.')); }}>#{cleanHashtag}</button>}
                    <button type="button" className={styles.backToTop} onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>Back to top ↑</button>
                </div>
                {hashtagCopied && <p role="status" className={styles.copyToast}>{hashtagCopied}</p>}
                {!wedding.hide_quickweds_branding && <Link href="/" className={styles.footerBrand}>Made with QuickWeds</Link>}
            </div>
        </footer>
        {fidelity && !wedding.hide_quickweds_branding && <footer className="qw-fidelity-brand"><Link href="/">Made with QuickWeds</Link></footer>}
    </div>;
}
