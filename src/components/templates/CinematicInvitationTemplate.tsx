'use client';

import { Fragment, createElement, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Music2, VolumeX } from 'lucide-react';
import RSVPForm from '@/components/RSVPForm';
import AttireIllustration from '@/components/AttireIllustration';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import GiftSection from '@/components/wedding/GiftSection';
import { buildSmartCalendarLinks, parseWeddingStartDateTime } from '@/components/wedding/SmartCalendar';
import { getCinematicInvitation, type CinematicNode } from '@/lib/cinematic-invitations';
import { cinematicBindings, cinematicSectionIds } from '@/lib/cinematic-layout';
import { getWeddingVenues, isVenueStorageNote, type WeddingVenue } from '@/lib/wedding-venues';
import { parseFAQItems } from '@/components/wedding/FAQSection';
import { getAttirePalette, parseDressCodeValue } from '@/lib/dress-code';
import { copyToClipboard } from '@/lib/client-clipboard';
import { toSafeHttpUrl } from '@/lib/url-safety';
import type { TemplateProps } from '@/types/wedding';
import { formatWeddingDate, useCountdown } from './shared';
import { getWeddingFontVariables } from './TemplateRenderer';
import { FONT_STYLE_OVERRIDES } from '@/components/WeddingFontProvider';
import './CinematicReference.css';
import './CinematicInvitation.css';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import InvitationContentSections from './InvitationContentSections';
import { INVITATION_CONTENT_REVISION, invitationInitials, isInvitationContentNote } from '@/lib/invitation-content';

type ElementNode = Exclude<CinematicNode, string>;
type RenderContext = { section?: string; text?: Record<number, string>; photo?: string; caption?: string; venue?: WeddingVenue };
const reservedNotes = /^(menu|transport|travel|accommodation|welcome event|welcome date|welcome venue|welcome address|welcome time|venue note|gift note|bank code|photo captions|attire guidance|reception time|guest group|invitation wording|welcome message)$/i;
const svgNames: Record<string, string> = { lineargradient: 'linearGradient', radialgradient: 'radialGradient', clippath: 'clipPath' };
const colorNames: Record<string, string> = { '#2f3d2c': 'Emerald', '#a4b49a': 'Sage', '#737a46': 'Olive', '#dfcfaa': 'Champagne', '#69503d': 'Chocolate' };

function hasClass(node: ElementNode, name: string) { return node.className?.split(/\s+/).includes(name); }
function textOf(node: CinematicNode): string { return typeof node === 'string' ? node : node.children.map(textOf).join(''); }
function classes(node: ElementNode, extra?: string) { return [node.className, extra].filter(Boolean).join(' '); }
function hasList(value: unknown): boolean { if (Array.isArray(value)) return value.length > 0; if (typeof value !== 'string') return false; try { return hasList(JSON.parse(value)); } catch { return false; } }
function heart(className = '') { return <svg className={className} viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21S1 14 1 7a5.5 5.5 0 0 1 11-1A5.5 5.5 0 0 1 23 7c0 7-11 14-11 14Z" /></svg>; }

export default function CinematicInvitationTemplate({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getCinematicInvitation(wedding)!;
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const dragY = useRef<number | null>(null);
  const [tree, setTree] = useState<CinematicNode | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [viewport, setViewport] = useState({ width: 1440, height: 1000 });
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(wedding.is_thank_you_mode ? 'open' : 'closed');
  const [lit, setLit] = useState(0);
  const [reduced, setReduced] = useState(false);
  const [music, setMusic] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [copied, setCopied] = useState('');
  const [bankOpen, setBankOpen] = useState(false);
  const [developed, setDeveloped] = useState<Set<number>>(new Set());
  const [selectedColor, setSelectedColor] = useState('');
  const [activePhoto, setActivePhoto] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [toast, setToast] = useState(0);
  const [language, setLanguage] = useState('en');
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const mobileEmerald = design.slug === 'emerald-lace' && viewport.width < 700;
  const sceneId = mobileEmerald ? 'emerald-lace-mobile' : design.slug;
  const locale = language === 'fr' ? 'fr-FR' : language === 'it' ? 'it-IT' : language === 'es' ? 'es-ES' : 'en-GB';
  const safeAudioUrl = wedding.background_music_url && wedding.id === 'preview' && wedding.background_music_url.startsWith('blob:')
    ? wedding.background_music_url
    : toSafeHttpUrl(wedding.background_music_url);
  const faq = useMemo(() => parseFAQItems(wedding.faq_items), [wedding.faq_items]);
  const note = (name: string) => faq.find(item => item.question.trim().toLowerCase() === name)?.answer || '';
  const questions = faq.filter(item => !reservedNotes.test(item.question.trim()) && !isVenueStorageNote(item.question) && !isInvitationContentNote(item.question));
  const venues = getWeddingVenues(wedding);
  const attire = parseDressCodeValue(wedding.dress_code, design.accent);
  const palette = getAttirePalette(attire.guests).filter(Boolean);
  const chosenColor = palette.includes(selectedColor) ? selectedColor : palette[0] || design.accent;
  const photos = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false ? [] : gallery.filter(Boolean);
  const captions = note('photo captions').split('\n').filter(Boolean);
  const primaryPhoto = wedding.is_thank_you_mode && wedding.show_photos_in_thank_you_mode === false ? undefined : wedding.couple_photo || wedding.hero_image || photos[0];
  const { timeLeft, isPast } = useCountdown(wedding.wedding_date, wedding.wedding_time);
  const calendar = wedding.is_thank_you_mode ? null : buildSmartCalendarLinks(wedding);
  const validDate = parseWeddingStartDateTime(wedding.wedding_date, '12:00');
  const names = `${wedding.bride_name} & ${wedding.groom_name}`;
  const destination = (wedding.venue_address || wedding.venue_name || '').split(',').slice(-2).join(',').trim();
  const format = (options?: Intl.DateTimeFormatOptions) => validDate ? validDate.toLocaleDateString(locale, options || { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const hasExtraGifts = Boolean(wedding.gift_qr_image || hasList(wedding.gift_registry_links) || hasList(wedding.payment_links) || hasList(wedding.cash_funds));
  const hasGifts = Boolean(wedding.gift_account_number || hasExtraGifts);
  const [brideInitial, groomInitial] = invitationInitials(wedding);
  const values: Record<string, string> = {
    bride: wedding.bride_name, groom: wedding.groom_name, names,
    brideInitial, groomInitial,
    monogram: [brideInitial, groomInitial].filter(Boolean).join(' & '),
    date: format(), fullDate: format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    dateNumeric: validDate ? `${String(validDate.getDate()).padStart(2, '0')}.${String(validDate.getMonth() + 1).padStart(2, '0')}.${validDate.getFullYear()}` : '',
    dateDots: validDate ? `${String(validDate.getDate()).padStart(2, '0')} · ${String(validDate.getMonth() + 1).padStart(2, '0')} · ${validDate.getFullYear()}` : '',
    day: validDate ? String(validDate.getDate()) : '', month: format({ month: 'long' }), year: validDate ? String(validDate.getFullYear()) : '', weekday: format({ weekday: 'long' }),
    untilDate: validDate ? `Until ${format()}` : '', dateTime: [format({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), wedding.wedding_time].filter(Boolean).join(' · '),
    venue: wedding.venue_name, address: wedding.venue_address || '', destination, time: wedding.wedding_time,
    dateDestination: [destination, format()].filter(Boolean).join(' · '),
    invitation: wedding.is_thank_you_mode ? wedding.thank_you_message || 'Thank you for celebrating with us.' : note('invitation wording') || 'We would love to share our wedding day with you.',
    welcome: wedding.is_thank_you_mode ? wedding.thank_you_message || 'Thank you for celebrating with us.' : note('welcome message') || 'Together with our families, we invite you to join us as we begin our next chapter.',
    venueNote: note('venue note'), attire: attire.guests.attire, attireNotes: attire.guests.notes || note('attire guidance') || attire.guests.attire,
    dressLook: attire.bridesmaids?.attire || attire.guests.attire, suitLook: attire.groomsmen?.attire || attire.guests.attire,
    giftNote: note('gift note') || 'Your presence means so much to us. If you would like to give a gift, our details are below.',
    accountName: wedding.gift_account_name || names, bank: wedding.gift_bank || '', account: wedding.gift_account_number || '', bankLabel: wedding.gift_bank || 'Account number', bankCode: note('bank code'),
    quote: wedding.quote || '', transport: note('transport') || note('travel'),
    deadline: wedding.rsvp_deadline ? `Kindly reply by ${formatWeddingDate(wedding.rsvp_deadline, undefined, locale)}` : '',
    contact: wedding.contact_person || '', contactIntro: 'For questions about the day, please contact:', contactNote: 'We look forward to celebrating with you.',
    receptionVenue: wedding.reception_venue_name || '', receptionAddress: wedding.reception_venue_address || '', receptionTime: note('reception time'),
    welcomeDate: note('welcome date'), welcomeVenue: note('welcome venue'), welcomeAddress: note('welcome address'), welcomeNote: note('welcome event'), welcomeTime: note('welcome time'),
  };

  const later = useCallback((fn: () => void, delay: number) => { timers.current.push(setTimeout(fn, delay)); }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { if (wedding.is_thank_you_mode) setPhase('open'); }, [wedding.is_thank_you_mode]);
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === 'REPLAY_ENTRANCE') {
        setLit(0);
        setPhase(wedding.is_thank_you_mode ? 'open' : 'closed');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [wedding.is_thank_you_mode]);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(media.matches);
    update(); media.addEventListener('change', update);
    const element = rootRef.current;
    const resize = () => setViewport({ width: element?.clientWidth || innerWidth, height: innerHeight });
    resize(); const observer = new ResizeObserver(resize); if (element) observer.observe(element);
    window.addEventListener('resize', resize);
    return () => { observer.disconnect(); media.removeEventListener('change', update); window.removeEventListener('resize', resize); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    fetch(`/templates/cinematic/${sceneId}.json?v=${INVITATION_CONTENT_REVISION}`, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Invitation artwork could not load');
      return response.json();
    }).then(setTree).catch(error => { if (error.name !== 'AbortError') setLoadError(true); });
    return () => controller.abort();
  }, [sceneId, retry]);
  useEffect(() => {
    if (language === 'en') return;
    const controller = new AbortController();
    fetch(`/templates/cinematic/locales/${design.slug}.json?v=${INVITATION_CONTENT_REVISION}`, { signal: controller.signal }).then(r => r.ok ? r.json() : {}).then(setTranslations).catch(error => { if (error.name !== 'AbortError') setTranslations({}); });
    return () => controller.abort();
  }, [language, design.slug]);
  useEffect(() => {
    if (!tree || phase === 'open') return;
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { if (document.body.style.overflow === 'hidden') document.body.style.overflow = before; };
  }, [tree, phase]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root || !tree) return;
    const elements = root.querySelectorAll('.ti-rv,.am-rv,.es-rv,.es-step');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add(entry.target.classList.contains('es-step') ? 'on' : entry.target.classList.contains('ti-rv') ? 'ti-in' : entry.target.classList.contains('am-rv') ? 'am-in' : 'in'); observer.unobserve(entry.target); }
    }), { threshold: .08 });
    elements.forEach(element => { if (reduced) element.classList.add(element.classList.contains('es-step') ? 'on' : element.classList.contains('ti-rv') ? 'ti-in' : element.classList.contains('am-rv') ? 'am-in' : 'in'); else observer.observe(element); });
    return () => observer.disconnect();
  }, [tree, reduced, wedding, language]);
  useEffect(() => {
    if (design.slug !== 'wisteria' || reduced || !tree) return;
    let frame = 0;
    const update = () => { frame = 0; const hero = rootRef.current?.querySelector<HTMLElement>('.ti-hero'); const scene = rootRef.current?.querySelector<HTMLElement>('.ti-scene'); if (hero && scene) scene.style.setProperty('--sp', String(Math.min(1, Math.max(0, -hero.getBoundingClientRect().top / hero.offsetHeight)))); };
    const scroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', scroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', scroll); };
  }, [design.slug, reduced, tree]);

  const playMusic = async () => {
    if (!audioRef.current || !wedding.background_music_enabled) return;
    try { await audioRef.current.play(); setMusic(true); setMusicError(''); }
    catch { setMusic(false); setMusicError('Music could not play. Tap to try again.'); }
  };
  const finishOpening = () => {
    if (document.activeElement?.closest('[data-cinematic-open]')) {
      const heading = rootRef.current?.querySelector('h1');
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    }
    setPhase('open');
  };
  const open = () => {
    if (phase !== 'closed') return;
    void playMusic();
    if (reduced) { setLit(13); finishOpening(); return; }
    setPhase('opening');
    if (design.slug === 'amalfi' && videoRef.current) {
      void videoRef.current.play().catch(finishOpening);
      later(finishOpening, 7500); // Keep the invitation reachable if media never finishes.
    } else if (design.slug === 'emerald-lace') {
      for (let i = 1; i <= 13; i++) later(() => setLit(i), 160 + i * 85);
      later(finishOpening, 1900);
    } else later(finishOpening, 3100);
  };
  const copy = async (value: string) => {
    const ok = await copyToClipboard(value);
    setCopied(ok ? 'Copied' : 'Could not copy. Select the account number above.');
    later(() => setCopied(''), 3500);
  };
  const translate = (value: string) => language === 'en' ? value : translations[value] || value;
  const monthCalendar = () => {
    if (!validDate) return null;
    const wisteria = design.slug === 'wisteria';
    const offset = (new Date(validDate.getFullYear(), validDate.getMonth(), 1).getDay() + (wisteria ? 0 : 6)) % 7;
    const days = new Date(validDate.getFullYear(), validDate.getMonth() + 1, 0).getDate();
    const week = wisteria ? ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return <div className={wisteria ? 'ti-cal ti-rv' : 'es-cal'} style={{ width: '100%', marginInline: 'auto' }} data-cinematic-calendar>
      {wisteria && <p className="ti-cal-month">{format({ month: 'long', year: 'numeric' })}</p>}
      <div className={wisteria ? 'ti-cal-grid' : 'es-grid'}>
        {week.map(day => <span className={wisteria ? 'ti-cal-head' : 'es-wd'} key={day}>{translate(day)}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={`space-${i}`} />)}
        {Array.from({ length: days }, (_, i) => { const current = i + 1 === validDate.getDate(); const content = <>{current && heart(wisteria ? 'ti-cal-heart' : 'es-heart')}<b>{i + 1}</b></>; return current && calendar ? <a aria-label={`Save ${format()} to calendar`} href={calendar.google} target="_blank" rel="noopener noreferrer" key={i} data-calendar-day={i + 1} className={wisteria ? 'ti-cal-day is-day' : 'es-day special'}>{content}</a> : <span key={i} className={wisteria ? 'ti-cal-day' : 'es-day'}>{content}</span>; })}
      </div>
    </div>;
  };

  function renderNode(node: CinematicNode, path = 'root', context: RenderContext = {}): ReactNode {
    if (typeof node === 'string') return translate(node);
    const cls = node.className || '';
    const section = cinematicSectionIds[design.slug][node.uid];
    if (section) context = { ...context, section };
    if (section === 'venue') {
      if (!venues.available.length) return null;
      if (design.slug !== 'emerald-lace' && !context.venue) return venues.available.map(venue => renderNode(node, `${path}-${venue.role}`, { ...context, venue }));
    }
    if (design.slug === 'emerald-lace' && [166, 174].includes(node.uid)) {
      const venue = node.uid === 174 ? venues.reception : venues.ceremony;
      if (!venue.hasContent) return null;
      context = { ...context, venue };
    }
    if (design.slug === 'emerald-lace' && [167, 175].includes(node.uid) && !context.venue?.photos.length) return null;
    const isHero = hasClass(node, 'ti-hero') || hasClass(node, 'am-hero') || hasClass(node, 'el');
    if (section) {
      if (wedding.is_thank_you_mode && ['venue', 'countdown', 'timeline', 'menu', 'attire', 'gift', 'travel', 'welcome', 'stay', 'rsvp'].includes(section)) return null;
      if (wedding.is_save_the_date && ['timeline', 'menu', 'gift', 'travel', 'welcome', 'stay'].includes(section)) return null;
      if (section === 'countdown' && (!validDate || isPast) && design.slug !== 'emerald-lace') return null;
      if (section === 'gift' && !hasGifts) return null;
      if (section === 'timeline' && !wedding.program_timeline?.trim()) return null;
      if (section === 'menu' && !note('menu').replace(/[|\s]/g, '')) return null;
      if (section === 'travel' && !values.transport) return null;
      if (section === 'stay' && !note('accommodation').replace(/[|\s]/g, '')) return null;
      if (section === 'welcome' && !note('welcome event')) return null;
      if (section === 'photo' && !primaryPhoto) return null;
      if (section === 'gallery' && photos.length === 0) return null;
      if (section === 'contact' && !wedding.contact_person) return null;
      if (section === 'story' && !wedding.story) return null;
      if (section === 'faq' && questions.length === 0) return null;
      if (section === 'attire' && !wedding.dress_code) return null;
    }
    if (['ti-lang', 'am-lang', 'el-lang'].some(name => hasClass(node, name))) {
      const other = design.slug === 'wisteria' ? 'fr' : design.slug === 'amalfi' ? 'it' : 'es';
      const extraClass = phase === 'open' ? (design.slug === 'emerald-lace' ? 'on' : design.slug === 'amalfi' ? 'is-shown' : '') : '';
      return <div key={path} className={classes(node, extraClass)} role="group" aria-label="Language">{['en', other].map(lang => <button key={lang} type="button" aria-pressed={language === lang} className={language === lang ? design.slug === 'emerald-lace' ? 'sel' : 'on' : ''} onClick={() => setLanguage(lang)}>{lang.toUpperCase()}</button>)}</div>;
    }
    if (['ti-music', 'am-music', 'el-music'].some(name => hasClass(node, name))) {
      if (!wedding.background_music_enabled || !safeAudioUrl) return null;
      return <button key={path} type="button" className={classes(node, phase === 'open' ? `on is-visible is-shown ${music ? 'is-on' : ''}` : '')} title={wedding.background_music_title || 'Wedding music'} aria-label={music ? 'Pause music' : 'Play music'} aria-pressed={music} onClick={() => { if (music) { audioRef.current?.pause(); setMusic(false); } else void playMusic(); }}>{music ? <Music2 size={20} /> : <VolumeX size={20} />}</button>;
    }
    if (node.tag === 'form') return <div key={path} className="qw-cinematic-reply">{isExpired ? <p>Replies for this invitation are closed.</p> : wedding.id === 'preview' ? <><p className="qw-preview-note">Sample invitation · replies are not sent.</p><div onSubmitCapture={event => { event.preventDefault(); event.stopPropagation(); }}><RSVPForm weddingId="preview" wedding={{ ...wedding, background_style: 'paper', rsvp_search_guest_list: false }} /></div></> : <RSVPForm weddingId={wedding.id} wedding={{ ...wedding, background_style: 'paper' }} />}</div>;
    if (hasClass(node, 'ti-cal') || hasClass(node, 'es-cal')) return <div key={path} style={{ width: '100%' }}>{monthCalendar()}</div>;
    if (['ti-count', 'am-count', 'es-count'].some(name => hasClass(node, name))) {
      if (!validDate || isPast || wedding.is_thank_you_mode) return null;
      return createElement(node.tag, { key: path, className: cls, 'data-cinematic-countdown': true }, ...Object.entries(timeLeft).map(([label, value], index) => <div key={label} className={design.slug === 'wisteria' ? 'ti-count-cell' : design.slug === 'amalfi' ? `am-count-cell ${index === 0 ? 'am-count-days' : ''}` : ''}>{design.slug === 'amalfi' ? <><b>{String(value).padStart(2, '0')}</b><i>{translate(label[0].toUpperCase() + label.slice(1))}</i></> : <><strong className={design.slug === 'wisteria' ? 'ti-count-num' : undefined}>{String(value).padStart(2, '0')}</strong><span className={design.slug === 'wisteria' ? 'ti-count-lab' : undefined}>{translate(label[0].toUpperCase() + label.slice(1))}</span></>}</div>));
    }
    if (hasClass(node, 'am-story')) return <div key={path} className={cls}>{wedding.story?.split(/\n+/).filter(Boolean).map((p, i) => <p key={i} className="am-body am-narrow am-rv">{p}</p>)}</div>;
    if (['ti-bank', 'am-bank-in', 'es-bank'].some(name => hasClass(node, name)) && !wedding.gift_account_number) return <div key={path} className="qw-cinematic-gifts"><GiftSection id="gift-options" wedding={wedding} /></div>;
    if (hasClass(node, 'ti-menu-content')) return <div key={path} className={cls}>{note('menu').split('\n').filter(Boolean).map((line, i) => { const [title, dish, detail] = line.split('|').map(x => x.trim()); return <div className="ti-course" key={i}><p className="ti-course-name">{title}</p><p className="ti-course-dish">{dish}</p>{detail && <p className="ti-course-note">{detail}</p>}</div>; })}</div>;
    if (hasClass(node, 'ti-legs')) return null;
    if (hasClass(node, 'am-hotels')) return <div key={path} className={cls}>{note('accommodation').split('\n').filter(Boolean).map((line, i) => { const [hotel, price, address, url] = line.split('|').map(x => x.trim()); const href = toSafeHttpUrl(url); return <article key={i} className="am-hotel am-rv"><h3 className="am-hotel-name">{hotel}</h3>{price && <p className="am-hotel-price">{price}</p>}{address && <p className="am-hotel-text">{address}</p>}{href && <a className="am-btn am-btn-ghost" href={href} target="_blank" rel="noopener noreferrer">{translate('Book your stay')}</a>}</article>; })}</div>;
    if (hasClass(node, 'es-qa')) return <div key={path} className={cls}>{questions.map((item, i) => <div key={i} className={`es-q ${openFaq === i ? 'open' : ''}`}><button type="button" aria-expanded={openFaq === i} aria-controls={`cinematic-answer-${i}`} onClick={() => setOpenFaq(openFaq === i ? null : i)}>{item.question}<i aria-hidden="true" /></button><div className="es-a" id={`cinematic-answer-${i}`} inert={openFaq !== i}><p className="es-text">{item.answer}</p></div></div>)}</div>;
    if (hasClass(node, 'ti-timeline') || hasClass(node, 'am-tl') || hasClass(node, 'es-tl')) {
      const rows = node.children.filter((n): n is ElementNode => typeof n !== 'string');
      const entries = (wedding.program_timeline || '').split('\n').filter(Boolean).map(line => { const [start, ...rest] = line.split(/\s+(?:-|–|—)\s+/); const [title, detail] = rest.join(' - ').split('|'); return { time: rest.length ? start : '', title: rest.length ? title.trim() : start, detail: detail?.trim() || '' }; });
      return createElement(node.tag, { key: path, className: cls }, entries.map((entry, index) => {
        const row = rows[index % rows.length]; if (!row) return null;
        const overrides: Record<number, string> = {};
        const bind = (n: CinematicNode) => { if (typeof n === 'string') return; if (/\b(?:ti-tl-time|am-tl-time|es-stime)\b/.test(n.className || '')) overrides[n.uid] = entry.time; if (/\b(?:ti-tl-title|am-tl-title|es-stitle)\b/.test(n.className || '')) overrides[n.uid] = entry.title; if (/\b(?:ti-tl-place|es-stext)\b/.test(n.className || '')) overrides[n.uid] = entry.detail; n.children.forEach(bind); }; bind(row);
        return renderNode(row, `${path}-${index}`, { text: overrides });
      }));
    }
    if (hasClass(node, 'am-week') && validDate) return <div key={path} className={cls}>{[-2, -1, 0, 1, 2].map(offset => { const d = new Date(validDate); d.setDate(d.getDate() + offset); return <span key={offset} className={offset === 0 ? 'is-day' : ''}><em>{d.toLocaleDateString(locale, { weekday: 'short' })}</em>{offset === 0 ? <span className="am-week-heart">{heart()}<b>{d.getDate()}</b></span> : <b>{d.getDate()}</b>}</span>; })}</div>;
    if (hasClass(node, 'ti-gal')) return <div key={path} className={cls}><div className="ti-gal-track" ref={galleryRef} onScroll={event => { const track = event.currentTarget; const center = track.scrollLeft + track.clientWidth / 2; const nearest = [...track.children].map((child, i) => ({ i, distance: Math.abs((child as HTMLElement).offsetLeft + child.clientWidth / 2 - center) })).sort((a, b) => a.distance - b.distance)[0]; if (nearest) setActivePhoto(nearest.i); }}>{photos.map((photo, i) => <figure key={i} className={`ti-gal-item ${activePhoto === i ? 'is-on' : ''}`}><SafeWeddingImage src={photo} alt={`Our wedding memory ${i + 1}`} loading="lazy" /></figure>)}</div><div className="ti-gal-nav">{[-1, 1].map(direction => <button type="button" key={direction} aria-label={direction === -1 ? 'Previous photo' : 'Next photo'} onClick={() => { const index = (activePhoto + direction + photos.length) % photos.length; const track = galleryRef.current; const item = track?.children[index] as HTMLElement | undefined; if (track && item) track.scrollTo({ left: item.offsetLeft - track.offsetLeft - track.clientWidth / 2 + item.clientWidth / 2, behavior: reduced ? 'instant' : 'smooth' }); setActivePhoto(index); }}>{direction === -1 ? '‹' : '›'}</button>)}</div></div>;
    if (hasClass(node, 'es-pols')) {
      const frames = node.children.filter((n): n is ElementNode => typeof n !== 'string');
      return <div key={path} className={`es-pols n${Math.min(photos.length, 6)}`}>{photos.slice(0, 6).map((photo, i) => { const frame = frames[i % frames.length]; return frame ? renderNode({ ...frame, className: `es-pol p${i % 3}${developed.has(i) ? ' dev' : ''}`, attrs: { ...frame.attrs, 'data-photo-index': String(i) } }, `${path}-${i}`, { photo, caption: captions[i] || `Our moment ${i + 1}` }) : null; })}</div>;
    }
    if (hasClass(node, 'ti-palette') || hasClass(node, 'am-palette') || hasClass(node, 'es-chips')) return <div key={path} className={cls}>{palette.map(color => hasClass(node, 'es-chips') ? <button key={color} type="button" className={chosenColor === color ? 'on' : ''} style={{ backgroundColor: color }} aria-label={colorNames[color.toLowerCase()] || color} aria-pressed={chosenColor === color} onClick={() => setSelectedColor(color)} /> : <span key={color} style={{ backgroundColor: color }} title={color} />)}</div>;
    if (hasClass(node, 'es-chipname')) return <p key={path} className={cls} aria-live="polite">{colorNames[chosenColor.toLowerCase()] || chosenColor}</p>;
    if (hasClass(node, 'es-dos')) return note('attire guidance') ? <p key={path} className="es-text">{note('attire guidance')}</p> : null;
    if (node.tag === 'img' && (hasClass(node, 'ti-illus-guests') || hasClass(node, 'am-art-guests'))) {
      return <div key={path} className={classes(node, 'qw-cinematic-attire')} data-cinematic-attire="guests"><AttireIllustration variant="guests" color={attire.guests.dressColor || attire.guests.color} suitColor={attire.guests.suitColor} artwork={attire.guests.artwork} /></div>;
    }
    if (design.slug === 'emerald-lace' && node.tag === 'img' && [279, 286].includes(node.uid)) {
      const variant = node.uid === 279 ? 'bridesmaids' : 'groomsmen';
      const preference = attire[variant] || attire.guests;
      return <div key={path} className="qw-cinematic-attire" data-cinematic-attire={variant}><AttireIllustration variant={variant} layout="portrait" color={variant === 'groomsmen' ? preference.suitColor || preference.color : preference.dressColor || preference.color} suitColor={preference.suitColor} artwork={preference.artwork} /></div>;
    }
    if (design.slug === 'wisteria' && [341, 347].includes(node.uid)) return null;
    if (design.slug === 'emerald-lace' && node.uid === 381 && !note('bank code')) return null;

    const attrs: Record<string, unknown> = { key: path };
    for (const [key, value] of Object.entries(node.attrs)) {
      if (key === 'href' || key === 'src' || key === 'poster' || key === 'autoplay' || key === 'playsinline' || key.startsWith('on')) continue;
      attrs[key.startsWith('aria-') || key.startsWith('data-') ? key : key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()).replace('tabindex', 'tabIndex')] = value;
    }
    let className = cls;
    let style: CSSProperties & Record<string, string | number> = { ...node.style };
    if (node.uid === 0) {
      const nameScale = Math.min(1, 17 / Math.max(wedding.bride_name.length, wedding.groom_name.length, 1));
      if (nameScale < 1 && design.slug !== 'emerald-lace') style['--names-k'] = (design.slug === 'wisteria' ? 1.45 : 1) * Math.max(.4, nameScale);
      if (design.slug === 'wisteria' && phase !== 'closed') className += ' ti-opened';
      if (design.slug === 'amalfi' && phase === 'open') className += ' am-opened';
      if (design.slug === 'emerald-lace') { className = `elw ${mobileEmerald ? 'tall' : 'wide'}`; style['--cw'] = `${mobileEmerald ? viewport.width * .88 : viewport.height * .337}px`; }
      if (wedding.motif_color && wedding.motif_color.toLowerCase() !== design.accent.toLowerCase()) {
        if (design.slug === 'wisteria') style['--wine'] = wedding.motif_color;
        else if (design.slug === 'amalfi') style['--c-head'] = wedding.motif_color;
        else style['--ink'] = wedding.motif_color;
      }
      if (wedding.font_style && wedding.font_style !== design.fontStyle) {
        const font = getWeddingFontVariables(wedding.font_style)['--font-serif'] || FONT_STYLE_OVERRIDES[wedding.font_style]?.['--font-serif'];
        if (font) { style['--script'] = font; style['--names'] = font; style['--serif'] = font; style['--titles'] = font; style['--body'] = font; }
      }
      attrs.lang = language;
    }
    if (isHero) attrs.id = 'invitation';
    if (hasClass(node, 'am-rest')) attrs.id = 'details';
    if (section) { attrs.id = section === 'venue' && context.venue?.role === 'reception' && venues.ceremony.hasContent ? 'reception-venue' : section; attrs['data-cinematic-section'] = section; }
    if ((section === 'venue' && context.venue) || (design.slug === 'emerald-lace' && [166, 174].includes(node.uid))) attrs['data-wedding-venue'] = context.venue?.role;
    if (hasClass(node, 'es-venues') && venues.available.length === 1) { style.gridTemplateColumns = 'minmax(0, 1fr)'; style.maxWidth = '27rem'; style.marginInline = 'auto'; }
    const isOpenControl = hasClass(node, 'ti-doors') || hasClass(node, 'am-cover') || hasClass(node, 'el-hint') || hasClass(node, 'el-tassel');
    if (isOpenControl) {
      attrs['data-cinematic-open'] = true;
      attrs['aria-label'] = design.slug === 'emerald-lace' ? 'Pull the cord to light the chandelier' : `Open ${design.name} invitation`;
      attrs.onClick = open;
      attrs.onKeyDown = (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } };
      attrs.role = 'button'; attrs.tabIndex = phase === 'closed' ? 0 : -1;
      if (phase === 'open') attrs['aria-hidden'] = true;
    }
    if (hasClass(node, 'el-tassel')) {
      attrs.onPointerDown = (event: React.PointerEvent<HTMLElement>) => { dragY.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId); };
      attrs.onPointerMove = (event: React.PointerEvent) => { if (dragY.current !== null && event.clientY - dragY.current > 24) { dragY.current = null; open(); } };
      attrs.onPointerUp = () => { dragY.current = null; };
      attrs.onPointerCancel = () => { dragY.current = null; };
    }
    if (hasClass(node, 'am-cover')) { if (phase === 'opening') className += ' is-playing'; if (phase === 'open') style = { ...style, opacity: 0, visibility: 'hidden', pointerEvents: 'none', transition: 'opacity 1.2s ease, visibility 0s linear 1.2s' }; }
    if (design.slug === 'emerald-lace') {
      const base = mobileEmerald ? { w: 390, h: 869.595, y: -17.3919, cardW: 343.2, cardH: 410.163, cardY: 341.837 } : { w: 1791.67, h: 1000, y: 0, cardW: 589.75, cardH: 337, cardY: 629 };
      const scale = Math.max(viewport.width / base.w, viewport.height / base.h);
      const roomW = base.w * scale, roomH = base.h * scale;
      const roomY = (viewport.height - roomH) / 2;
      if (hasClass(node, 'el')) { className = `el ${mobileEmerald ? 'tall' : 'wide'}`; style.height = viewport.height; }
      if (hasClass(node, 'el-room')) style = { left: (viewport.width - roomW) / 2, top: roomY, width: roomW, height: roomH };
      if (hasClass(node, 'el-flame')) { for (const key of ['left', 'top', 'width', 'height'] as const) style[key] = parseFloat(node.style[key]) * scale; if (lit > node.uid - 6) className += ' on'; }
      if (hasClass(node, 'el-warm')) { style.left = roomW / 2; style.top = parseFloat(node.style.top) * scale; if (phase !== 'closed') className += phase === 'open' ? ' on' : ' half'; }
      if (hasClass(node, 'el-full') && phase === 'open') className += ' on';
      if (hasClass(node, 'el-lit') && lit > 0) {
        const candles: ElementNode[] = [];
        const find = (n: CinematicNode) => { if (typeof n === 'string') return; if (hasClass(n, 'el-flame') && n.uid - 6 < lit) candles.push(n); n.children.forEach(find); }; if (tree) find(tree);
        const mask = candles.map(n => `radial-gradient(circle ${parseFloat(n.style.width) * scale * 1.5}px at ${parseFloat(n.style.left) * scale}px ${parseFloat(n.style.top) * scale}px,#000 10%,transparent 100%)`).join(',');
        style.maskImage = mask; style.WebkitMaskImage = mask;
      }
      if (hasClass(node, 'el-cord')) { style.left = viewport.width / 2; style.top = roomY + (parseFloat(node.style.top) - base.y) * scale; style['--l'] = `${Math.max(80, viewport.height * (mobileEmerald ? .12 : .13))}px`; style['--up'] = `-${viewport.height}px`; if (phase !== 'closed') className += ' gone'; }
      if (hasClass(node, 'el-hint')) { style.left = viewport.width / 2; style.top = mobileEmerald ? viewport.height * .607 : viewport.height * .82; if (phase !== 'closed') className += ' off'; }
      if (hasClass(node, 'el-card')) { const ratio = mobileEmerald ? viewport.width / 390 : viewport.height / 1000; style = { width: base.cardW * ratio, height: base.cardH * ratio, left: (viewport.width - base.cardW * ratio) / 2, top: mobileEmerald ? viewport.height * .892 - base.cardH * ratio : viewport.height * .629 }; if (phase === 'open') className += ' on'; }
      if (hasClass(node, 'el-fit')) style.transform = mobileEmerald ? 'scale(1)' : 'scale(.949296)';
      if (hasClass(node, 'el-names') && Math.max(wedding.bride_name.length, wedding.groom_name.length) > 17) style.fontSize = `calc(var(--cw) * ${Math.max(.085, .2 * 17 / Math.max(wedding.bride_name.length, wedding.groom_name.length))})`;
      if (hasClass(node, 'el-scroll') && phase === 'open') className += ' on';
      if (hasClass(node, 'es-look-ph')) style['--sel'] = chosenColor;
    }
    if (hasClass(node, 'am-bank') && bankOpen) className += ' is-open';
    if (hasClass(node, 'es-pol')) { const index = Number(node.attrs['data-photo-index'] || '0'); attrs.onClick = () => setDeveloped(previous => new Set(previous).add(index)); attrs['aria-pressed'] = developed.has(index); attrs['aria-label'] = `Develop photo ${index + 1}`; }
    if (hasClass(node, 'es-glasses')) { attrs.onClick = () => { setToast(0); later(() => setToast(Date.now()), 20); }; attrs['aria-label'] = 'Tap the glasses for a toast'; if (toast) className += ' go'; }
    if (hasClass(node, 'es-cheers') && toast) { className += ' on'; attrs.role = 'status'; }
    const label = textOf(node).trim().toLowerCase();
    if (node.tag === 'button') {
      attrs.type = 'button';
      if (/^copy/.test(label)) { attrs.onClick = () => void copy(design.slug === 'emerald-lace' && node.uid === 384 ? values.bankCode : values.account); attrs['aria-label'] = design.slug === 'emerald-lace' && node.uid === 384 ? 'Copy bank code' : 'Copy account number'; }
      if (label === 'view bank details') { attrs.onClick = () => setBankOpen(!bankOpen); attrs['aria-expanded'] = bankOpen; }
    }
    if (node.tag === 'a') {
      let href: string | null = null;
      if (/calendar|save the date/.test(label)) href = !calendar ? null : context.venue ? context.venue.time ? buildSmartCalendarLinks({ ...wedding, venue_name: context.venue.name, venue_address: context.venue.address, wedding_time: context.venue.time })?.google || null : null : calendar.google;
      else if (/map/.test(label)) { const welcomeLocation = context.section === 'welcome' ? [values.welcomeVenue, values.welcomeAddress].filter(Boolean).join(', ') : ''; href = context.venue?.directions || (welcomeLocation ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(welcomeLocation)}` : null); }
      if (!href) return null;
      attrs.href = href; attrs.target = '_blank'; attrs.rel = 'noopener noreferrer';
    }
    attrs.className = className; attrs.style = style;
    if (node.tag === 'h2') {
      const font = wedding.section_title_font_style !== design.titleFontStyle ? ({ 'editorial-serif': 'var(--font-bodoni)', 'romantic-script': 'var(--font-script)', 'modern-sans': 'var(--font-modern)' } as Record<string, string>)[wedding.section_title_font_style || ''] : '';
      if (font) style.fontFamily = font;
      if (wedding.section_title_color_style && !['default', 'motif'].includes(wedding.section_title_color_style)) Object.assign(style, getSectionTitleStyle(wedding).style, { color: 'transparent', backgroundClip: 'text', WebkitBackgroundClip: 'text' });
    }
    if (['monogram', 'brideInitial', 'groomInitial'].includes(cinematicBindings[design.slug][node.uid] || '')) {
      if (wedding.logo_color) style.color = wedding.logo_color;
      if (wedding.logo_font) style.fontFamily = 'var(--wedding-logo-font, inherit)';
    }

    const binding = cinematicBindings[design.slug][node.uid];
    let children: ReactNode[] = node.children.map((child, index) => renderNode(child, `${path}-${index}`, context));
    if (binding) {
      if (['names', 'monogram'].includes(binding) && node.children.some(child => typeof child !== 'string' && ['i', 'span'].includes(child.tag))) {
        const middle = node.children.find(child => typeof child !== 'string' && ['i', 'span'].includes(child.tag));
        children = [binding === 'monogram' ? values.brideInitial : values.bride, middle ? renderNode(middle, `${path}-amp`) : ' & ', binding === 'monogram' ? values.groomInitial : values.groom];
      } else children = [context.venue && ['venue', 'receptionVenue'].includes(binding) ? context.venue.name : context.venue && ['address', 'receptionAddress', 'destination'].includes(binding) ? context.venue.address : context.venue && ['time', 'receptionTime'].includes(binding) ? context.venue.time : context.venue && binding === 'dateTime' ? [values.fullDate, context.venue.time].filter(Boolean).join(' · ') : values[binding] || ''];
    } else if (section === 'venue' && context.venue && venues.available.length > 1) {
      const rawText = textOf(node).trim();
      if (/^(The celebration will take place at|Ceremony|Where we celebrate)$/i.test(rawText) && node.children.every(c => typeof c === 'string')) {
        children = [context.venue.label];
      }
    }
    if (context.text?.[node.uid] !== undefined) children = [context.text[node.uid]];
    if (section === 'venue' && design.slug === 'wisteria' && context.venue?.photos.length) children.push(<div key={`${path}-venue-photos`} className="qw-venue-photos" style={{ maxWidth: '24rem', margin: '1.5rem auto' }}>{context.venue.photos.map((src, index) => <SafeWeddingImage key={index} src={src} alt={`${context.venue?.label} venue`} loading="lazy" style={{ width: '100%', maxHeight: '22rem', objectFit: 'cover', borderRadius: '.75rem', marginTop: '.75rem' }} />)}</div>);
    if (context.venue && (section === 'venue' && design.slug === 'amalfi' || design.slug === 'emerald-lace' && [166, 174].includes(node.uid)) && context.venue.photos.length > 1) children.push(<div key={`${path}-venue-photos`} className="qw-venue-photos">{context.venue.photos.slice(1).map((src, index) => <SafeWeddingImage key={index} src={src} alt={`${context.venue?.label} venue`} loading="lazy" style={{ width: '100%', maxWidth: '24rem', maxHeight: '22rem', objectFit: 'cover', margin: '.75rem auto' }} />)}</div>);
    if (section === 'gift' && wedding.gift_account_number && hasExtraGifts) children.push(<div className="qw-cinematic-gifts" key={`${path}-gift-options`}><GiftSection id="gift-options" wedding={{ ...wedding, gift_bank: '', gift_account_name: '', gift_account_number: '' }} /></div>);
    if (node.tag === 'button' && /^copy/.test(label)) children = [copied || translate('Copy account number')];
    if (section === 'rsvp' && design.slug !== 'emerald-lace' && questions.length) children.unshift(<section key={`${path}-faq`} id="faq" className="qw-extra-faq"><h2>Good to know</h2><div className="es-qa">{questions.map((item, i) => <div className={`es-q ${openFaq === i ? 'open' : ''}`} key={i}><button type="button" aria-expanded={openFaq === i} onClick={() => setOpenFaq(openFaq === i ? null : i)}>{item.question}<i aria-hidden="true" /></button><div className="es-a" inert={openFaq !== i}><p>{item.answer}</p></div></div>)}</div></section>);
    if (hasClass(node, 'es-pol-cap') && context.caption) children = [context.caption];
    if (node.tag === 'video') return <video {...attrs} key={path} ref={videoRef} src={node.attrs.src} poster={node.attrs.poster} muted playsInline preload="metadata" onEnded={finishOpening} onError={() => { if (phase === 'opening') finishOpening(); }} />;
    if (node.tag === 'img') {
      const photo = context.photo || (design.slug === 'wisteria' && node.uid === 279 ? primaryPhoto : undefined);
      const venueImage = design.slug === 'emerald-lace' && [168, 176].includes(node.uid) || design.slug === 'amalfi' && node.uid === 184;
      const src = venueImage ? context.venue?.photos[0] : photo || node.attrs.src;
      if (!src) return null;
      return <SafeWeddingImage {...attrs} key={path} src={src} alt={venueImage ? `${context.venue?.label} venue` : photo ? context.caption || 'Our wedding memory' : ''} loading={isHero || node.uid < 55 ? 'eager' : 'lazy'} />;
    }
    const element = createElement(svgNames[node.tag] || node.tag, attrs, ...children);
    return section === 'closing' ? <Fragment key={path}><InvitationContentSections wedding={wedding} gallery={photos} designId={design.id} />{element}</Fragment> : element;
  }

  return <div ref={rootRef} data-cinematic-invitation={design.slug} data-cinematic-phase={phase} className="qw-cinematic" style={{ '--primary': wedding.motif_color || design.accent, '--color-primary': wedding.motif_color || design.accent, '--qw-paper': design.paper } as CSSProperties}>
    {!tree && <div className="qw-cinematic-loading" role="status">{loadError ? <><p>The invitation could not load.</p><button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></> : <p>Preparing your invitation…</p>}</div>}
    {tree && renderNode(tree)}
    {design.slug === 'amalfi' && <h1 className="qw-cinematic-sr">{names}</h1>}
    {tree && design.slug === 'wisteria' && phase !== 'closed' && !reduced && <Butterflies />}
    {wedding.background_music_enabled && safeAudioUrl && <audio ref={audioRef} src={safeAudioUrl} loop preload="none" />}
    <p className="qw-cinematic-sr" role="status">{copied || musicError}</p>
  </div>;
}

function Butterflies() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, context = canvas?.getContext('2d'); if (!canvas || !context) return;
    let raf = 0, last = 0;
    const paint = (time: number) => {
      raf = requestAnimationFrame(paint); if (document.hidden || time - last < 32) return; last = time;
      if (canvas.width !== innerWidth || canvas.height !== innerHeight) { canvas.width = innerWidth; canvas.height = innerHeight; }
      context.clearRect(0, 0, canvas.width, canvas.height);
      const colors = ['#c6b0da', '#e2a0bb', '#a7c6de', '#e8d08e'];
      for (let i = 0; i < 12; i++) {
        const t = time / 1000, x = ((i * 157 + t * (8 + i % 3 * 4)) % (canvas.width + 100)) - 50;
        const y = canvas.height * ((i * .127) % 1) + Math.sin(t * .45 + i) * 45;
        context.save(); context.translate(x, y); context.rotate(Math.sin(t * .7 + i) * .6); context.scale(.4 + Math.abs(Math.sin(t * 6 + i)) * .6, 1);
        context.fillStyle = colors[i % 4]; context.strokeStyle = '#82728b'; context.lineWidth = .45;
        for (const sign of [-1, 1]) { context.beginPath(); context.moveTo(0, 0); context.bezierCurveTo(sign * 21, -29, sign * 29, -4, sign * 4, 2); context.bezierCurveTo(sign * 23, 11, sign * 4, 25, 0, 0); context.fill(); context.stroke(); }
        context.restore();
      }
    };
    raf = requestAnimationFrame(paint); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="qw-cinematic-butterflies" aria-hidden="true" />;
}
