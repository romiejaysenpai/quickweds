'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import type { TemplateProps, Wedding } from '@/types/wedding';
import { CANVA_LAYOUT_REVISION, getCanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { canvaViewForHash, resolveCanvaLayerMotion, resolveCanvaRegionHrefs, type CanvaLayer, type CanvaRegion, type CanvaScene, type CanvaView } from '@/lib/canva-scene';
import { observeInvitationMotion, observeInvitationSections } from '@/lib/invitation-motion';
import { referenceContent } from '@/lib/canva-reference-content';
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
import { isSofiaTravelQuestion } from '@/lib/sofia-sand';
import { formatWeddingDate, getFirstName, SharedNewSections } from './shared';
import styles from './CanvaWeddingTemplate.module.css';

function textValue(binding: string | undefined, wedding: Wedding) {
    const date = wedding.wedding_date ? new Date(`${wedding.wedding_date.slice(0, 10)}T12:00:00`) : null;
    const validDate = date && !Number.isNaN(date.getTime());
    const bride = getFirstName(wedding.bride_name), groom = getFirstName(wedding.groom_name);
    const initials = (wedding.logo_initials || `${bride[0] || ''}${groom[0] || ''}`).replace(/[\s+&]/g, '');
    const values: Record<string, string> = {
        names: `${wedding.bride_name} & ${wedding.groom_name}`, firstNames: `${bride} & ${groom}`,
        bride: wedding.bride_name, groom: wedding.groom_name, groomAmp: `& ${groom}`, groomAmpBreak: `&\n${groom}`, brideFirst: bride, groomFirst: groom,
        initialOne: initials[0] || '', initialTwo: initials[1] || '', initials,
        date: formatWeddingDate(wedding.wedding_date), dateCompact: formatWeddingDate(wedding.wedding_date, { month: '2-digit', day: '2-digit', year: '2-digit' }).replaceAll('/', '.'),
        month: validDate ? date.toLocaleDateString('en-US', { month: 'long' }) : '', day: validDate ? String(date.getDate()) : '', year: validDate ? String(date.getFullYear()) : '',
        time: wedding.wedding_time || '', venue: wedding.venue_name || '', address: wedding.venue_address || '',
        destination: (wedding.venue_address || wedding.venue_name || '').split(',').slice(-2).join(',').trim(),
        deadline: !wedding.is_thank_you_mode && wedding.rsvp_deadline ? `Please reply by ${formatWeddingDate(wedding.rsvp_deadline)}` : '',
        quote: wedding.quote || '', story: wedding.story || '', hashtag: wedding.hashtag || '',
    };
    return values[binding || ''] || '';
}

function TextLayer({ layer, wedding }: { layer: CanvaLayer; wedding: Wedding }) {
    const ref = useRef<HTMLSpanElement>(null);
    const contentValue = layer.content ? referenceContent(layer, wedding) : layer.binding ? textValue(layer.binding, wedding) : layer.text || '';
    const value = contentValue;
    const leadingSpace = (layer.leadingLines || 0) * (layer.lineHeight || (layer.fontSize || 20) * 1.3);
    const design = getCanvaWeddingDesign(wedding);
    const customAccent = design && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent;
    const rgb = layer.color?.match(/\d+/g)?.slice(0, 3).map(Number) || [];
    const isAccent = rgb.length === 3 && Math.max(...rgb) - Math.min(...rgb) > 25;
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
            const fits = () => node.scrollWidth <= node.clientWidth + 1 && (layer.fit === 'width' || node.scrollHeight <= node.clientHeight + 2);
            if (fits()) return;
            // Bound the layout measurements while fitting names into their artwork slot.
            let low = maximum * (layer.fit === 'width' ? .2 : .48), high = maximum;
            for (let attempt = 0; attempt < 7; attempt += 1) {
                const size = (low + high) / 2; apply(size);
                if (!fits()) high = size;
                else low = size;
            }
            apply(low);
        };
        const observer = new ResizeObserver(fit);
        observer.observe(node);
        document.fonts.addEventListener('loadingdone', fit);
        void document.fonts.ready.then(fit);
        return () => { cancelled = true; observer.disconnect(); document.fonts.removeEventListener('loadingdone', fit); };
    }, [value, layer.fontSize, layer.lineHeight, layer.letterSpacing, layer.fit]);
    if (!value) return null;
    return <span ref={ref} data-canva-text={layer.binding || layer.content?.field || 'label'} className={styles.text} style={{ ...(leadingSpace ? { top: leadingSpace, height: `calc(100% - ${leadingSpace}px)` } : {}), whiteSpace: layer.fit === 'width' ? 'pre' : undefined, fontFamily: layer.font, fontSize: layer.fontSize, lineHeight: layer.lineHeight ? `${layer.lineHeight}px` : 1.3, fontWeight: Number(layer.weight) || 400, fontStyle: layer.fontStyle, color: customAccent && isAccent ? wedding.motif_color : layer.color, textAlign: layer.align as CSSProperties['textAlign'], letterSpacing: layer.letterSpacing, textTransform: layer.textTransform as CSSProperties['textTransform'] }}>{value}</span>;
}

function ariaLabelForHref(href: string) {
    if (href === '#invitation') return 'Open wedding invitation';
    if (href === '#details' || href === '#page-details') return 'See wedding details';
    if (href === '#story') return 'Read our story';
    if (href === '#envelope') return 'Back to envelope';
    return 'Reply to the wedding invitation';
}

function ReferenceNavigation({ view, hasEnvelope, showRsvp, onNavigate }: {
    view: CanvaView; hasEnvelope: boolean; showRsvp: boolean;
    onNavigate: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const [open, setOpen] = useState(false);
    const button = useRef<HTMLButtonElement>(null);
    const links: { label: string; href: string; view: CanvaView }[] = [
        ...(hasEnvelope ? [{ label: 'Welcome Page', href: '#envelope', view: 'envelope' as const }] : []),
        { label: 'Invitation Flatlay', href: '#invitation', view: 'invitation' },
        { label: 'Details', href: '#page-details', view: 'details' },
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
    onNavigate,
}: {
    layer: CanvaLayer;
    index: number;
    href?: string;
    wedding: Wedding;
    gallery: string[];
    onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
    const photosHidden = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false;
    const photo = photosHidden ? '' : layer.photo === 0 ? wedding.hero_image || wedding.couple_photo || gallery[0] : gallery[(layer.photo || 1) - 1] || wedding.couple_photo || wedding.hero_image;
    const src = layer.photo !== undefined ? photo : layer.src;
    if (layer.kind === 'image' && !src) return null;
    const targetHref = href || layer.href;
    if (wedding.is_thank_you_mode && (targetHref === '#rsvp' || targetHref === '#page-rsvp')) return null;
    const clip = layer.clip;
    const box = clip || layer;
    const artworkTransform = `${layer.rotate ? `rotate(${layer.rotate}deg)` : ''}${layer.flipY ? ' scaleY(-1)' : ''}`.trim() || undefined;
    const frameTransform = clip ? `${clip.rotate ? `rotate(${clip.rotate}deg)` : ''}${clip.flipY ? ' scaleY(-1)' : ''}`.trim() || undefined : artworkTransform;
    const content = layer.kind === 'text' ? <TextLayer layer={layer} wedding={wedding} /> : layer.photo !== undefined ? <SafeWeddingImage src={src!} alt={`${wedding.bride_name} and ${wedding.groom_name}`} style={{ position: 'absolute', width: layer.w, height: layer.h, left: layer.x - box.x, top: layer.y - box.y, maxWidth: 'none', objectFit: 'cover', transform: clip ? artworkTransform : undefined }} /> :
        // Decorative layers use real, local artwork; never contain wedding copy.
        // eslint-disable-next-line @next/next/no-img-element
        <img data-canva-artwork src={src} alt="" aria-hidden="true" decoding="async" loading="lazy" style={{ position: 'absolute', width: layer.w, height: layer.h, left: layer.x - box.x, top: layer.y - box.y, maxWidth: 'none', transform: clip ? artworkTransform : undefined }} />;
    return <div data-canva-layer={index} className={styles.layer} style={{ left: box.x, top: box.y, width: box.w, height: box.h, opacity: layer.opacity, transform: frameTransform, ...(clip ? { overflow: 'hidden', borderRadius: clip.radius } : {}), ...(layer.maskSrc ? { maskImage: `url('${layer.maskSrc}')`, maskSize: '100% 100%', maskRepeat: 'no-repeat' } : {}) }}>
        {targetHref ? <a href={targetHref} onClick={event => onNavigate?.(targetHref, event)} data-canva-hotspot={targetHref.replace(/^#/, '')} className={styles.artLink} aria-label={targetHref.startsWith('#reference-') ? layer.text || 'Wedding details' : ariaLabelForHref(targetHref)}>{content}</a> : content}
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

function CanvaCountdown({ weddingDate }: { weddingDate?: string }) {
    const [remaining, setRemaining] = useState<{ days: number; hours: number; minutes: number } | null>(null);
    useEffect(() => {
        if (!weddingDate) return;
        const target = new Date(`${weddingDate.slice(0, 10)}T12:00:00`).getTime();
        if (Number.isNaN(target)) return;
        const update = () => {
            const diff = target - Date.now();
            if (diff <= 0) { setRemaining(null); return; }
            const totalMinutes = Math.floor(diff / 60000);
            const days = Math.floor(totalMinutes / 1440);
            const hours = Math.floor((totalMinutes % 1440) / 60);
            const minutes = totalMinutes % 60;
            setRemaining({ days, hours, minutes });
        };
        update();
        const interval = window.setInterval(update, 60000);
        return () => window.clearInterval(interval);
    }, [weddingDate]);
    if (!remaining) return null;
    return (
        <section className={styles.countdownStrip} data-canva-countdown aria-label="Wedding countdown">
            <p className={styles.countdownLabel}>Counting down to our forever</p>
            <div className={styles.countdownGrid}>
                <div><strong>{remaining.days}</strong><span>Days</span></div>
                <div><strong>{remaining.hours}</strong><span>Hours</span></div>
                <div><strong>{remaining.minutes}</strong><span>Minutes</span></div>
            </div>
        </section>
    );
}

function CanvaVenueDetails({ wedding }: { wedding: Wedding }) {
    const [message, setMessage] = useState('');
    const title = getSectionTitleStyle(wedding);
    useEffect(() => { if (!message) return; const timer = window.setTimeout(() => setMessage(''), 2500); return () => window.clearTimeout(timer); }, [message]);
    const venues = [{ label: 'Ceremony', name: wedding.venue_name, address: wedding.venue_address, link: wedding.maps_link }, ...(wedding.reception_venue_name || wedding.reception_venue_address ? [{ label: 'Reception', name: wedding.reception_venue_name, address: wedding.reception_venue_address, link: wedding.reception_maps_link }] : [])];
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
        <div className={styles.venues}>{venues.map(venue => <article key={venue.label} data-wedding-card className={styles.venueCard}><h3>{venue.label}</h3><p className={styles.venueName}>{venue.name || venue.label}</p>{venue.address && <p>{venue.address}</p>}<div><a href={toSafeHttpUrl(venue.link) || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([venue.name, venue.address].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer">Directions</a><button type="button" onClick={() => { void copyToClipboard(venue.address || venue.name || venue.label).then(success => setMessage(success ? 'Address copied.' : 'Could not copy. Please select the address.')).catch(() => setMessage('Could not copy. Please select the address.')); }}>Copy address</button></div></article>)}</div>
        <p role="status">{message}</p>
    </section>;
}

function NativeRegion({ region, wedding, gallery }: { region: CanvaRegion; wedding: Wedding; gallery: string[] }) {
    const faqs = parseFAQItems(wedding.faq_items);
    const title = getSectionTitleStyle(wedding);
    const travel = faqs.filter(item => isSofiaTravelQuestion(item.question));
    const isTravel = region.kind === 'travel' || region.kind === 'stay';
    if (isTravel && !travel.length && !wedding.contact_person) return null;
    if (region.kind === 'story') return <section id={`bio-${region.id}`} className={styles.story}><h2 className={title.className} style={title.style}>{region.heading || 'Our story'}</h2>{wedding.quote && <blockquote>{wedding.quote}</blockquote>}{wedding.story && <p>{wedding.story}</p>}{gallery[0] && <SafeWeddingImage src={wedding.couple_photo || gallery[0]} alt={`${wedding.bride_name} and ${wedding.groom_name}`} />}</section>;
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
    const customAccent = design && wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent;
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
    return <div ref={ref} id={region.anchor} data-canva-region={region.kind} data-canva-opening={pageView === 'envelope' && openingEnvelope ? 'true' : undefined} className={fluid ? styles.fluid : styles.region} style={{ backgroundColor: wedding.background_style && wedding.background_style !== 'gradient' ? 'var(--builder-paper)' : region.background, ...(fluid ? { '--canva-region-heading': titleOverride ? 'var(--builder-title-font)' : fontOverride ? 'var(--builder-heading-font)' : region.headingFont, '--canva-region-body': fontOverride ? 'var(--builder-body-font)' : region.bodyFont, '--canva-region-ink': customAccent ? wedding.motif_color : region.headingColor, '--canva-body-ink': region.bodyColor } : { height: region.height * scale }) } as CSSProperties}>
        <div className={styles.canvas} aria-hidden={fluid || undefined} style={{ width: region.width, height: region.height, transform: `scale(${scale})` }}>{region.layers.map((layer, index) => <SceneLayer key={index} layer={layer} index={index} href={layerHrefs[index]} wedding={wedding} gallery={gallery} onNavigate={onNavigate} />)}</div>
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
        return () => {
            media.removeEventListener('change', resize);
            window.removeEventListener('hashchange', navigate);
            if (envelopeTimerRef.current) window.clearTimeout(envelopeTimerRef.current);
        };
    }, []);
    const scene = loaded?.id === design?.id ? loaded : null;
    const anchorView = scene?.variants[mobile ? 'mobile' : 'desktop'].find(page => page.sections.some(region => region.anchor === hash.slice(1)))?.view;
    const requestedView = anchorView || canvaViewForHash(hash, scene?.entry || 'invitation');
    const view = scene?.continuous && (requestedView === 'details' || requestedView === 'rsvp') ? 'invitation' :
        requestedView === 'envelope' && scene && !scene.variants[mobile ? 'mobile' : 'desktop'].some(page => page.view === 'envelope') ? scene.entry : requestedView;
    const handleNavigate = useCallback((href: string, event: MouseEvent<HTMLAnchorElement>) => {
        if (!href.startsWith('#')) return;
        event.preventDefault();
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
        const timer = window.setTimeout(() => {
            const targetId = hash.slice(1);
            const target = targetId ? document.getElementById(targetId) : null;
            if (target) {
                target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                target.tabIndex = -1;
                target.focus({ preventScroll: true });
            } else {
                window.scrollTo({ top: 0, behavior: 'auto' });
            }
        }, 80);
        return () => window.clearTimeout(timer);
    }, [hash, view, scene, review, navSeq]);
    useEffect(() => {
        if (!scene || review || !rootRef.current) return;
        return observeInvitationSections(rootRef.current, `.${styles.extras} section, .${styles.footer}`);
    }, [scene, view, review, mobile]);
    if (!design) return null;
    if (!scene) return <div className={styles.loading} role={loadError ? 'alert' : 'status'}>{loadError ? <>This invitation could not load. <button type="button" onClick={() => location.reload()}>Try again</button></> : `Loading ${design.name}…`}</div>;
    const photos = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false ? [] : gallery;
    const invites = parseInvitationImages(wedding.invitation_image);
    const faqs = parseFAQItems(wedding.faq_items);
    const hasTravel = faqs.some(item => isSofiaTravelQuestion(item.question)) || Boolean(wedding.contact_person);
    const pages = scene.variants[mobile ? 'mobile' : 'desktop'];
    const hasEnvelope = scene.entry === 'envelope' || pages.some(page => page.view === 'envelope');
    const hasStory = pages.some(page => page.view === 'story');
    const detailsHref = scene.presentation === 'reference' || scene.continuous ? '#details' : '#page-details';
    const hasReferenceDetails = scene.variants[mobile ? 'mobile' : 'desktop'].some(page => page.view === 'details' && page.sections.some(region => region.kind === 'scene'));
    const showReferenceTools = review || scene.presentation !== 'reference' || !hasReferenceDetails || /^#(?:details|attire|timeline|gift|faq|travel|venue|entourage|guestbook|invitation-images)$/.test(hash);
    const coupleLabel = `${getFirstName(wedding.bride_name)} & ${getFirstName(wedding.groom_name)}`;
    const isDarkPaper = design.paper.toLowerCase() === '#141826' && (!wedding.background_style || wedding.background_style === 'gradient');
    const cleanHashtag = wedding.hashtag?.trim().replace(/^#/, '');
    const title = getSectionTitleStyle(wedding);
    const footerPresentation = getFooterPresentation(design.id, design.templateId);
    const footerAccent = wedding.motif_color || design.accent;
    const footerInitials = (wedding.logo_initials || `${getFirstName(wedding.bride_name)[0] || ''}${getFirstName(wedding.groom_name)[0] || ''}`).replace(/[\s+&]/g, '');
    return <div ref={rootRef} data-canva-wedding={design.id} data-canva-reference={scene.presentation === 'reference' ? 'true' : undefined} data-canva-source-navigation={scene.navigation ? 'true' : undefined} data-canva-view={view} data-canva-dark={isDarkPaper ? 'true' : undefined} data-canva-title-gradient={wedding.section_title_color_style && !['default', 'motif'].includes(wedding.section_title_color_style) ? 'true' : undefined} data-canva-custom-font={wedding.font_style && wedding.font_style !== 'Calligraphy' ? 'true' : undefined} className={styles.root} style={{ '--canva-accent': footerAccent } as CSSProperties}>
        <link rel="stylesheet" href={scene.fonts} />
        <a className={styles.skipLink} href="#wedding-pages">Skip to wedding navigation</a>
        {!review && scene.presentation === 'reference' && scene.navigation && <ReferenceNavigation view={view} hasEnvelope={hasEnvelope} showRsvp={!wedding.is_thank_you_mode} onNavigate={handleNavigate} />}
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
                        <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)} aria-current={view === 'details' ? 'page' : undefined}>
                            Finer details
                        </a>
                        {!wedding.is_thank_you_mode && (
                            <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} aria-current={view === 'rsvp' ? 'page' : undefined} className={styles.topNavRsvp}>
                                RSVP
                            </a>
                        )}
                    </nav>
                </div>
            </header>
        )}
        {!review && wedding.is_save_the_date && !wedding.is_thank_you_mode && (
            <div className={styles.saveTheDateBar} data-canva-save-the-date>
                Save the Date · {formatWeddingDate(wedding.wedding_date)}{wedding.venue_name ? ` · ${wedding.venue_name}` : ''} · Formal invitation to follow
            </div>
        )}
        {pages.map(page => <div key={page.view} id={page.view === 'details' ? 'page-details' : page.view === 'rsvp' ? 'page-rsvp' : page.view} data-canva-page={page.view} hidden={!review && page.view !== view}>
            {!review && page.view === 'details' && (
                <nav aria-label="Wedding details sections" className={styles.detailsSubNav} data-canva-details-nav>
                    <a href="#details" onClick={event => handleNavigate('#details', event)}>Venue</a>
                    {invites.length > 0 && <a href="#invitation-images" onClick={event => handleNavigate('#invitation-images', event)}>Invitation</a>}
                    {hasTravel && <a href="#travel" onClick={event => handleNavigate('#travel', event)}>Travel</a>}
                    <a href="#attire" onClick={event => handleNavigate('#attire', event)}>Attire</a>
                    <a href="#timeline" onClick={event => handleNavigate('#timeline', event)}>Timeline</a>
                    <a href="#gift" onClick={event => handleNavigate('#gift', event)}>Gifts</a>
                    <a href="#faq" onClick={event => handleNavigate('#faq', event)}>FAQ</a>
                    {!wedding.is_thank_you_mode && <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)}>RSVP</a>}
                </nav>
            )}
            {page.sections.map(region => <div key={region.id} hidden={region.kind !== 'scene' && !showReferenceTools}><Region region={region} pageView={page.view} active={!review && page.view === view && (region.kind === 'scene' || showReferenceTools)} openingEnvelope={openingEnvelope} continuous={scene.continuous} hasEnvelope={hasEnvelope} hasStory={hasStory} wedding={wedding} gallery={photos} onNavigate={handleNavigate} /></div>)}
            {!review && scene.presentation !== 'reference' && page.view === 'invitation' && !wedding.is_thank_you_mode && (
                <CanvaCountdown weddingDate={wedding.wedding_date} />
            )}
            {page.view === 'details' && showReferenceTools && invites.length > 0 && (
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
            {page.view === 'story' && <div className={styles.extras}><VideoSection wedding={wedding} id="video" video={wedding.teaser_video} poster={wedding.hero_image} template={wedding.template} motifColor={wedding.motif_color} />{photos.length > 0 && <GallerySection wedding={wedding} id="gallery" gallery={photos} template={wedding.template} motifColor={wedding.motif_color} galleryLayout={wedding.gallery_layout} cardStyle={wedding.card_style} />}</div>}
            {!review && (page.view === 'story' || page.view === 'details') && (
                <div className={styles.pageActions} data-canva-page-actions>
                    <a href="#invitation" onClick={event => handleNavigate('#invitation', event)}>← Back to invitation</a>
                    {page.view === 'story' ? (
                        <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)}>Finer details →</a>
                    ) : hasStory ? (
                        <a href="#story" onClick={event => handleNavigate('#story', event)}>Our story</a>
                    ) : null}
                    {!wedding.is_thank_you_mode && (
                        <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} className={styles.pageActionPrimary}>RSVP now →</a>
                    )}
                </div>
            )}
        </div>)}
        <div data-canva-page="rsvp" hidden={!review && view !== 'rsvp' && !(view === 'details' && showReferenceTools) && !(scene.continuous && view === 'invitation')} className={styles.extras}>
            <SharedNewSections wedding={wedding} isExpired={isExpired} id={design.id} />
        </div>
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
                    <a href={detailsHref} onClick={event => handleNavigate(detailsHref, event)} aria-current={view === 'details' ? 'page' : undefined}>Finer details</a>
                    {!wedding.is_thank_you_mode && <a href="#rsvp" onClick={event => handleNavigate('#rsvp', event)} className={styles.footerRsvp}>RSVP</a>}
                </nav>
                <div className={styles.footerExtras}>
                    {cleanHashtag && <button type="button" className={styles.hashtagButton} data-canva-hashtag onClick={() => { void copyToClipboard(`#${cleanHashtag}`).then(ok => setHashtagCopied(ok ? `Copied #${cleanHashtag}` : 'Could not copy hashtag.')).catch(() => setHashtagCopied('Could not copy hashtag.')); }}>#{cleanHashtag}</button>}
                    <button type="button" className={styles.backToTop} onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>Back to top ↑</button>
                </div>
                {hashtagCopied && <p role="status" className={styles.copyToast}>{hashtagCopied}</p>}
                <Link href="/" className={styles.footerBrand}>Made with QuickWeds</Link>
            </div>
        </footer>
    </div>;
}
