'use client';

import { Fragment, createElement, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type PointerEvent } from 'react';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import type { PixaroNode, PixaroScene } from '@/lib/pixaro-scene';
import type { TemplateProps } from '@/types/wedding';
import RSVPForm, { type RsvpExtraQuestion } from '@/components/RSVPForm';
import AttireIllustration from '@/components/AttireIllustration';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import GuestBook from '@/components/wedding/GuestBook';
import GiftSection from '@/components/wedding/GiftSection';
import { parseFAQItems } from '@/components/wedding/FAQSection';
import { getAttirePalette, parseDressCodeValue } from '@/lib/dress-code';
import { buildSmartCalendarLinks } from '@/components/wedding/SmartCalendar';
import { copyToClipboard } from '@/lib/client-clipboard';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { getWeddingVenues, isVenueStorageNote, type WeddingVenue } from '@/lib/wedding-venues';
import { useCountdown } from './shared';
import { FONT_STYLE_OVERRIDES } from '@/components/WeddingFontProvider';
import { getWeddingFontVariables } from './TemplateRenderer';
import './CinematicInvitation.css';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import InvitationContentSections from './InvitationContentSections';
import { INVITATION_CONTENT_REVISION, getInvitationCouplePhoto, invitationInitials, isInvitationContentNote } from '@/lib/invitation-content';
import './PixaroInvitation.css';

function formatSwatchLabel(hex?: string) {
  if (!hex) return '';
  if (!hex.startsWith('#')) return hex;
  const presets: Record<string, string> = {
    '#d16c78': 'Dusty Rose', '#8b5e3c': 'Warm Bronze', '#1e2c4d': 'Midnight Navy',
    '#4a3e33': 'Espresso Bark', '#5a3836': 'Burgundy Pearl', '#7a6898': 'Wisteria',
    '#8a4a35': 'Terracotta Rose', '#5e6b3a': 'Olive Leaf', '#b08d57': 'Champagne Gold',
    '#2f4b3c': 'Emerald Forest', '#c9a063': 'Warm Gold', '#1d2330': 'Charcoal Suit',
    '#ffffff': 'Ivory White', '#000000': 'Classic Black',
  };
  return presets[hex.toLowerCase()] || 'Selected palette tone';
}

function scalePx(val: string | number | undefined, factor: number): string | undefined {
  if (val === undefined) return undefined;
  const match = String(val).trim().match(/^(-?[\d.]+)px$/);
  return match ? `${Number(match[1]) * factor}px` : String(val);
}

type Element = Exclude<PixaroNode, string>;
type Context = { section?: string; venue?: WeddingVenue; row?: Record<string, string>; tradition?: Record<string, string>; index?: number; ancestors?: { node: Element; key: string }[] };
const textOf = (node: PixaroNode): string => typeof node === 'string' ? node : node.children.map(textOf).join('');
const attributes: Record<string, string> = { viewbox: 'viewBox', preserveaspectratio: 'preserveAspectRatio', tabindex: 'tabIndex', for: 'htmlFor', 'stroke-width': 'strokeWidth', 'stroke-linecap': 'strokeLinecap', 'stroke-linejoin': 'strokeLinejoin', 'fill-rule': 'fillRule', 'clip-rule': 'clipRule', 'stop-color': 'stopColor', 'stop-opacity': 'stopOpacity', 'clip-path': 'clipPath', 'fill-opacity': 'fillOpacity', 'stroke-opacity': 'strokeOpacity', 'stroke-dasharray': 'strokeDasharray', 'stroke-dashoffset': 'strokeDashoffset', 'xlink:href': 'xlinkHref', playsinline: 'playsInline', crossorigin: 'crossOrigin', 'text-anchor': 'textAnchor', 'font-size': 'fontSize', 'flood-color': 'floodColor', 'flood-opacity': 'floodOpacity', 'dominant-baseline': 'dominantBaseline' };
const svgTags: Record<string, string> = { lineargradient: 'linearGradient', radialgradient: 'radialGradient', clippath: 'clipPath', textpath: 'textPath', foreignobject: 'foreignObject', fedropshadow: 'feDropShadow', fegaussianblur: 'feGaussianBlur', fecolormatrix: 'feColorMatrix', feflood: 'feFlood', fecomposite: 'feComposite', femerge: 'feMerge', femergenode: 'feMergeNode', feoffset: 'feOffset', feblend: 'feBlend', animatetransform: 'animateTransform' };
const reserved = /^(menu|transport|travel|accommodation|welcome event|welcome date|welcome venue|welcome address|welcome time|venue note|gift note|bank code|photo captions|attire guidance|reception time|guest group|invitation wording|welcome message|story moments|traditions|drink choices|day.after event|recovery day|public phone)$/i;

export default function PixaroInvitationTemplate({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getCinematicInvitation(wedding)!;
  const root = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), audio = useRef<HTMLAudioElement>(null);
  const [loaded, setLoaded] = useState<PixaroScene | null>(null), [failed, setFailed] = useState(false), [retry, setRetry] = useState(0), [styled, setStyled] = useState(false);
  const [viewport, setViewport] = useState({ width: 1440, height: 1000 });
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(wedding.is_thank_you_mode ? 'open' : 'closed');
  const [reduced, setReduced] = useState(false), [music, setMusic] = useState(false), [status, setStatus] = useState('');
  const [active, setActive] = useState<Record<string, boolean>>({}), [selected, setSelected] = useState(''), [submitted, setSubmitted] = useState(false), [wishSent, setWishSent] = useState(false);
  const [memory, setMemory] = useState(0), [venueTab, setVenueTab] = useState(0), [deckOffset, setDeckOffset] = useState(0);
  const prefix = `px-${design.slug}--`;
  const cx = (classes = '') => classes.split(/\s+/).filter(Boolean).map(name => prefix + name).join(' ');
  const notes = useMemo(() => parseFAQItems(wedding.faq_items), [wedding.faq_items]);
  const note = (key: string) => notes.find(item => item.question.trim().toLowerCase() === key)?.answer || '';
  const faq = notes.filter(item => !reserved.test(item.question.trim()) && !isVenueStorageNote(item.question) && !isInvitationContentNote(item.question));
  const venues = getWeddingVenues(wedding);
  const attire = parseDressCodeValue(wedding.dress_code, design.accent), palette = getAttirePalette(attire.guests);
  const chosen = palette.includes(selected) ? selected : palette[0] || design.accent;
  const { timeLeft, isPast } = useCountdown(wedding.wedding_date, wedding.wedding_time);
  const calendar = buildSmartCalendarLinks(wedding);
  const hasExtraGifts = Boolean(wedding.gift_qr_image || hasList(wedding.gift_registry_links) || hasList(wedding.cash_funds) || hasList(wedding.payment_links));
  const date = new Date(`${wedding.wedding_date?.slice(0, 10)}T12:00:00`), validDate = Number.isFinite(date.getTime());
  const formatDate = (options: Intl.DateTimeFormatOptions) => validDate ? date.toLocaleDateString('en-GB', options) : '';
  const names = `${wedding.bride_name} & ${wedding.groom_name}`;
  const [brideInitial, groomInitial] = invitationInitials(wedding);
  const destination = (wedding.venue_address || wedding.venue_name || '').split(',').slice(-2).join(',').trim();
  const dateNumeric = validDate ? `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}.${date.getFullYear()}` : '';
  const values: Record<string, string> = {
    bride: wedding.bride_name, groom: wedding.groom_name, names, brideInitial, groomInitial,
    monogram: [brideInitial, groomInitial].filter(Boolean).join(' & '),
    date: formatDate({ day: 'numeric', month: 'long', year: 'numeric' }), dateNumeric,
    dateDestination: [destination, dateNumeric || formatDate({ day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · '),
    weekday: formatDate({ weekday: 'long' }), day: validDate ? String(date.getDate()) : '', month: formatDate({ month: 'long' }), year: validDate ? String(date.getFullYear()) : '', time: wedding.wedding_time || '',
    venue: wedding.venue_name || '', address: wedding.venue_address || '', receptionVenue: wedding.reception_venue_name || '', receptionAddress: wedding.reception_venue_address || '',
    destination,
    accountName: wedding.gift_account_name || names, account: wedding.gift_account_number || '', bank: wedding.gift_bank || '', bankCode: note('bank code'),
    deadline: wedding.rsvp_deadline ? `Kindly reply by ${new Date(`${wedding.rsvp_deadline.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}` : '',
    attireNotes: attire.guests.notes || attire.guests.attire, giftNote: note('gift note') || 'Your presence means so much to us. If you wish to give a gift, our details are below.',
    dressCode: attire.guests.attire, womenNotes: attire.bridesmaids?.attire || attire.guests.attire, menNotes: attire.groomsmen?.attire || attire.guests.attire,
    monthYear: formatDate({ month: 'long', year: 'numeric' }), receptionTime: note('reception time'), welcomeTime: note('welcome time'),
    recovery: note('recovery day') || note('welcome event'), welcomeVenue: note('welcome venue'), welcomeAddress: note('welcome address'), welcomeDate: note('welcome date'),
    welcome: wedding.is_thank_you_mode ? wedding.thank_you_message || 'Thank you for celebrating with us.' : note('welcome message') || 'Together with our families, we invite you to celebrate our wedding.',
    traditionsIntro: 'A few traditions for our wedding day.', invitation: note('invitation wording'), venueNote: note('venue note'), story: wedding.story || '', quote: wedding.quote || '', transport: note('transport') || note('travel'), contact: wedding.contact_person || '', chosenColor: formatSwatchLabel(chosen),
    ...Object.fromEntries(Object.entries(timeLeft).map(([key, value]) => [`count.${key}`, String(value).padStart(2, '0')])),
  };
  const rows: Record<string, Record<string, string>[]> = {
    timeline: (wedding.program_timeline || '').split('\n').filter(line => line.replace(/[|\s]/g, '')).map(line => { const [time, ...rest] = line.split(/\s+[-–—]\s+/), [title, detail] = rest.join(' - ').split('|'); return { time: rest.length ? time : '', title: (rest.length ? title : time).trim(), detail: detail?.trim() || '' }; }),
    menu: note('menu').split('\n').filter(line => line.replace(/[|\s]/g, '')).map(line => { const [time, title, detail] = line.split('|'); return { time: time?.trim() || '', title: title?.trim() || '', detail: detail?.trim() || '' }; }),
    story: note('story moments') ? note('story moments').split('\n').filter(line => line.replace(/[|\s]/g, '')).map(line => { const [year, title, detail] = line.split('|'); return { year: year?.trim() || '', title: title?.trim() || '', detail: detail?.trim() || '' }; }) : (wedding.story || '').split(/\n+/).filter(Boolean).map(detail => ({ year: '', title: '', detail })),
    stay: note('accommodation').split('\n').filter(line => line.replace(/[|\s]/g, '')).map(line => { const [title, detail, address, url] = line.split('|'); return { title: title?.trim() || '', detail: [detail, address].filter(Boolean).join(' · '), url: url?.trim() || '' }; }),
    traditions: note('traditions').split('\n').filter(line => line.replace(/[|\s]/g, '')).map(line => { const [title, ...detail] = line.split('|'); return { title: title?.trim() || '', detail: detail.join('|').trim() }; }),
  };
  const availableTabs = [venues.ceremony.hasContent ? 0 : -1, venues.reception.hasContent ? 1 : -1, rows.stay.length ? 2 : -1].filter(index => index >= 0);
  const tab = availableTabs.includes(venueTab) ? venueTab : availableTabs[0] ?? 0;
  const tabVenue = tab === 1 ? venues.reception : venues.ceremony;
  const scene = loaded?.slug === design.slug ? loaded : null;
  const variant = scene?.variants[viewport.width < 700 ? 'mobile' : 'desktop'];
  const hasVideo = variant ? hasTag(variant.closed, 'video') : false;
  const tree = phase === 'open' || phase === 'opening' && !hasVideo ? variant?.open : variant?.closed;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/templates/cinematic/expanded/${design.slug}.json?v=${INVITATION_CONTENT_REVISION}`, { signal: controller.signal }).then(response => { if (!response.ok) throw Error('Invitation unavailable'); return response.json(); }).then(data => { setLoaded(data); setFailed(false); }).catch(error => { if (error.name !== 'AbortError') setFailed(true); });
    return () => controller.abort();
  }, [design.slug, retry]);
  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = `/templates/cinematic/expanded/${design.slug}.css?v=${INVITATION_CONTENT_REVISION}`;
    link.onload = () => setStyled(true); link.onerror = () => setFailed(true);
    document.head.appendChild(link);
    return () => { link.onload = null; link.onerror = null; link.remove(); };
  }, [design.slug, retry]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setReduced(media.matches), resize = () => setViewport({ width: root.current?.clientWidth || innerWidth, height: innerHeight });
    motion(); resize(); media.addEventListener('change', motion); window.addEventListener('resize', resize);
    const observer = new ResizeObserver(resize); if (root.current) observer.observe(root.current);
    return () => { observer.disconnect(); media.removeEventListener('change', motion); window.removeEventListener('resize', resize); };
  }, []);
  useEffect(() => {
    if (!tree || phase !== 'closed') return;
    const before = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, [tree, phase]);
  useEffect(() => {
    if (phase !== 'opening') return;
    if (video.current && !reduced) { video.current.style.opacity = '1'; void video.current.play().catch(() => setPhase('open')); }
    const fallback = window.setTimeout(() => setPhase('open'), reduced ? 0 : hasVideo ? 8500 : 3800);
    return () => clearTimeout(fallback);
  }, [phase, reduced, hasVideo]);
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === 'REPLAY_ENTRANCE') {
        setPhase(wedding.is_thank_you_mode ? 'open' : 'closed');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [wedding.is_thank_you_mode]);
  useEffect(() => {
    if (!root.current || !tree || !styled) return;
    const elements = root.current.querySelectorAll<HTMLElement>('[data-pixaro-reveal]');
    const show = (el: HTMLElement) => {
      for (const state of ['in', 'on', 'show', 'ti-in', 'am-in', 'eg-in', 'sg-in', 'is-visible', 'pl-vis', 'sb-vis', 'mn-vis', 'ic-vis']) {
        el.classList.add(prefix + state);
      }
    };
    const observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { show(entry.target as HTMLElement); observer.unobserve(entry.target); } }), { threshold: .05 });
    elements.forEach(el => { if (reduced) show(el); else observer.observe(el); });
    return () => observer.disconnect();
  }, [tree, styled, reduced, prefix]);
  useEffect(() => {
    let cancelled = false;
    const fit = () => {
      if (cancelled || !root.current) return;
      for (const el of root.current.querySelectorAll<HTMLElement>('[style*="scale("]')) {
        if (!el.querySelector('h1') || !el.parentElement) continue;
        const transform = el.dataset.pixaroTransform ||= el.style.transform;
        const original = Number(transform.match(/scale\(([\d.]+)/)?.[1] || 1);
        const scale = Math.min(original, el.parentElement.clientWidth * .96 / Math.max(1, el.scrollWidth));
        el.style.transform = transform.replace(/scale\([^)]*\)/, `scale(${scale})`);
      }
    };
    void document.fonts.ready.then(fit);
    document.fonts.addEventListener('loadingdone', fit);
    return () => { cancelled = true; document.fonts.removeEventListener('loadingdone', fit); };
  }, [tree, styled, names, viewport.width, wedding.font_style]);

  const open = () => {
    if (phase !== 'closed') return;
    setPhase(reduced ? 'open' : 'opening');
    if (audio.current) void audio.current.play().then(() => setMusic(true)).catch(() => setStatus('Tap the music button to play your song.'));
  };
  const safeAudioUrl = wedding.background_music_url && wedding.id === 'preview' && wedding.background_music_url.startsWith('blob:')
    ? wedding.background_music_url
    : toSafeHttpUrl(wedding.background_music_url);
  const extraQuestions: RsvpExtraQuestion[] = [];
  const drinkNote = note('drink choices').trim();
  if (['painted-sky', 'ivory-seal'].includes(design.family || '') && drinkNote.toLowerCase() !== 'none') {
    extraQuestions.push({ id: 'drinks', label: 'Drink preference', options: (drinkNote || 'Wine, Champagne, Non-alcoholic').split(',').map(value => value.trim()).filter(Boolean).slice(0, 10) });
  }
  if (design.family === 'ivory-seal' && rows.stay.length) extraQuestions.push({ id: 'stay', label: 'Will you stay overnight?', options: ['Yes', 'No'] });
  if (design.family === 'embroidered-garden' && values.transport.trim()) extraQuestions.push({ id: 'shuttle', label: 'Would you like a seat on the shuttle?', options: ['Yes', 'No'] });
  if (['midnight-seal', 'satin-ribbon'].includes(design.family || '') && (venues.reception.hasContent || rows.timeline.length)) extraQuestions.push({ id: 'late', label: 'Will you stay until the last song?', options: ['Yes', 'I will leave after dinner'] });
  if (['ivory-chateau', 'something-blue'].includes(design.family || '') && ['welcome event', 'recovery day', 'welcome date', 'welcome venue', 'welcome address', 'welcome time'].some(key => note(key).trim())) extraQuestions.push({ id: 'brunch', label: note('recovery day') ? 'Will you join the day-after gathering?' : 'Will you join the additional gathering?', options: ['Yes', 'No'] });

  function artwork(variant: 'guests' | 'bridesmaids' | 'groomsmen', portrait = false) {
    const preference = attire[variant] || attire.guests;
    const settings = selected ? { ...preference.artwork, dressColors: undefined, suitColors: undefined } : preference.artwork;
    return <div className="qw-pixaro-attire" data-cinematic-attire={variant}><AttireIllustration variant={variant} layout={portrait ? 'portrait' : 'lineup'} color={selected || (variant === 'groomsmen' ? preference.suitColor || preference.color : preference.dressColor || preference.color)} suitColor={selected || preference.suitColor} artwork={settings} /></div>;
  }
  function render(node: PixaroNode, key = 'root', context: Context = {}): ReactNode {
    if (typeof node === 'string') {
      let text = node.replace(/\{\{(\w+)\}\}/g, (_, name: string) => values[name] || '');
      if (context.section === 'attire' && /floor.length|long.*dress|flowing.*dress|tuxedo|light suit|suit in/i.test(text)) text = /suit|tuxedo/i.test(text) ? values.menNotes : values.womenNotes;
      if ((!context.section || context.section === 'closing') && text.length < 100 && /Florence|Provence|Tuscany|Lake (?:Como|Garda)|Positano|Bellagio|Luberon|Sirmione/i.test(text)) text = values.destination;
      return text;
    }
    if (/\bti-legs\b/.test(node.className)) return null;
    if (['script', 'iframe', 'object', 'embed', 'style'].includes(node.tag)) return null;
    const contextNext = { ...context, section: node.section || context.section, ancestors: [...context.ancestors || [], { node, key }] };
    if (node.section === 'venue') {
      if (!venues.available.length) return null;
      if (!dualVenueFamilies.has(design.family || '') && !context.venue) return venues.available.map(venue => render(node, `${key}-${venue.role}`, { ...context, venue }));
    }
    const venueCard = contextNext.section === 'venue' && node.className.split(/\s+/).some(name => ['bs-venue', 'mn-card', 'ic-venue', 'eg-vc-wrap', 'sb-tag', 'pl-ven-col', 'ps-card'].includes(name));
    if (venueCard) {
      const venue = node.attrs['data-venue-role'] === 'reception' ? venues.reception : venues.ceremony;
      if (!venue.hasContent) return null;
      contextNext.venue = venue;
    }
    if (contextNext.section === 'venue' && design.family === 'rose-gate') contextNext.venue = tabVenue;
    const venue = contextNext.venue;
    if (venue && !venue.photos.length && node.className.split(/\s+/).some(name => ['bs-arch', 'sg-frame', 'rg-arch', 'is-venue'].includes(name))) return null;
    if (/\bsb-sec-trad\b/.test(node.className) && !rows.traditions.length) return null;
    if (/\bsb-trad-c\b/.test(node.className)) {
      const cards = context.ancestors?.at(-1)?.node.children.filter((child): child is Element => typeof child !== 'string' && /\bsb-trad-c\b/.test(child.className)) || [];
      const index = cards.findIndex(child => child.uid === node.uid);
      if (!rows.traditions[index]) return null;
      contextNext.tradition = rows.traditions[index];
    }
    const section = contextNext.section;
    const closingPortrait = section === 'closing' && /\b(?:is-close-img|rg-close-img)\b/.test(node.className);
    const photoSlot = node.photo || (closingPortrait ? 'couple' : undefined);
    if (node.section && (wedding.is_thank_you_mode && !['welcome', 'story', 'photo', 'closing'].includes(node.section)
      || wedding.is_save_the_date && ['timeline', 'menu', 'gift', 'travel', 'welcome-event', 'stay', 'story', 'traditions'].includes(node.section)
      || node.section === 'countdown' && (!validDate || isPast)
      || node.section === 'attire' && !wedding.dress_code || node.section === 'timeline' && !rows.timeline.length
      || node.section === 'menu' && !rows.menu.length || node.section === 'travel' && !values.transport
      || node.section === 'stay' && !rows.stay.length || node.section === 'story' && !wedding.story && !rows.story.length
      || node.section === 'welcome-event' && !note('welcome event') && !note('recovery day')
      || node.section === 'gift' && !wedding.gift_account_number && !hasExtraGifts
      || node.section === 'faq' && !faq.length)) return null;
    const attrs: Record<string, unknown> = { className: cx(node.className), style: { ...node.style } as CSSProperties };
    for (const [name, value] of Object.entries(node.attrs)) {
      if (/^on/i.test(name) || ['src', 'href', 'poster', 'style', 'class'].includes(name)) continue;
      attrs[attributes[name] || name] = ['muted', 'loop', 'disabled', 'required', 'hidden'].includes(name) ? true : name === 'id' ? prefix + value : value.replace(/url\(#([^)]*)\)/g, (_, id: string) => `url(#${prefix}${id})`);
    }
    const style = attrs.style as CSSProperties & Record<string, string | number>;
    if (node.section === 'closing') {
      attrs['data-wedding-footer'] = true;
      if (design.family === 'ivory-seal' || design.family === 'rose-gate') {
        attrs['data-closing-photo-state'] = getInvitationCouplePhoto(wedding, gallery) ? 'present' : 'empty';
        attrs['data-closing-family'] = design.family;
      }
    }
    if (section === 'closing' && /\b(?:is-close-txt|rg-close-txt)\b/.test(node.className)) attrs['data-closing-copy'] = true;
    if (node.tag === 'h2') {
      const font = wedding.section_title_font_style !== design.titleFontStyle ? ({ 'editorial-serif': 'var(--font-bodoni)', 'romantic-script': 'var(--font-script)', 'modern-sans': 'var(--font-modern)' } as Record<string, string>)[wedding.section_title_font_style || ''] : '';
      if (font) style.fontFamily = font;
      if (wedding.section_title_color_style && !['default', 'motif'].includes(wedding.section_title_color_style)) Object.assign(style, getSectionTitleStyle(wedding).style, { color: 'transparent', backgroundClip: 'text', WebkitBackgroundClip: 'text' });
    }
    if (['monogram', 'brideInitial', 'groomInitial'].includes(node.binding || '')) {
      if (wedding.logo_color) style.color = wedding.logo_color;
      if (wedding.logo_font) style.fontFamily = 'var(--wedding-logo-font, inherit)';
    }

    if (section === 'venue' && venues.available.length === 1 && node.className.split(/\s+/).some(name => ['bs-venues', 'mn-cards', 'eg-vcs', 'sb-tags', 'pl-ven-grid', 'ps-cards'].includes(name))) {
      style.gridTemplateColumns = 'minmax(0, 1fr)'; style.maxWidth = '36rem'; style.marginInline = 'auto';
    }
    if (section === 'venue' && venue && !venue.photos.length && node.className.split(/\s+/).some(name => ['rg-venue-grid', 'is-loc'].includes(name))) style.gridTemplateColumns = 'minmax(0, 1fr)';
    if (section === 'attire' && style['--c']) style['--c'] = palette[Number(key.split('-').at(-1)) % Math.max(1, palette.length)] || chosen;
    for (const name of Object.keys(style)) if (typeof style[name] === 'string') style[name] = String(style[name]).replace(/url\(#([^)]*)\)/g, (_, id: string) => `url(#${prefix}${id})`);
    attrs['data-pixaro-node'] = node.uid;
    const refWidth = viewport.width < 700 ? 390 : 1440;
    const rx = viewport.width / refWidth;
    const ry = viewport.height / 1000;
    const rc = Math.max(rx, ry);
    const rf = Math.min(rx, ry);
    if (node === tree) {
      for (const variable of ['--cw', '--card-w']) if (typeof style[variable] === 'string' && String(style[variable]).endsWith('px')) style[variable] = `${parseFloat(String(style[variable])) * rx}px`;
      if (wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase()) {
        for (const variable of ['--ink', '--c-head', '--wine', '--olive']) style[variable] = wedding.motif_color;
      }
      if (wedding.font_style && wedding.font_style !== design.fontStyle) {
        const font = getWeddingFontVariables(wedding.font_style)['--font-serif'] || FONT_STYLE_OVERRIDES[wedding.font_style]?.['--font-serif'];
        if (font) for (const variable of ['--script', '--names', '--serif', '--titles', '--body', '--fn', '--ft']) style[variable] = font;
      }
    }
    if (/^(?:bj|ps|el|is)(?:\s|$)|\b(?:ti|eg|mn|ic|sb|pl|rg|sg|am)-hero\b/.test(node.className.trim())) style.height = viewport.height;
    if (/\bti-hero-photo\b/.test(node.className) && (wedding.hero_image || wedding.couple_photo)) {
      style.backgroundImage = `url("${wedding.hero_image || wedding.couple_photo}")`;
    }
    if (/\bbj-cam\b/.test(node.className) && typeof style.transform === 'string') {
      style.transform = style.transform.replace(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/, (_, x, y) => `translate(${Number(x) * rx}px, ${Number(y) * ry}px)`);
    }
    if (/\b(?:rg-fg|el-room)\b/.test(node.className)) {
      const scaledW = parseFloat(String(style.width || refWidth)) * rc;
      style.width = `${scaledW}px`;
      if (style.height) style.height = scalePx(style.height, rc) || style.height;
      style.left = `${(viewport.width - scaledW) / 2}px`;
      if (style.top) style.top = scalePx(style.top, rc) || style.top;
      if (typeof style.transformOrigin === 'string') {
        style.transformOrigin = style.transformOrigin.replace(/([-\d.]+)px\s+([-\d.]+)px/, (_, x, y) => `${Number(x) * rc}px ${Number(y) * rc}px`);
      }
    }
    if (/\b(?:el-flame|el-warm)\b/.test(node.className)) {
      if (style.left) style.left = scalePx(style.left, rc) || style.left;
      if (style.top) style.top = scalePx(style.top, rc) || style.top;
      if (style.width) style.width = scalePx(style.width, rc) || style.width;
      if (style.height) style.height = scalePx(style.height, rc) || style.height;
    }
    if (/\bel-cord\b/.test(node.className)) {
      if (style.left) style.left = `${viewport.width / 2}px`;
      if (style.top) style.top = scalePx(style.top, ry) || style.top;
    }
    if (/\bis-card\b/.test(node.className)) {
      style.width = viewport.width;
      style.height = viewport.height;
    }
    if (node.tag === 'img' && context.ancestors?.some(item => /\bis-door-front\b/.test(item.node.className))) {
      const imgW = parseFloat(String(style.width || '0')) * rc;
      const imgH = parseFloat(String(style.height || '0')) * rc;
      if (imgW) style.width = `${imgW}px`;
      if (imgH) style.height = `${imgH}px`;
      const isRightDoor = context.ancestors.some(item => /(?:^|\s)r(?:\s|$)/.test(item.node.className));
      if (imgW) style.left = `${isRightDoor ? -imgW / 2 : -(imgW - viewport.width) / 2}px`;
      if (imgH && style.top) style.top = `${-(imgH - viewport.height) / 2}px`;
    }
    if (/\bps-oval\b/.test(node.className)) {
      if (style.width) style.width = scalePx(style.width, rf) || style.width;
      if (style.height) style.height = scalePx(style.height, rf) || style.height;
    }
    if (/\bel-card\b/.test(node.className)) {
      if (style.width) style.width = scalePx(style.width, rf) || style.width;
      if (style.height) style.height = scalePx(style.height, rf) || style.height;
      if (style.left) style.left = scalePx(style.left, rx) || style.left;
      if (style.top) style.top = scalePx(style.top, ry) || style.top;
    }
    if (/\bel-frame\b/.test(node.className) && node.tag === 'svg') {
      attrs.width = '100%';
      attrs.height = '100%';
    }
    if (!section && /hint|tap/.test(node.className)) {
      if (typeof style.left === 'string' && style.left.endsWith('px')) style.left = `${parseFloat(style.left) * rx}px`;
      if (typeof style.top === 'string' && style.top.endsWith('px')) style.top = `${parseFloat(style.top) * ry}px`;
    }
    if (/\b(?:[a-z]+-rv|[a-z]+-step|rg-tl-item)\b/.test(node.className)) attrs['data-pixaro-reveal'] = true;
    if (node.portraitFrame) { style['--sel'] = chosen; attrs['data-pixaro-portrait-frame'] = true; }
    if (node.section) { attrs.id = node.section === 'venue' && venue?.role === 'reception' && venues.ceremony.hasContent && !dualVenueFamilies.has(design.family || '') ? 'reception-venue' : node.section; attrs['data-cinematic-section'] = node.section; }
    if (venueCard || node.section === 'venue' && venue && design.family !== 'rose-gate') attrs['data-wedding-venue'] = venue?.role;
    if (design.family === 'rose-gate' && /\brg-venue-card\b/.test(node.className)) attrs['data-wedding-venue'] = tab === 2 ? undefined : tabVenue.role;
    if (node.action === 'open') {
      attrs['data-cinematic-open'] = true; attrs.onClick = open; attrs['aria-label'] = `Open ${design.name}`;
      if (node.tag === 'button') attrs.type = 'button';
      else { attrs.role = 'button'; attrs.tabIndex = 0; attrs.onKeyDown = (event: { key: string; preventDefault: () => void }) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } }; }
      if (phase !== 'closed') { attrs.tabIndex = -1; attrs['aria-hidden'] = true; }
    }
    if (node.section === 'contact') {
      if (!values.contact) return null;
      const phone = note('public phone');
      const groupUrl = toSafeHttpUrl(note('guest group'));
      return createElement(node.tag, { ...attrs, key },
        <h2 key="heading" style={{ fontFamily: 'var(--titles, inherit)' }}>Contact</h2>,
        <p key="contact" style={{ fontWeight: 500 }}>{values.contact}</p>,
        phone && <p key="phone"><a href={`tel:${phone.replace(/[^\d+]/g, '')}`} style={{ color: 'inherit', textDecoration: 'underline' }}>{phone}</a></p>,
        groupUrl && <p key="group"><a href={groupUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>Join our guest group</a></p>,
      );
    }
    if (node.slot === 'decoration') return phase === 'open' && !reduced ? <FloatingDecoration key={key} petals={/petal/.test(node.className)} /> : null;
    if (section === 'attire' && /tint|shade|splash/.test(node.className)) return null;
    if (section === 'wishes' && ['input', 'textarea', 'button'].includes(node.tag)) return null;
    if (section === 'wishes' && /\bps-wcloud\b/.test(node.className)) return null;
    if (node.slot === 'language') return null;
    if (node.slot === 'music') {
      if (!wedding.background_music_enabled || !safeAudioUrl) return null;
      return <button key={key} type="button" className={cx(`${node.className} on`)} title={wedding.background_music_title || 'Wedding music'} aria-label={music ? 'Pause music' : 'Play music'} aria-pressed={music} onClick={() => { if (music) { audio.current?.pause(); setMusic(false); } else void audio.current?.play().then(() => setMusic(true)).catch(() => setStatus('Music is unavailable. Please try again.')); }}>{music ? 'Ⅱ' : '♫'}</button>;
    }
    if (node.slot === 'rsvp') return <div key={key} className={`qw-cinematic-reply ${submitted ? 'qw-pixaro-replied' : ''}`} data-pixaro-reply>
      {isExpired ? <p>Replies for this invitation are closed.</p> : <div onSubmitCapture={wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>
        {wedding.id === 'preview' && <p className="qw-preview-note">Sample invitation · replies are not sent.</p>}
        <RSVPForm weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper', ...(wedding.id === 'preview' ? { rsvp_search_guest_list: false } : {}) }} extraQuestions={extraQuestions} onSubmitted={() => setSubmitted(true)} />
        {submitted && design.family === 'rose-gate' && <p className="qw-pixaro-rose" role="status">❀ Your rose is growing. Thank you for your reply.</p>}
      </div>}
    </div>;
    if (node.slot === 'wishes') return <div key={key} className={`qw-pixaro-wish ${wishSent ? 'qw-pixaro-wish-sent' : ''}`} onSubmitCapture={wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>{wedding.id === 'preview' && <p>Sample invitation · wishes are not sent.</p>}<GuestBook weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} onEntryCreated={() => setWishSent(true)} /></div>;
    if (node.slot === 'attire-lineup') return <div key={key} {...attrs} data-cinematic-attire-slot>{artwork('guests')}</div>;
    if (node.slot === 'attire-portrait') return <div key={key} {...attrs} className={`${cx(node.className)} qw-pixaro-portrait-art`}>{artwork(portraitRole(node, tree), true)}</div>;
    if (node.slot === 'palette' || /\bpl-beads\b/.test(node.className) && !node.children.some(child => typeof child !== 'string' && /pl-bead-x/.test(child.className))) {
      const template = node.children.find((child): child is Element => typeof child !== 'string');
      return <div key={key} {...attrs} className={`${cx(node.className)} qw-pixaro-palette`}>{palette.map(color => <button key={color} type="button" className={cx(`${template?.className || ''} ${color === chosen ? 'on' : ''}`)} aria-label={formatSwatchLabel(color)} aria-pressed={color === chosen} style={{ backgroundColor: color, '--c': color } as CSSProperties} onClick={() => setSelected(color)} />)}</div>;
    }
    if (node.slot === 'stay-list') return <div {...attrs} key={key}>{rows.stay.map((hotel, i) => <article key={i}><h3>{hotel.title}</h3><p>{hotel.detail}</p>{toSafeHttpUrl(hotel.url) && <a href={toSafeHttpUrl(hotel.url)!} target="_blank" rel="noopener noreferrer">Booking details</a>}</article>)}</div>;
    if (node.slot === 'calendar') {
      const template = node.children.find((child): child is Element => typeof child !== 'string' && /^\d/.test(textOf(child).trim()));
      const count = validDate ? new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() : 0;
      const sundayFirst = node.children.some(child => typeof child !== 'string' && /^Su/.test(textOf(child).trim())) && /^(Su|Sun)$/.test(textOf(node.children.find(child => typeof child !== 'string' && /^(Su|Mo|Sun|Mon)$/.test(textOf(child).trim())) || '').trim());
      const offset = validDate ? (new Date(date.getFullYear(), date.getMonth(), 1).getDay() + (sundayFirst ? 0 : 6)) % 7 : 0;
      const weekdays = node.children.filter(child => typeof child !== 'string' && /^(Mo|Tu|We|Th|Fr|Sa|Su|Mon|Tue|Wed|Thu|Fri|Sat|Sun)$/i.test(textOf(child).trim()));
      const selectedDay = node.children.find((child): child is Element => typeof child !== 'string' && /hday|is-day|special/.test(child.className));
      return <div key={key} {...attrs} data-cinematic-calendar>{weekdays.map((child, i) => render(child, `${key}-weekday-${i}`, contextNext))}{Array.from({ length: offset }, (_, index) => <span key={`space-${index}`} />)}{Array.from({ length: count }, (_, index) => index + 1).map(day => {
        const isWeddingDay = validDate && day === date.getDate();
        const inner = <>{isWeddingDay && selectedDay?.children.filter((child): child is Element => typeof child !== 'string' && child.tag === 'svg').map((child, i) => render(child, `${key}-heart-${i}`, contextNext))}<b>{day}</b></>;
        return isWeddingDay && calendar ? <a key={day} data-calendar-day={day} className={cx(selectedDay ? selectedDay.className : template?.className || '')} href={calendar.google} target="_blank" rel="noopener noreferrer" aria-label={`Save ${values.date} to calendar`}>{inner}</a> : <span key={day} data-calendar-day={day} className={cx(isWeddingDay && selectedDay ? selectedDay.className : template?.className || '')}>{inner}</span>;
      })}</div>;
    }
    if (node.slot === 'scratch') return <ScratchDate key={key} className={cx(node.className.replace(/\boff\b/, ''))} label="Reveal date" reduced={reduced} />;
    const toggle = () => {
      const target = /card-in|envbox|gift-env|is-gift|pl-env/.test(node.className) ? [...context.ancestors || []].reverse().find(item => /(?:^|\s)(?:ps-card|ps-env|ic-gift|sb-gift|is-sec|pl-sec)(?:\s|$)/.test(item.node.className))?.key || key : key;
      setActive(previous => ({ ...previous, [target]: !previous[target] }));
    };
    const siblingTarget = /\b(?:is-gift|is-bank|pl-env|pl-fold)\b/.test(node.className)
      ? [...context.ancestors || []].reverse().find(item => /(?:^|\s)(?:is-sec|pl-sec)(?:\s|$)/.test(item.node.className))?.key
      : undefined;
    if (active[key] || (siblingTarget && active[siblingTarget])) {
      attrs.className = cx(`${node.className.replace(/\bs0\b/, '')} on open dev active s2 clink ring`);
    }
    if (/\b(?:mn-pc|ic-pc)\b/.test(node.className)) {
      const cards = context.ancestors?.at(-1)?.node.children.filter((child): child is Element => typeof child !== 'string' && /\b(?:mn-pc|ic-pc)\b/.test(child.className)) || [];
      const cardIndex = cards.findIndex(child => child.uid === node.uid);
      if (cards.length > 1 && cardIndex >= 0) {
        const slotIndex = (cardIndex + deckOffset) % cards.length;
        const deckTransforms = [
          { transform: 'translate(0px, 12px) rotate(1.5deg) scale(0.92)', zIndex: '8' },
          { transform: 'translate(0px, 6px) rotate(5deg) scale(0.96)', zIndex: '9' },
          { transform: 'translate(0px, 0px) rotate(-4deg) scale(1)', zIndex: '10' },
        ];
        const pose = deckTransforms[slotIndex % deckTransforms.length];
        style.transform = pose.transform;
        style.zIndex = pose.zIndex;
        style.cursor = 'pointer';
        attrs.onClick = () => setDeckOffset(prev => (prev + 1) % cards.length);
        attrs.role = 'button';
        attrs.tabIndex = 0;
        attrs.onKeyDown = (event: { key: string; preventDefault: () => void }) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setDeckOffset(prev => (prev + 1) % cards.length); } };
      }
    }
    const label = textOf(node).trim();
    const matchLabel = `${label} ${node.attrs['aria-label'] || ''}`.trim();
    if (node.tag === 'button' && node.action !== 'open') {
      attrs.type = 'button';
      if (/copy/i.test(label)) { attrs.onClick = () => { const row = context.ancestors?.at(-1)?.node; const field = row?.children.find((child): child is Element => typeof child !== 'string' && Boolean(child.binding)); void copyToClipboard(field?.binding ? values[field.binding] || '' : values.account).then(ok => setStatus(ok ? 'Copied' : 'Could not copy. Please select the details.')); }; }
      else if (/env|gift|card-in|charm|pol\b|shot\b|trad-c|faq-q|bead|glasses/.test(node.className)) { attrs.onClick = toggle; attrs['aria-pressed'] = Boolean(active[key] || (siblingTarget && active[siblingTarget])); }
      else if (!attrs.onClick) attrs.onClick = toggle;
      if (section === 'story' && /Previous|Next/i.test(label || node.attrs['aria-label'] || '')) attrs.onClick = () => setMemory(value => (value + (/Previous/i.test(label || node.attrs['aria-label']) ? -1 : 1) + Math.max(1, gallery.length)) % Math.max(1, gallery.length));
      if (/\bpl-charm\b/.test(node.className)) {
        const siblings = context.ancestors?.at(-1)?.node.children.filter((child): child is Element => typeof child !== 'string' && /\bpl-charm\b/.test(child.className)) || [];
        const index = siblings.findIndex(child => child.uid === node.uid);
        attrs.onClick = () => setMemory(index); attrs['aria-pressed'] = memory === index; attrs['aria-label'] = rows.story[index]?.title || `Memory ${index + 1}`;
        attrs.className = cx(`${node.className.replace(/\bon\b/, '')} ${memory === index ? 'on' : ''}`);
      }
      if (design.family === 'rose-gate' && context.ancestors?.some(item => /\brg-tabs\b/.test(item.node.className))) {
        const index = /Celebration/.test(label) ? 1 : /Stay/.test(label) ? 2 : 0;
        if (!availableTabs.includes(index)) return null;
        attrs.onClick = () => setVenueTab(index); attrs['aria-pressed'] = tab === index; attrs.className = cx(tab === index ? 'on' : '');
      }
    }
    if (node.tag === 'a' && (node.attrs.href || '').startsWith('#')) { attrs.href = `#${prefix}${node.attrs.href.slice(1)}`; }
    else if (node.tag === 'a') {
      const venueCalendar = venue?.time ? buildSmartCalendarLinks({ ...wedding, venue_name: venue.name, venue_address: venue.address, wedding_time: venue.time }) : null;
      const welcomeLocation = section === 'welcome-event' ? [values.welcomeVenue, values.welcomeAddress].filter(Boolean).join(', ') : '';
      const href = /calendar|save the date|save the day|tap the heart|tap the wreath/i.test(matchLabel) ? venue ? venueCalendar?.google : calendar?.google : /map|direction/i.test(matchLabel) ? design.family === 'rose-gate' && tab === 2 ? toSafeHttpUrl(rows.stay[0]?.url) : venue?.directions || (welcomeLocation ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(welcomeLocation)}` : null) : context.row?.url ? toSafeHttpUrl(context.row.url) : null;
      if (!href) return null;
      attrs.href = href; attrs.target = '_blank'; attrs.rel = 'noopener noreferrer';
    }
    let children: ReactNode[] = [];
    if (node.repeat) {
      const templates = node.children.filter((child): child is Element => typeof child !== 'string' && Boolean(child.row));
      let expanded = false;
      children = node.children.flatMap((child, index) => {
        if (typeof child === 'string' || !child.row) return [render(child, `${key}-${index}`, contextNext)];
        if (expanded) return []; expanded = true;
        return rows[node.repeat!].map((row, i) => render(templates[i % templates.length], `${key}-row-${i}`, { ...contextNext, row, index: i }));
      });
    } else children = node.children.map((child, i) => render(child, `${key}-${i}`, contextNext));
    if (node.binding) children = [node.binding.startsWith('row.') ? node.binding === 'row.title' && section === 'timeline' && !contextNext.ancestors?.some(item => item.node.row === 'timeline' && hasVenueBinding(item.node, 'row.detail')) ? [context.row?.title, context.row?.detail].filter(Boolean).join(' — ') : context.row?.[node.binding.slice(4)] || '' : venue && ['venue', 'receptionVenue'].includes(node.binding) ? venue.name : venue && ['address', 'receptionAddress', 'destination'].includes(node.binding) ? venue.address : venue && ['time', 'receptionTime'].includes(node.binding) ? venue.time : values[node.binding] || ''];
    if (section === 'venue' && !node.binding && /\bsg-hours\b/.test(node.className)) children = [venue?.time || ''];
    if (section === 'venue' && !node.binding && /^(Ceremony|Reception)$/.test(label)) children = [venue?.label || label];
    if (section === 'venue' && design.family === 'embroidered-garden') {
      if (node.binding === 'receptionTime') return null;
      if (node.tag === 'h2') children = [venue?.label || 'The Celebration'];
    }
    if (node.section === 'venue' && venue && !hasVenueBinding(node, 'time') && !hasVenueBinding(node, 'receptionTime') && venue.time) children.push(<p key="venue-time" className="qw-venue-time">{venue.time}</p>);
    if (venue && (venueCard || node.section === 'venue' && !dualVenueFamilies.has(design.family || '') || design.family === 'rose-gate' && tab !== 2 && /\brg-venue-card\b/.test(node.className))) {
      const extraPhotos = hasVenuePhoto(node) || design.family === 'rose-gate' ? venue.photos.slice(1) : venue.photos;
      if (extraPhotos.length) children.push(<div key="venue-photos" className="qw-venue-photos" style={{ maxWidth: '24rem', margin: '1.5rem auto' }}>{extraPhotos.map((src, i) => <SafeWeddingImage key={i} src={src} alt={`${venue.label} venue`} loading="lazy" style={{ width: '100%', maxHeight: '22rem', objectFit: 'cover', borderRadius: '.75rem', marginTop: '.75rem' }} />)}</div>);
    }
    if (section === 'story' && !context.row && !node.children.some(child => typeof child !== 'string')) {
      const milestone = rows.story[memory % Math.max(1, rows.story.length)];
      if (node.tag === 'h3' || /caption|pol-cap/.test(node.className)) children = [milestone?.title || 'Our story'];
      else if (/^\d{4}$/.test(textOf(node).trim())) children = [milestone?.year || ''];
      else if (node.tag === 'p' && !/label|kicker|eyebrow|date|hint/.test(node.className)) children = [milestone?.detail || values.story];
    }
    if (context.tradition && ['b', 'em'].includes(node.tag)) children = [node.tag === 'b' ? context.tradition.title : context.tradition.detail];
    if (design.family === 'rose-gate' && section === 'venue') {
      if (/\brg-card-title\b/.test(node.className)) children = [tab === 2 ? rows.stay[0]?.title : tabVenue.name];
      if (/\brg-card-addr\b/.test(node.className)) children = [tab === 2 ? rows.stay[0]?.detail : tabVenue.address];
      if (/\brg-card-time\b/.test(node.className)) children = [tab === 2 ? '' : tabVenue.time];
    }
    if (design.family === 'pearl-lace' && section === 'story' && !context.row) {
      const milestone = rows.story[memory % Math.max(1, rows.story.length)];
      if (node.tag === 'h3') children = [milestone?.title || 'Our story'];
      else if (/\bpl-br-year\b/.test(node.className)) children = [milestone?.year || ''];
      else if (/\bpl-body-t\b/.test(node.className)) children = [milestone?.detail || values.story];
    }
    if (section === 'faq' && /\bpl-faq\b|\brg-qa\b/.test(node.className)) children = [<div key="faq" className="qw-pixaro-faq">{faq.map((item, i) => <details key={i}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</div>];
    if (section === 'wishes' && !hasSlot(node, 'wishes') && /\bps-panel-in\b|\brg-paper\b/.test(node.className)) children.push(<div key="wishes" className={`qw-pixaro-wish ${wishSent ? 'qw-pixaro-wish-sent' : ''}`}><GuestBook weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} onEntryCreated={() => setWishSent(true)} /></div>);
    if (/\bps-env\b/.test(node.className) && active[key]) children.push(<div key="letter" className="qw-pixaro-letter"><h2>{names}</h2><p>{values.welcome}</p><p>{values.date}</p></div>);
    if (node.section === 'attire' && !hasSlot(node, 'attire-portrait') && !hasSlot(node, 'attire-lineup')) children.push(<div key="live-attire">{artwork('guests')}</div>);
    if (node.section === 'gift' && hasExtraGifts) children.push(<GiftSection key="other-gifts" id="gift-options" wedding={{ ...wedding, template: 'classic', background_style: 'paper', gift_account_number: '', gift_bank: '', gift_account_name: '' }} />);
    if (node.tag === 'video') return <video {...attrs} key={key} ref={video} src={node.attrs.src} poster={node.attrs.poster} muted playsInline preload="metadata" onEnded={() => setPhase('open')} onError={() => { if (phase === 'opening') setPhase('open'); }} />;
    if (node.tag === 'img') {
      if (photoSlot && wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false) return null;
      const venuePhoto = section === 'venue' && isVenuePhoto(node, contextNext);
      const source = venuePhoto || photoSlot === 'venue' ? venue?.photos[0] : photoSlot ? photoSlot === 'gallery' ? gallery[(context.index ?? (memory + (node.index || 0))) % Math.max(1, gallery.length)] || getInvitationCouplePhoto(wedding, gallery) : getInvitationCouplePhoto(wedding, gallery) : node.attrs.src;
      if (!source) return null;
      return <SafeWeddingImage {...attrs} key={key} data-wedding-closing-photo={closingPortrait || undefined} src={source} alt={venuePhoto ? `${venue?.label} venue` : photoSlot ? 'Our wedding memory' : ''} loading={section ? 'lazy' : 'eager'} />;
    }
    const element = createElement(svgTags[node.tag] || node.tag, { ...attrs, key }, ...children);
    return node.section === 'closing' && design.format !== 'save-the-date' ? <Fragment key={key}><InvitationContentSections wedding={wedding} gallery={gallery} designId={design.id} />{element}</Fragment> : element;
  }
  return <div ref={root} className="qw-cinematic qw-pixaro" data-cinematic-invitation={design.slug} data-pixaro-scene={design.slug} data-cinematic-phase={phase} onSubmitCapture={wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined} style={{ '--primary': wedding.motif_color || design.accent, '--color-primary': wedding.motif_color || design.accent, '--qw-paper': design.paper } as CSSProperties}>
    {(!tree || !styled) && <div className="qw-cinematic-loading" role="status">{failed ? <><p>The invitation could not load.</p><button type="button" onClick={() => { setFailed(false); setRetry(value => value + 1); }}>Try again</button></> : 'Preparing your invitation…'}</div>}
    <h1 className="qw-cinematic-sr">{names}</h1>
    {tree && styled && <div id="details">{render(tree)}</div>}
    {design.format === 'save-the-date' && phase === 'open' && <div className="qw-pixaro-announcement-actions"><InvitationContentSections wedding={wedding} gallery={gallery} designId={design.id} />{!wedding.is_thank_you_mode && <a href={calendar?.google} target="_blank" rel="noopener noreferrer">Save to calendar</a>}{wedding.contact_person && <p>{wedding.contact_person}</p>}</div>}
    {wedding.background_music_enabled && safeAudioUrl && <audio ref={audio} src={safeAudioUrl} loop preload="none" />}
    <p className="qw-cinematic-sr" role="status">{status}</p>
  </div>;
}

const dualVenueFamilies = new Set(['bordeaux-jewel', 'midnight-seal', 'ivory-chateau', 'satin-ribbon', 'something-blue', 'pearl-lace', 'painted-sky', 'rose-gate']);
function isVenuePhoto(node: Element, context: Context): boolean {
  // Borders, botanical sprigs, watercolor illustrations and interactive chapel/toast objects remain decorative artwork.
  if (/\b(?:sg-frame-img|rg-sprig|rg-art|pl-cp-l|pl-cp-r|ti-illus|ti-orn|ti-art|eg-art|sg-art|mn-art|ic-art|sb-art|pl-obj|bj-art|ps-art)\b/.test(node.className)) return false;
  if (context.ancestors?.some(item => /\bpl-ven-obj\b/.test(item.node.className))) return false;
  return true;
}
function hasVenueBinding(node: PixaroNode, binding: string): boolean { return typeof node !== 'string' && (node.binding === binding || node.children.some(child => hasVenueBinding(child, binding))); }
function hasVenuePhoto(node: PixaroNode): boolean {
  if (typeof node === 'string' || /\bpl-ven-obj\b/.test(node.className)) return false;
  return node.tag === 'img' && isVenuePhoto(node, {}) || node.children.some(hasVenuePhoto);
}
function hasSlot(node: PixaroNode, slot: string): boolean { return typeof node !== 'string' && (node.slot === slot || node.children.some(child => hasSlot(child, slot))); }
function hasList(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value !== 'string') return false;
  try { const parsed = JSON.parse(value); return Array.isArray(parsed) && parsed.length > 0; } catch { return false; }
}
function hasTag(node: PixaroNode, tag: string): boolean { return typeof node !== 'string' && (node.tag === tag || node.children.some(child => hasTag(child, tag))); }
function portraitRole(node: Element, tree: PixaroNode | undefined): 'bridesmaids' | 'groomsmen' {
  const portraits: number[] = []; const collect = (n: PixaroNode) => { if (typeof n === 'string') return; if (n.slot === 'attire-portrait') portraits.push(n.uid); n.children.forEach(collect); }; if (tree) collect(tree);
  return portraits.indexOf(node.uid) % 2 ? 'groomsmen' : 'bridesmaids';
}

function FloatingDecoration({ petals }: { petals: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext('2d'); if (!canvas || !context) return;
    let raf = 0, last = 0;
    const paint = (time: number) => {
      raf = requestAnimationFrame(paint); if (document.hidden || time - last < 32) return; last = time;
      if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight; }
      context.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < 12; i++) {
        const t = time / 1000, x = (i * 157 + t * (8 + i % 3 * 4)) % (canvas.width + 100) - 50;
        const y = petals ? (i * 113 + t * (13 + i % 4)) % (canvas.height + 80) - 40 : canvas.height * ((i * .127) % 1) + Math.sin(t * .45 + i) * 45;
        context.save(); context.translate(x, y); context.rotate(Math.sin(t * .7 + i) * .6); context.scale(.4 + Math.abs(Math.sin(t * (petals ? 1 : 6) + i)) * .6, 1);
        context.fillStyle = petals ? '#dca9ac99' : ['#c6b0da', '#e2a0bb', '#a7c6de', '#e8d08e'][i % 4]; context.strokeStyle = '#82728b'; context.lineWidth = .45;
        if (petals) { context.beginPath(); context.ellipse(0, 0, 6, 11, .4, 0, Math.PI * 2); context.fill(); }
        else for (const sign of [-1, 1]) { context.beginPath(); context.moveTo(0, 0); context.bezierCurveTo(sign * 21, -29, sign * 29, -4, sign * 4, 2); context.bezierCurveTo(sign * 23, 11, sign * 4, 25, 0, 0); context.fill(); context.stroke(); }
        context.restore();
      }
    };
    raf = requestAnimationFrame(paint); return () => cancelAnimationFrame(raf);
  }, [petals]);
  return <canvas ref={ref} className="qw-cinematic-butterflies" aria-hidden="true" />;
}

function ScratchDate({ className, label, reduced }: { className: string; label: string; reduced: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null), [revealed, setRevealed] = useState(false);
  const moves = useRef(0);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext('2d'); if (!canvas || !context) return;
    canvas.width = 240; canvas.height = 160;
    const gold = context.createLinearGradient(0, 0, 240, 160); gold.addColorStop(0, '#D6BC75'); gold.addColorStop(.45, '#F5E8B4'); gold.addColorStop(1, '#A47D37');
    context.fillStyle = gold; context.fillRect(0, 0, 240, 160);
  }, []);
  function scratch(event: PointerEvent<HTMLCanvasElement>) {
    if (!event.buttons) return;
    const canvas = ref.current, context = canvas?.getContext('2d'); if (!canvas || !context) return;
    const box = canvas.getBoundingClientRect(); context.globalCompositeOperation = 'destination-out'; context.beginPath(); context.arc((event.clientX - box.left) * 240 / box.width, (event.clientY - box.top) * 160 / box.height, 28, 0, Math.PI * 2); context.fill();
    if (++moves.current % 6 === 0) { const pixels = context.getImageData(0, 0, 240, 160).data; let cleared = 0; for (let i = 3; i < pixels.length; i += 32) if (pixels[i] < 30) cleared++; if (cleared / (pixels.length / 32) > .4) setRevealed(true); }
  }
  return <div className={`qw-pixaro-scratch ${className}`} data-scratch-revealed={revealed || reduced}>
    {!revealed && !reduced && <canvas ref={ref} aria-hidden="true" onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); scratch(event); }} onPointerMove={scratch} />}
    <button type="button" aria-label={revealed || reduced ? 'Date revealed' : label} onClick={() => setRevealed(true)}><span className="qw-cinematic-sr">{revealed || reduced ? 'Date revealed' : label}</span></button>
  </div>;
}
