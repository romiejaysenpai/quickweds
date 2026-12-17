'use client';

import {
  createElement,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type TouchEvent,
} from 'react';
import { getImageProps } from 'next/image';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import { invitationInitials, invitationNotes, isInvitationContentNote } from '@/lib/invitation-content';
import { describeWeddingColor, getAttirePalette, parseDressCodeValue } from '@/lib/dress-code';
import { parseFAQItems } from '@/components/wedding/FAQSection';
import { isVenueStorageNote } from '@/lib/wedding-venues';
import { toSafeHttpUrl } from '@/lib/url-safety';
import RSVPForm from '@/components/RSVPForm';
import GiftSection from '@/components/wedding/GiftSection';
import GuestBook from '@/components/wedding/GuestBook';
import PostWeddingMemories from '@/components/wedding/PostWeddingMemories';
import { buildSmartCalendarLinks } from '@/components/wedding/SmartCalendar';
import InvitationContentSections from './InvitationContentSections';
import { formatWeddingDate, useCountdown } from './shared';
import './EditorialCinematicTemplate.css';

const EDITORIAL_SCENE_REVISION = '2026-12-13-responsive-media-v8';

const SORRENTO_COLOR_SWATCH_NAMES = [
  'Swatch / Sea blue',
  'Swatch / Sky',
  'Swatch / Lemon',
  'Swatch / Sand',
  'Swatch / Olive leaf',
  'Swatch / Coral',
  'Swatch / Linen',
];

function isDarkHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return true;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum < 0.58;
}

type EditorialNode =
  | string
  | {
      tag: string;
      uid: number;
      className?: string;
      attrs: Record<string, string>;
      style: Record<string, string>;
      children: EditorialNode[];
      binding?: string;
      slot?: string;
      action?: string;
      reveal?: boolean;
      ornament?: boolean;
      photoIndex?: number;
      bgPhotoIndex?: number;
      kenBurns?: boolean;
    };

type EditorialScene = {
  version: number;
  slug: string;
  css: string;
  hasEnvelope: boolean;
  svgTemplates?: EditorialNode | null;
  variants: {
    desktop?: { closed: EditorialNode | null; open: EditorialNode; menu?: EditorialNode | null };
    mobile?: { closed: EditorialNode | null; open: EditorialNode; menu?: EditorialNode | null };
  };
};

const ATTR_MAP: Record<string, string> = {
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  tabindex: 'tabIndex',
  for: 'htmlFor',
  'stroke-width': 'strokeWidth',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-miterlimit': 'strokeMiterlimit',
  'fill-rule': 'fillRule',
  'clip-rule': 'clipRule',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  'clip-path': 'clipPath',
  'fill-opacity': 'fillOpacity',
  'stroke-opacity': 'strokeOpacity',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'xlink:href': 'xlinkHref',
  autoplay: 'autoPlay',
  playsinline: 'playsInline',
  crossorigin: 'crossOrigin',
  disablepictureinpicture: 'disablePictureInPicture',
  disableremoteplayback: 'disableRemotePlayback',
  controlslist: 'controlsList',
  'text-anchor': 'textAnchor',
  'font-family': 'fontFamily',
  'font-size': 'fontSize',
  'font-weight': 'fontWeight',
  'letter-spacing': 'letterSpacing',
  'flood-color': 'floodColor',
  'flood-opacity': 'floodOpacity',
  'lighting-color': 'lightingColor',
  'dominant-baseline': 'dominantBaseline',
  'vector-effect': 'vectorEffect',
  'color-interpolation-filters': 'colorInterpolationFilters',
  basefrequency: 'baseFrequency',
  numoctaves: 'numOctaves',
  patternunits: 'patternUnits',
  patterncontentunits: 'patternContentUnits',
  filterunits: 'filterUnits',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  startoffset: 'startOffset',
  stddeviation: 'stdDeviation',
  surfacescale: 'surfaceScale',
  stitchtiles: 'stitchTiles',
  autocomplete: 'autoComplete',
  readonly: 'readOnly',
  maxlength: 'maxLength',
  colspan: 'colSpan',
  rowspan: 'rowSpan',
};

const SVG_TAGS: Record<string, string> = {
  lineargradient: 'linearGradient',
  radialgradient: 'radialGradient',
  clippath: 'clipPath',
  textpath: 'textPath',
  foreignobject: 'foreignObject',
  fedropshadow: 'feDropShadow',
  fegaussianblur: 'feGaussianBlur',
  fecolormatrix: 'feColorMatrix',
  fediffuselighting: 'feDiffuseLighting',
  fedistantlight: 'feDistantLight',
  fespecularlighting: 'feSpecularLighting',
  fepointlight: 'fePointLight',
  feturbulence: 'feTurbulence',
  fedisplacementmap: 'feDisplacementMap',
  feflood: 'feFlood',
  fecomposite: 'feComposite',
  femerge: 'feMerge',
  femergenode: 'feMergeNode',
  feoffset: 'feOffset',
  feblend: 'feBlend',
  animatetransform: 'animateTransform',
};

const VOID_TAGS = new Set([
  'img', 'br', 'hr', 'input', 'source', 'track', 'wbr', 'area', 'base', 'col', 'embed', 'link', 'meta', 'param',
]);

const SURFACE_THEMES: Record<string, { bg: string; ink: string }> = {
  'como-noir': { bg: '#141412', ink: '#f4f1ea' },
  'siena-script': { bg: '#121110', ink: '#f4f1ea' },
  'cedar-verse': { bg: '#4a202a', ink: '#f4efe6' },
  'crimson-seal': { bg: '#180204', ink: '#f4ecde' },
  'garnet-suite': { bg: '#3c060e', ink: '#f4ecde' },
  'sorrento-sun': { bg: '#faf6ee', ink: '#1b2d52' },
  'cotswold-manor': { bg: '#fdfbf7', ink: '#1c1f1d' },
  'travertine': { bg: '#f4f0eb', ink: '#2c2623' },
  'noir-edition': { bg: '#edece8', ink: '#141414' },
};
const VIEWPORT_LOCKED_SLUGS = new Set(['crimson-seal', 'garnet-suite', 'noir-edition']);
const CRIMSON_SLIDE_NAMES = ['Envelope', 'Invited', 'Couple', 'Timeline', 'Details', 'RSVP', 'Thank You'];

const NOIR_DESKTOP_VARIANTS: Record<number, string> = {
  1: 'framer-v-sfx4kf',
  2: 'framer-v-1mvlaim',
  3: 'framer-v-3jsvmn',
  4: 'framer-v-108kqfj',
};

const NOIR_MOBILE_VARIANTS: Record<number, string> = {
  1: 'framer-v-bl842g',
  2: 'framer-v-13n048w',
  3: 'framer-v-rca8ip',
  4: 'framer-v-l8wnph',
};

const NOIR_MOBILE_CONTAINERS: Record<string, number> = {
  'Event Info Container': 1,
  'Programme Container': 2,
  'FAQ Container': 3,
  'RSVP Container': 4,
};

const sceneText = new WeakMap<object, string>();

function textOf(node: EditorialNode | null | undefined): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  const cached = sceneText.get(node);
  if (cached !== undefined) return cached;
  const text = (node.children || []).map(textOf).join(' ');
  sceneText.set(node, text);
  return text;
}

// Keep each tick local to the clock. The scene tree stays stable between edits.
const ClockContext = createContext<Record<string, string>>({});

function InvitationClock({ wedding, enabled, children }: Pick<TemplateProps, 'wedding'> & { enabled: boolean; children: ReactNode }) {
  const { timeLeft } = useCountdown(enabled ? wedding.wedding_date : undefined, wedding.wedding_time);
  const values = Object.fromEntries(Object.entries(timeLeft).map(([unit, value]) =>
    [`count.${unit}`, String(value).padStart(2, '0')]));
  return <ClockContext.Provider value={values}>{children}</ClockContext.Provider>;
}

function ClockText({ format }: { format: string }) {
  const values = useContext(ClockContext);
  return format.replace(/\{\{(count\.\w+)\}\}/g, (_, unit) => values[unit] ?? '00');
}

function ClockLabel({ tag, attributes, label, children }: {
  tag: string; attributes: Record<string, unknown>; label: string; children: ReactNode;
}) {
  const values = useContext(ClockContext);
  const ariaLabel = label.replace(/\{\{(count\.\w+)\}\}/g, (_, unit) => values[unit] ?? '00');
  return createElement(tag, { ...attributes, 'aria-label': ariaLabel }, children);
}

export default function EditorialCinematicTemplate({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getCinematicInvitation(wedding)!;
  const rootRef = useRef<HTMLDivElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [scene, setScene] = useState<EditorialScene | null>(null);
  const [styled, setStyled] = useState(false);
  const [failed, setFailed] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(1440);
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(
    wedding.is_thank_you_mode ? 'open' : 'closed',
  );
  const [deckSlide, setDeckSlide] = useState(0);
  const [deckOpening, setDeckOpening] = useState(false);
  const [curtainOpen, setCurtainOpen] = useState(false);
  const [noirPanel, setNoirPanel] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqKeys, setOpenFaqKeys] = useState<Record<string, boolean>>((): Record<string, boolean> =>
    design.slug === 'sorrento-sun' ? { 'sorrento-faq-0': true } : {},
  );
  const [activeModal, setActiveModal] = useState<null | 'wishes' | 'gifts' | 'events' | 'venue' | 'rsvp' | 'countdown'>(
    null,
  );
  const [playing, setPlaying] = useState(false);

  const prefix = `ed-${design.slug}--`;
  const isCrimsonDeck = design.slug === 'crimson-seal';
  const isGarnet = design.slug === 'garnet-suite';
  const isNoir = design.slug === 'noir-edition';
  const isViewportLocked = VIEWPORT_LOCKED_SLUGS.has(design.slug);

  useEffect(() => {
    const update = () => setViewportWidth(window.innerWidth);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/templates/cinematic/editorial/${design.slug}.json?v=${EDITORIAL_SCENE_REVISION}`, {
      signal: controller.signal,
      cache: 'no-cache',
    })
      .then(res => {
        if (!res.ok) throw new Error('Scene unavailable');
        return res.json() as Promise<EditorialScene>;
      })
      .then(data => {
        setScene(data);
        if (!data.hasEnvelope || wedding.is_thank_you_mode) {
          setPhase('open');
        }
      })
      .catch(err => {
        if (err.name !== 'AbortError') setFailed(true);
      });
    return () => controller.abort();
  }, [design.slug, wedding.is_thank_you_mode]);

  useEffect(() => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `/templates/cinematic/editorial/${design.slug}.css?v=${EDITORIAL_SCENE_REVISION}`;
    link.onload = () => setStyled(true);
    link.onerror = () => setFailed(true);
    document.head.appendChild(link);
    return () => {
      link.remove();
    };
  }, [design.slug]);

  useEffect(() => {
    if (phase !== 'opening') return;
    const timer = window.setTimeout(() => setPhase('open'), 680);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // Crimson Seal 3D envelope opening -> Slide 1 ("Invited")
  useEffect(() => {
    if (!deckOpening) return;
    const timer = window.setTimeout(() => {
      setDeckOpening(false);
      setDeckSlide(1);
      setPhase('open');
    }, 820);
    return () => window.clearTimeout(timer);
  }, [deckOpening]);

  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!activeModal || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [activeModal]);

  // Keyboard navigation for Crimson Seal deck, Noir Edition drawers & modals
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeModal) setActiveModal(null);
        else if (curtainOpen) setCurtainOpen(false);
        else if (mobileMenuOpen) setMobileMenuOpen(false);
        else if (noirPanel !== null) setNoirPanel(null);
      }
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      if (isCrimsonDeck && deckSlide > 0 && !activeModal) {
        if (e.key === 'ArrowRight') setDeckSlide(prev => Math.min(CRIMSON_SLIDE_NAMES.length - 1, prev + 1));
        if (e.key === 'ArrowLeft') setDeckSlide(prev => Math.max(1, prev - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeModal, curtainOpen, mobileMenuOpen, noirPanel, isCrimsonDeck, deckSlide]);

  // Framer-style smooth IntersectionObserver scroll reveals for full-scroll templates & individual editorial frames
  useEffect(() => {
    if (!scene || !styled || phase !== 'open' || isViewportLocked) return;
    const container = rootRef.current;
    if (!container) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targets = [...container.querySelectorAll<HTMLElement>('[data-ed-reveal], [data-ed-frame-reveal]')];
    if (reduced) {
      targets.forEach(el => {
        if (el.hasAttribute('data-ed-reveal')) el.setAttribute('data-ed-reveal', 'visible');
        if (el.hasAttribute('data-ed-frame-reveal')) el.setAttribute('data-ed-frame-reveal', 'visible');
      });
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const el = entry.target as HTMLElement;
            if (el.hasAttribute('data-ed-reveal')) el.setAttribute('data-ed-reveal', 'visible');
            if (el.hasAttribute('data-ed-frame-reveal')) el.setAttribute('data-ed-frame-reveal', 'visible');
            observer.unobserve(el);
          }
        }
      },
      { rootMargin: '0px 0px -4% 0px', threshold: 0.04 },
    );
    targets.forEach(el => {
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        if (el.hasAttribute('data-ed-reveal')) el.setAttribute('data-ed-reveal', 'visible');
        if (el.hasAttribute('data-ed-frame-reveal')) el.setAttribute('data-ed-frame-reveal', 'visible');
      } else {
        observer.observe(el);
      }
    });
    return () => observer.disconnect();
  }, [scene, styled, phase, viewportWidth, isViewportLocked]);

  // Sorrento Sun: authentic scroll-linked horizontal Polaroid Gallery pan (Pin + Strip)
  useEffect(() => {
    if (design.slug !== 'sorrento-sun' || !scene || !styled || phase !== 'open') return;
    const container = rootRef.current;
    if (!container) return;
    const galleryEl = container.querySelector<HTMLElement>('[data-framer-name="Gallery"]');
    const stripEl = galleryEl?.querySelector<HTMLElement>('[data-framer-name="Strip"]');
    if (!galleryEl || !stripEl) return;

    let rafId = 0;
    const syncGalleryPan = () => {
      rafId = 0;
      const maxScrollLeft = stripEl.scrollWidth - stripEl.clientWidth;
      if (maxScrollLeft <= 0) return;
      const rect = galleryEl.getBoundingClientRect();
      const scrollable = Math.max(1, rect.height - window.innerHeight);
      const progress = Math.min(1, Math.max(0, -rect.top / scrollable));
      stripEl.scrollLeft = Math.round(progress * maxScrollLeft);
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(syncGalleryPan);
    };

    syncGalleryPan();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [design.slug, scene, styled, phase, viewportWidth]);

  const calendar = buildSmartCalendarLinks(wedding);
  const notes = invitationNotes(wedding);
  const attire = parseDressCodeValue(wedding.dress_code, wedding.motif_color || design.accent);
  const parsedDate = new Date(`${wedding.wedding_date?.slice(0, 10)}T12:00:00`);
  const validDate = Number.isFinite(parsedDate.getTime());
  const dateFull = formatWeddingDate(wedding.wedding_date);
  const dateNumeric = validDate
    ? `${String(parsedDate.getDate()).padStart(2, '0')} · ${String(parsedDate.getMonth() + 1).padStart(2, '0')} · ${parsedDate.getFullYear()}`
    : '';
  const weekday = validDate ? parsedDate.toLocaleDateString('en', { weekday: 'long' }) : '';
  const month = validDate ? parsedDate.toLocaleDateString('en', { month: 'long' }) : '';
  const monthShort = validDate ? parsedDate.toLocaleDateString('en', { month: 'short' }) : '';
  const day = validDate ? String(parsedDate.getDate()) : '';
  const year = validDate ? String(parsedDate.getFullYear()) : '';
  const [brideInit, groomInit] = invitationInitials(wedding);
  const monogram = [brideInit, groomInit].filter(Boolean).join(' & ');
  const names = [wedding.bride_name, wedding.groom_name].filter(Boolean).join(' & ');
  const destination = (wedding.venue_address || wedding.venue_name || '').split(',').slice(-2).join(',').trim();
  const safeMapsUrl =
    toSafeHttpUrl(wedding.maps_link) ||
    (wedding.venue_name || wedding.venue_address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([wedding.venue_name, wedding.venue_address].filter(Boolean).join(', '))}`
      : null);

  const timelineItems = (wedding.program_timeline || '')
    .split('\n')
    .filter(line => line.trim())
    .map(line => {
      const match = line.match(/^(.*?)\s+[-–—]\s+(.+)$/);
      const [title, detail] = (match?.[2] || line).split('|');
      return {
        time: match?.[1]?.trim() || '',
        title: title.trim(),
        detail: detail?.trim() || '',
      };
    });
  const weddingTime = wedding.wedding_time?.trim() || '';
  if (!timelineItems.length && weddingTime) {
    timelineItems.push({ time: weddingTime, title: 'Wedding Ceremony', detail: wedding.venue_name || '' });
  }
  const timelineBindings: Record<string, string> = {};
  for (let i = 0; i < 6; i++) {
    const item = timelineItems[i];
    const title = item?.title || '';
    timelineBindings[`timeline.${i}.time`] = item?.time || '';
    timelineBindings[`timeline.${i}.title`] = title;
    timelineBindings[`TIMELINE.${i}.TITLE`] = title.toUpperCase();
    timelineBindings[`timeline.${i}.detail`] = item?.detail || '';
  }

  const brideName = wedding.bride_name || 'Bride';
  const groomName = wedding.groom_name || 'Groom';
  const venueName = wedding.venue_name || 'Our Wedding Venue';
  const receptionVenueName = wedding.reception_venue_name || wedding.venue_name || 'Reception Venue';
  const destinationVal = destination || wedding.venue_name || '';
  const contactVal = wedding.contact_person || names;
  const hashtagVal =
    wedding.hashtag?.trim() ||
    `#${brideName.replace(/\s+/g, '')}And${groomName.replace(/\s+/g, '')}`;
  const transportVal = notes.transport || notes.travel || `Please contact ${contactVal} with travel questions.`;

  // Build deduplicated QuickWeds color palette (up to 7 colors) for Sorrento Sun's arched dress-code swatches
  const couplePalette: string[] = [];
  {
    const rawPalette: Array<string | undefined> = [
      ...getAttirePalette(attire.guests),
      attire.guests.suitColor,
      ...(attire.bridesmaids ? getAttirePalette(attire.bridesmaids) : []),
      ...(attire.groomsmen ? getAttirePalette(attire.groomsmen) : []),
      ...getAttirePalette(attire.sponsors),
      wedding.motif_color,
    ];
    const seenHex = new Set<string>();
    for (const c of rawPalette) {
      if (!c) continue;
      const norm = c.trim().toUpperCase();
      if (/^#[0-9A-F]{6}$/.test(norm) && !seenHex.has(norm)) {
        seenHex.add(norm);
        couplePalette.push(norm);
        if (couplePalette.length >= 7) break;
      }
    }
  }

  const ladiesRefImg =
    attire.bridesmaids?.artwork?.referenceImage || attire.guests.artwork?.referenceImage || '';
  const gentsRefImg =
    attire.groomsmen?.artwork?.referenceImage || attire.sponsors.artwork?.referenceImage || '';

  const parsedStayCards = (notes.accommodation || '')
    .split('\n')
    .filter(line => line.trim())
    .slice(0, 3)
    .map(line => {
      const parts = line.split('|').map(p => p.trim());
      const urlCandidate = parts.find(p => /^https?:\/\//i.test(p)) || '';
      const nonUrls = parts.filter(p => p && p !== urlCandidate);
      return {
        title: nonUrls[0] || 'Guest Accommodation',
        detail: nonUrls[1] || 'Nearby accommodation for our wedding guests.',
        meta: nonUrls[2] || destinationVal || venueName,
        url: toSafeHttpUrl(urlCandidate) || '',
      };
    });

  const stayTitle = parsedStayCards[0]?.title || 'Guest Accommodation';
  const staySummary = parsedStayCards.length
    ? parsedStayCards
        .map(item => [item.title, item.detail].filter(Boolean).join(' — '))
        .join(' · ')
    : `Please contact ${contactVal} with accommodation questions.`;

  const stayCardBindings: Record<string, string> = {};
  for (let i = 0; i < 3; i++) {
    const card = parsedStayCards[i];
    stayCardBindings[`stay.${i}.tag`] = i === 0 ? 'Recommended stay' : 'Nearby option';
    stayCardBindings[`stay.${i}.title`] = card?.title || (i === 0 ? 'Nearby Hotels' : '');
    stayCardBindings[`stay.${i}.detail`] = card?.detail || (i === 0 ? staySummary : '');
    stayCardBindings[`stay.${i}.meta`] = card?.meta || (i === 0 ? destinationVal || venueName : '');
  }

  const photoCaptions = (notes['photo captions'] || '')
    .split('\n')
    .map(c => c.trim())
    .filter(Boolean);
  const captionBindings: Record<string, string> = {};
  for (let i = 0; i < 8; i++) {
    captionBindings[`caption.${i}`] = photoCaptions[i] || `Memory ${String(i + 1).padStart(2, '0')}`;
  }

  const publicFaqs = parseFAQItems(wedding.faq_items).filter(
    item => !isVenueStorageNote(item.question) && !isInvitationContentNote(item.question),
  );
  const defaultFaqs: Array<{ q: string; a: string }> = [
    {
      q: 'Are children invited?',
      a: 'Please check your invitation for guest details, or include a note when submitting your RSVP.',
    },
    {
      q: 'Can I bring a plus-one?',
      a: 'Your invitation indicates the seats reserved for your party. Please include all guest names in your RSVP.',
    },
    {
      q: `What's the weather like in ${month || 'our wedding month'}?`,
      a: `We recommend checking the local ${destinationVal || 'venue'} forecast for ${month || 'the wedding week'} and bringing a light evening layer.`,
    },
    {
      q: `Is there transport to ${venueName}?`,
      a: `${venueName}${wedding.venue_address ? ` · ${wedding.venue_address}` : ''}. ${transportVal}`,
    },
    {
      q: 'Can we take photos at the ceremony?',
      a: `Please check with ${contactVal} before taking or sharing ceremony photos.`,
    },
    {
      q: `Is ${venueName} accessible?`,
      a: `Please contact ${contactVal} to confirm access arrangements at ${venueName}.`,
    },
  ];
  const faqBindings: Record<string, string> = {};
  for (let i = 0; i < 6; i++) {
    faqBindings[`faq.${i}.q`] = publicFaqs[i]?.question || defaultFaqs[i].q;
    faqBindings[`faq.${i}.a`] = publicFaqs[i]?.answer || defaultFaqs[i].a;
  }

  const storyMoments = (notes['story moments'] || '')
    .split('\n')
    .filter(line => line.replace(/[|\s]/g, ''))
    .map(line => {
      const [mYear, mTitle, mDetail] = line.split('|').map(p => p.trim());
      return { year: mYear || '', title: mTitle || '', detail: mDetail || '' };
    });
  const storyMomentBindings: Record<string, string> = {};
  for (let i = 0; i < 3; i++) {
    const item = storyMoments[i];
    storyMomentBindings[`storyMoment.${i}.title`] = item?.title || (i === 0 && !storyMoments.length ? 'Our story' : '');
    storyMomentBindings[`storyMoment.${i}.detail`] =
      item?.detail || (i === 0 && !storyMoments.length ? wedding.story?.trim() || '' : '');
  }

  // Split address cleanly without duplicating city/region when venue_address already equals destination
  const addressParts = (wedding.venue_address || '').split(',').map(p => p.trim()).filter(Boolean);
  const addressLine = addressParts.length >= 3 ? addressParts[0] : (wedding.venue_address || '');
  const addressSubline =
    addressParts.length >= 3
      ? addressParts.slice(1).join(', ')
      : destinationVal && destinationVal.toLowerCase() !== (wedding.venue_address || '').trim().toLowerCase()
        ? destinationVal
        : '';

  const formattedDeadlineDate = wedding.rsvp_deadline ? formatWeddingDate(wedding.rsvp_deadline) : '';
  const contactSecondary =
    notes['public phone']?.trim() ||
    (hashtagVal && hashtagVal.toLowerCase() !== contactVal.toLowerCase() ? hashtagVal : '') ||
    dateFull;

  const dressShade = describeWeddingColor(attire.bridesmaids?.dressColor || attire.guests.dressColor || attire.guests.color);
  const suitShade = describeWeddingColor(attire.groomsmen?.suitColor || attire.guests.suitColor);
  const guestNotesTrimmed = attire.guests.notes?.trim() || '';
  const sponsorNotesTrimmed = attire.sponsors.notes?.trim() || '';
  const womenNotesText =
    attire.bridesmaids?.notes?.trim() ||
    (attire.bridesmaids?.attire ? `${attire.bridesmaids.attire} in ${dressShade} tones.` : '') ||
    guestNotesTrimmed || attire.guests.attire || '';
  const menNotesText =
    attire.groomsmen?.notes?.trim() ||
    (attire.groomsmen?.attire ? `${attire.groomsmen.attire} in ${suitShade} tones.` : '') ||
    guestNotesTrimmed || attire.guests.attire || '';
  const sponsorNotesText =
    (sponsorNotesTrimmed && sponsorNotesTrimmed !== guestNotesTrimmed ? sponsorNotesTrimmed : '') ||
    (attire.sponsors.attire && attire.sponsors.attire !== attire.guests.attire
      ? `${attire.sponsors.attire} in ${describeWeddingColor(attire.sponsors.dressColor || attire.sponsors.color)} & ${describeWeddingColor(attire.sponsors.suitColor)}.`
      : guestNotesTrimmed || attire.guests.attire || '');

  const bindings: Record<string, string> = {
    bride: brideName,
    BRIDE: brideName.toUpperCase(),
    groom: groomName,
    GROOM: groomName.toUpperCase(),
    brideInitial: brideInit || brideName[0]?.toUpperCase() || 'A',
    groomInitial: groomInit || groomName[0]?.toUpperCase() || 'B',
    monogram: monogram || `${brideName[0] || 'A'} & ${groomName[0] || 'B'}`,
    date: dateFull,
    DATE: dateFull.toUpperCase(),
    dateNumeric,
    weekday,
    WEEKDAY: weekday.toUpperCase(),
    month,
    monthShort,
    MONTH_SHORT: monthShort.toUpperCase(),
    day,
    year,
    time: weddingTime,
    TIME: weddingTime.toUpperCase(),
    receptionTime: notes['reception time'] || '',
    venue: venueName,
    VENUE: venueName.toUpperCase(),
    address: wedding.venue_address || '',
    ADDRESS: (wedding.venue_address || '').toUpperCase(),
    addressLine,
    addressSubline,
    destination: destinationVal,
    DESTINATION: destinationVal.toUpperCase(),
    receptionVenue: receptionVenueName,
    RECEPTION_VENUE: receptionVenueName.toUpperCase(),
    receptionAddress: wedding.reception_venue_address || wedding.venue_address || '',
    venueNote:
      notes['venue note'] ||
      `Join us at ${venueName} as we exchange vows and celebrate together.`,
    receptionNote: `Dinner, toasts, and dancing to follow at ${receptionVenueName}.`,
    story:
      wedding.story?.trim() ||
      'Together with our favourite people, we are celebrating the start of our next chapter.',
    quote: wedding.quote?.trim() || 'Together is our favourite place to be.',
    welcome:
      notes['welcome message'] ||
      notes['invitation wording'] ||
      'Together with our families, we warmly invite you to celebrate our wedding day.',
    dressCode: attire.guests?.attire || '',
    attireNotes: attire.guests?.notes || attire.guests?.attire || '',
    menNotes: menNotesText,
    womenNotes: womenNotesText,
    sponsorNotes: sponsorNotesText,
    giftNote:
      notes['gift note'] ||
      'Your presence on our wedding day is the greatest gift.',
    recovery: notes['recovery day'] || notes['welcome event'] || 'Thank you for celebrating this special weekend with us.',
    deadline: formattedDeadlineDate
      ? `Kindly reply by ${formattedDeadlineDate}`
      : 'Kindly reply at your earliest convenience',
    deadlineShort: formattedDeadlineDate ? `by ${formattedDeadlineDate}` : 'at your earliest convenience',
    rsvpButtonLabel: formattedDeadlineDate ? `RSVP by ${formattedDeadlineDate}` : 'Kindly RSVP',
    account: wedding.gift_account_number || '',
    accountName: wedding.gift_account_name || names,
    contact: contactVal,
    contactSecondary,
    hashtag: hashtagVal,
    stayTitle,
    stay: staySummary,
    transport: transportVal,
    ...timelineBindings,
    ...storyMomentBindings,
    ...captionBindings,
    ...faqBindings,
    ...stayCardBindings,
  };

  const userPhotos = useMemo(
    () =>
      [...new Set([wedding.hero_image, wedding.couple_photo, ...gallery].filter((s): s is string => Boolean(s)))],
    [wedding.hero_image, wedding.couple_photo, gallery],
  );

  const interpolate = (text: string) =>
    text.replace(/\{\{([a-zA-Z0-9_.]+)\}\}/g, (_, key: string) => bindings[key] ?? '');

  const prefixClasses = (raw = '') =>
    raw
      .split(/\s+/)
      .filter(Boolean)
      .map(name => `${prefix}${name}`)
      .join(' ');

  const normalizeHref = (href: string): string => {
    if (href === './' || href === '/' || href === '.') return '#top';
    if (href.startsWith('./#')) return href.slice(2);
    if (/calendar\.google\.com/i.test(href) && calendar?.google) return calendar.google;
    if (/maps\.google|google\.com\/maps|maps\.app\.goo\.gl/i.test(href) && safeMapsUrl) return safeMapsUrl;
    if (/^(?:mailto|tel):/i.test(href)) return '#rsvp';
    return href;
  };

  const handleOpen = () => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (isCrimsonDeck) {
      if (reduced) {
        setDeckSlide(1);
        setPhase('open');
      } else {
        setDeckOpening(true);
      }
      return;
    }
    setPhase(reduced ? 'open' : 'opening');
  };

  const resolveFaqAnswer = (questionText: string): string => {
    const lower = questionText.toLowerCase();
    const matched = publicFaqs.find(item => item.question.toLowerCase().includes(lower.slice(0, 14)));
    if (matched) return matched.answer;
    if (/venue|get there|directions|park|transport|arrive/i.test(lower)) {
      return `${venueName}${wedding.venue_address ? ` · ${wedding.venue_address}` : ''}. ${bindings.transport}`;
    }
    if (/dress|wear|attire/i.test(lower)) return `${bindings.dressCode}. ${bindings.attireNotes}`;
    if (/stay|hotel|accommodat/i.test(lower)) return bindings.stay;
    if (/gift|registry/i.test(lower)) return bindings.giftNote;
    if (/rsvp|reply|deadline/i.test(lower)) return bindings.deadline;
    return publicFaqs[0]?.answer || 'Please reach out to us directly or include any notes with your RSVP.';
  };

  const renderRsvpBlock = (key: string, extraClass = '') => (
    <div key={key} id={isViewportLocked || failed ? 'rsvp' : undefined} className={`qw-ed-rsvp-slot qw-cinematic-reply ${extraClass}`}>
      {isExpired ? (
        <p>Replies for this invitation are closed.</p>
      ) : (
        <div
          onSubmitCapture={
            wedding.id === 'preview'
              ? event => {
                  event.preventDefault();
                  event.stopPropagation();
                }
              : undefined
          }
        >
          {wedding.id === 'preview' && (
            <p className="qw-ed-rsvp-sample">Sample invitation · replies are not sent.</p>
          )}
          <RSVPForm
            weddingId={wedding.id}
            wedding={{
              ...wedding,
              template: 'classic',
              background_style: 'paper',
              ...(wedding.id === 'preview' ? { rsvp_search_guest_list: false } : {}),
            }}
          />
        </div>
      )}
    </div>
  );

  const isMobile = viewportWidth < 810;

  const isSorrento = design.slug === 'sorrento-sun';

  type RenderCtx = {
    parentName?: string;
    swatchColor?: string;
    outfitRole?: 'her' | 'him';
    stayIdx?: number;
  };

  const sectionContent: Record<string, boolean> = {
    story: Boolean(wedding.story?.trim() || storyMoments.length),
    'our-story': Boolean(wedding.story?.trim() || storyMoments.length),
    us: Boolean(wedding.story?.trim()),
    schedule: timelineItems.length > 0,
    weekend: timelineItems.length > 0,
    gallery: userPhotos.length > 0,
    images: userPhotos.length > 0,
    countdown: validDate,
    stay: parsedStayCards.length > 0,
    reception: Boolean(wedding.reception_venue_name?.trim()),
    'morning-after': Boolean(notes['recovery day'] || notes['welcome event']),
    ceremony: Boolean(wedding.venue_name?.trim() || wedding.venue_address?.trim()),
    the_venue: Boolean(wedding.venue_name?.trim() || wedding.venue_address?.trim()),
    gifts: Boolean(wedding.gift_account_number || notes['gift note']),
  };

  const renderNode = (node: EditorialNode, key: string, ctx: RenderCtx = {}): ReactNode => {
    const parentName = ctx.parentName || '';
    if (typeof node === 'string') {
      return node.includes('{{count.') ? <ClockText key={key} format={node} /> : interpolate(node);
    }

    const tag = SVG_TAGS[node.tag] || node.tag;
    const framerName = node.attrs?.['data-framer-name'] || '';

    // Optional sections disappear when the couple has not supplied their content.
    const sectionId = node.attrs?.id || '';
    const content = textOf(node);
    if (sectionContent[sectionId] === false) return null;
    if (tag === 'a' && sectionContent[normalizeHref(node.attrs?.href || '').slice(1)] === false) return null;
    if (sectionId === 'details' && /dress/i.test(framerName) && !wedding.dress_code?.trim()) return null;
    // Hide individual fixed scene rows after the final saved event or story moment.
    const timelineIndex = content.match(/\{\{(?:timeline|TIMELINE)\.(\d+)\.(?:title|TITLE)\}\}/)?.[1];
    if (timelineIndex && !/\{\{(?!(?:timeline|TIMELINE)\.)/.test(content) && new Set([...content.matchAll(/\{\{(?:timeline|TIMELINE)\.(\d+)\./g)].map(match => match[1])).size === 1
      && !timelineItems[Number(timelineIndex)]) return null;
    if (node.binding && Object.hasOwn(bindings, node.binding) && !bindings[node.binding]) return null;

    if (node.slot === 'rsvp') {
      return renderRsvpBlock(key, prefixClasses(node.className));
    }

    // Sorrento Sun: align arched dress-code palette swatches 100% to QuickWeds couplePalette
    let nextSwatchColor = ctx.swatchColor;
    if (isSorrento) {
      const swatchIdx = SORRENTO_COLOR_SWATCH_NAMES.indexOf(framerName);
      if (swatchIdx >= 0) {
        if (swatchIdx >= couplePalette.length) return null;
        nextSwatchColor = couplePalette[swatchIdx];
      }
      // Hide extra duplicate Hotel placeholder cards when user has fewer accommodations entered
      const stayAttr = node.attrs?.['data-ed-stay-index'];
      if (stayAttr !== undefined) {
        const idx = Number(stayAttr);
        const visibleStayCount = Math.max(1, parsedStayCards.length);
        if (Number.isFinite(idx) && idx >= visibleStayCount) return null;
      }
    }

    // Track for-her / for-him outfit polaroid frames in Sorrento Sun Dress Code
    let nextOutfitRole = ctx.outfitRole;
    if (isSorrento && (framerName === '4:5' || parentName === 'Outfits')) {
      const txt = textOf(node).trim().toLowerCase();
      if (txt === 'for her') nextOutfitRole = 'her';
      else if (txt === 'for him') nextOutfitRole = 'him';
    }
    const nextStayIdx =
      node.attrs?.['data-ed-stay-index'] !== undefined
        ? Number(node.attrs['data-ed-stay-index'])
        : ctx.stayIdx;

    const props: Record<string, unknown> = { key };
    let rawClasses = node.className || '';

    // Noir Edition: swap exact Framer CSS variant class for desktop & mobile 4-panel horizontal accordion
    if (isNoir && noirPanel !== null) {
      if (rawClasses.includes('framer-TjKyP') && NOIR_DESKTOP_VARIANTS[noirPanel]) {
        rawClasses = rawClasses.replace(/\bframer-v-[a-z0-9]+\b/i, NOIR_DESKTOP_VARIANTS[noirPanel]);
      } else if (rawClasses.includes('framer-7CNjW') && NOIR_MOBILE_VARIANTS[noirPanel]) {
        rawClasses = rawClasses.replace(/\bframer-v-[a-z0-9]+\b/i, NOIR_MOBILE_VARIANTS[noirPanel]);
      }
    }

    const classList = [prefixClasses(rawClasses)];
    if (node.action === 'open' && phase === 'closed') classList.push('qw-ed-open-trigger');

    // FAQ accordion triggers & Sorrento Sun FAQ item wrapper
    const sorrentoFaqAttr = isSorrento ? node.attrs?.['data-ed-faq-index'] : undefined;
    const isSorrentoFaqItem = Boolean(isSorrento && sorrentoFaqAttr !== undefined && framerName !== 'Question row');
    const isFaqTrigger =
      (isSorrento && framerName === 'Question row') ||
      (design.slug === 'cotswold-manor' && framerName === 'Question Row');
    if (isFaqTrigger) classList.push('qw-ed-faq-trigger');

    const finalClass = classList.filter(Boolean).join(' ');
    if (finalClass) props.className = finalClass;

    const styleObj: Record<string, string> = node.style ? { ...node.style } : {};
    if (typeof node.bgPhotoIndex === 'number') {
      styleObj.backgroundImage =
        userPhotos.length > 0
          ? `url("${userPhotos[node.bgPhotoIndex % userPhotos.length]}")`
          : 'none';
    }
    // Apply couple's real QuickWeds color onto Sorrento Sun's arched swatch background & contrast label
    if (isSorrento && nextSwatchColor && framerName === 'Arch') {
      styleObj.backgroundColor = nextSwatchColor;
    }
    if (isSorrento && nextSwatchColor && tag === 'p') {
      const ink = isDarkHex(nextSwatchColor) ? '#FFFFFF' : '#16213F';
      styleObj['--framer-text-color'] = ink;
      styleObj.color = ink;
    }
    if (Object.keys(styleObj).length > 0) {
      props.style = styleObj as CSSProperties;
    }

    for (const [attr, value] of Object.entries(node.attrs || {})) {
      const mapped = ATTR_MAP[attr.toLowerCase()] || attr;
      if (tag === 'a' && mapped === 'href') {
        const normalized = normalizeHref(value);
        // Bind real hotel booking URL when entered in QuickWeds accommodation notes
        if (isSorrento && typeof nextStayIdx === 'number' && parsedStayCards[nextStayIdx]?.url) {
          props.href = parsedStayCards[nextStayIdx].url;
          props.target = '_blank';
          props.rel = 'noopener noreferrer';
        } else {
          props.href = normalized;
        }
        // Open QuickWeds Gifts modal from Sorrento Sun Gift card CTAs
        if (isSorrento && normalized === '#gifts') {
          props.onClick = (e: { preventDefault: () => void }) => {
            e.preventDefault();
            setActiveModal('gifts');
          };
        }
      } else if (mapped === 'alt' || mapped === 'aria-label' || mapped === 'title') {
        props[mapped] = interpolate(value);
      } else {
        props[mapped] = value;
      }
    }

    // Bind dynamic user photos (and QuickWeds attire reference images for Sorrento Sun Outfits)
    if (tag === 'img' && typeof node.photoIndex === 'number' && !node.ornament) {
      const outfitOverride =
        isSorrento && nextOutfitRole === 'her' && ladiesRefImg
          ? ladiesRefImg
          : isSorrento && nextOutfitRole === 'him' && gentsRefImg
            ? gentsRefImg
            : '';
      if (!outfitOverride && userPhotos.length === 0) {
        return (
          <div
            key={key}
            className={`qw-ed-photo-empty ${finalClass}`}
            style={props.style as CSSProperties}
            aria-label={`${names} wedding photo placeholder`}
          >
            <span>{bindings.monogram}</span>
          </div>
        );
      }
      props.src = outfitOverride || userPhotos[node.photoIndex % userPhotos.length];
      if (node.kenBurns) {
        props.className = [props.className, 'qw-ed-ken-burns'].filter(Boolean).join(' ');
      }
    }

    if (tag === 'img') {
      props.decoding = 'async';
      // The first personal portrait remains eager. Below-the-fold photos load on demand.
      if (typeof node.photoIndex === 'number' && node.photoIndex > 0) props.loading = 'lazy';
      if (typeof node.photoIndex === 'number' && node.photoIndex === 0) props.fetchPriority = 'high';
      const src = typeof props.src === 'string' ? props.src : '';
      // Match the existing Next Image allowlist. Blob drafts and other hosts retain their original URL.
      if (/^https:\/\/(?:[^/]+\.supabase\.co|res\.cloudinary\.com)\//i.test(src)) {
        const { props: image } = getImageProps({ src, alt: String(props.alt || ''), width: 1600, height: 2000,
          sizes: '(max-width: 809px) 100vw, 80vw', quality: 75 });
        props.src = image.src;
        props.srcSet = image.srcSet;
        props.sizes = image.sizes;
      }
    }

    if (node.reveal && phase === 'open' && !isViewportLocked) {
      props['data-ed-reveal'] = 'pending';
    }
    if (node.attrs?.['data-ed-frame-reveal'] && phase === 'open' && !isViewportLocked) {
      props['data-ed-frame-reveal'] = 'pending';
    }

    // 1. Crimson Seal 7-stage interactive stationery deck
    if (isCrimsonDeck) {
      const slideIdx = CRIMSON_SLIDE_NAMES.indexOf(framerName);
      if (slideIdx >= 0 && parentName === 'Envelope') {
        props['data-ed-deck-slide'] = slideIdx === deckSlide ? 'active' : 'inactive';
        if (slideIdx === 0 && deckSlide === 0 && !deckOpening) {
          props.onClick = handleOpen;
          props['aria-label'] = 'Open invitation';
          props.onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              handleOpen();
            }
          };
          props.role = 'button';
          props.tabIndex = 0;
          props['data-cinematic-open'] = 'true';
          props.style = { ...(props.style as CSSProperties), cursor: 'pointer' };
        } else if (slideIdx > 0 && slideIdx < CRIMSON_SLIDE_NAMES.length - 1 && slideIdx !== 5) {
          props.onClick = () => setDeckSlide(prev => Math.min(CRIMSON_SLIDE_NAMES.length - 1, prev + 1));
          props.style = { ...(props.style as CSSProperties), cursor: 'pointer' };
        }
      }
      if (parentName === 'Progress') {
        const dotIdx = Number(key.split('-').at(-1));
        if (Number.isFinite(dotIdx)) {
          props['data-ed-dot-active'] = dotIdx === deckSlide ? 'true' : 'false';
          props.onClick = () => {
            if (dotIdx === 0) {
              setDeckSlide(0);
              setPhase('closed');
            } else {
              setDeckSlide(dotIdx);
              setPhase('open');
            }
          };
        }
      }
    }

    // 2. Garnet Suite envelope open + pull-cord velvet curtain menu + curtain cards
    if (isGarnet) {
      if (framerName === 'Pull Cord MENU' || framerName === 'Pull Cord CLOSE') {
        props.onClick = () => setCurtainOpen(prev => !prev);
        props.role = 'button';
        props.tabIndex = 0;
        props['aria-label'] = curtainOpen ? 'Close velvet menu curtain' : 'Pull cord to open wedding menu';
        props.onKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setCurtainOpen(prev => !prev);
          }
        };
      }
      // Only the five menu cards are interactive. An ancestor handler would
      // receive the same click and replace the selected dialog with Events.
      if (curtainOpen && parentName === 'Cards') {
        const cards = {
          'Card Events': 'events',
          'Card Countdown': 'countdown',
          'Card Venue': 'venue',
          'Card RSVP': 'rsvp',
          'Card Your Invitation': 'invitation',
        } as const;
        const modalKind = cards[framerName as keyof typeof cards];
        if (modalKind) {
          props.className = [props.className, 'qw-ed-garnet-card-btn'].filter(Boolean).join(' ');
          props.role = 'button';
          props.tabIndex = 0;
          const selectCard = () => {
            if (modalKind === 'invitation') {
              setCurtainOpen(false);
              setPhase('open');
            } else {
              setActiveModal(modalKind);
            }
          };
          props.onClick = selectCard;
          props.onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              selectCard();
            }
          };
        }
      }
    }

    // 3. Noir Edition 4-panel horizontal accordion spines (desktop AND mobile!)
    if (isNoir && ['1', '2', '3', '4'].includes(framerName)) {
      const panelNum = Number(framerName);
      props['data-ed-noir-open'] = noirPanel === panelNum ? 'true' : 'false';
    }
    if (isNoir && NOIR_MOBILE_CONTAINERS[framerName]) {
      const panelNum = NOIR_MOBILE_CONTAINERS[framerName];
      props['data-ed-noir-open'] = noirPanel === panelNum ? 'true' : 'false';
      props['data-ed-noir-mobile-panel'] = String(panelNum);
    }
    const noirSpineNum =
      isNoir && framerName === 'Default' && ['1', '2', '3', '4'].includes(parentName)
        ? Number(parentName)
        : isNoir && framerName === 'Mobile' && NOIR_MOBILE_CONTAINERS[parentName]
          ? NOIR_MOBILE_CONTAINERS[parentName]
          : null;
    if (noirSpineNum !== null) {
      props['data-ed-noir-spine'] = 'true';
      props.role = 'button';
      props.tabIndex = 0;
      props['aria-expanded'] = noirPanel === noirSpineNum;
      props.onClick = () => setNoirPanel(prev => (prev === noirSpineNum ? null : noirSpineNum));
      props.onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setNoirPanel(prev => (prev === noirSpineNum ? null : noirSpineNum));
        }
      };
    }

    // 4. Mobile hamburger / menu drawer toggles across Cedar Verse, Siena Script, Sorrento Sun & Travertine
    const isMobileMenuTrigger =
      (design.slug === 'cedar-verse' && framerName === 'Menu Toggle') ||
      (design.slug === 'siena-script' && framerName === 'Menu Button') ||
      (isSorrento && framerName === 'Menu button') ||
      (design.slug === 'travertine' && isMobile && tag === 'p' && textOf(node).trim().toLowerCase() === 'menu');
    if (isMobileMenuTrigger) {
      props.className = [props.className, 'qw-ed-mobile-menu-trigger'].filter(Boolean).join(' ');
      props.role = props.role || 'button';
      props.tabIndex = 0;
      props['aria-expanded'] = mobileMenuOpen;
      props['aria-label'] = mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu';
      props.onClick = () => setMobileMenuOpen(prev => !prev);
      props.onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setMobileMenuOpen(prev => !prev);
        }
      };
    }

    // 5. Closed envelope click trigger (Garnet Suite)
    if (!isCrimsonDeck && node.action === 'open' && phase === 'closed') {
      props.onClick = handleOpen;
      props.role = props.role || 'button';
      props.tabIndex = 0;
      props['data-cinematic-open'] = 'true';
      props.onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      };
    }

    // 6. Interactive FAQ rows (Sorrento Sun uses stable sorrento-faq-N keys; Cotswold Manor uses uid)
    if (isSorrentoFaqItem && sorrentoFaqAttr !== undefined) {
      const faqKey = `sorrento-faq-${sorrentoFaqAttr}`;
      props['data-ed-faq-open'] = openFaqKeys[faqKey] ? 'true' : 'false';
    }
    if (isFaqTrigger) {
      const faqKey =
        isSorrento && sorrentoFaqAttr !== undefined ? `sorrento-faq-${sorrentoFaqAttr}` : String(node.uid);
      const isOpen = Boolean(openFaqKeys[faqKey]);
      props.role = 'button';
      props.tabIndex = 0;
      props['aria-expanded'] = isOpen;
      props.onClick = () => setOpenFaqKeys(prev => ({ ...prev, [faqKey]: !prev[faqKey] }));
      props.onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setOpenFaqKeys(prev => ({ ...prev, [faqKey]: !prev[faqKey] }));
        }
      };
    }

    if (VOID_TAGS.has(tag)) {
      return createElement(tag, props);
    }

    // Replace Sorrento Sun swatch label text with QuickWeds editorial shade name
    if (isSorrento && nextSwatchColor && tag === 'p') {
      return createElement(tag, props, describeWeddingColor(nextSwatchColor));
    }

    if (node.binding && bindings[node.binding]) {
      return createElement(tag, props, bindings[node.binding]);
    }

    const childCtx: RenderCtx = {
      parentName: framerName || parentName,
      swatchColor: nextSwatchColor,
      outfitRole: nextOutfitRole,
      stayIdx: nextStayIdx,
    };
    const children = node.children.map((child, idx) => renderNode(child, `${key}-${idx}`, childCtx));

    // Embed live QuickWeds RSVPForm directly inside Crimson Seal's Slide 5 ("RSVP") parchment card
    if (isCrimsonDeck && framerName === 'RSVP' && parentName === 'Envelope') {
      children.push(
        <div key="crimson-rsvp" className="qw-ed-deck-rsvp-wrap" onClick={e => e.stopPropagation()}>
          {renderRsvpBlock('crimson-rsvp-form')}
        </div>,
      );
    }

    // Sorrento Sun: render expanded FAQ answer cleanly BELOW the flex-row Question row (before Divider)
    if (isSorrentoFaqItem && sorrentoFaqAttr !== undefined && openFaqKeys[`sorrento-faq-${sorrentoFaqAttr}`]) {
      const answerText = bindings[`faq.${sorrentoFaqAttr}.a`] || resolveFaqAnswer(bindings[`faq.${sorrentoFaqAttr}.q`] || '');
      const insertAt = Math.max(1, children.length - 1);
      children.splice(
        insertAt,
        0,
        <div key="sorrento-faq-ans" className="qw-ed-sorrento-faq-answer">
          {answerText}
        </div>,
      );
    }

    // Cotswold Manor: append interactive expanded FAQ answer when clicked
    if (!isSorrento && isFaqTrigger && openFaqKeys[String(node.uid)]) {
      const qTxt = interpolate(textOf(node));
      children.push(
        <div key="faq-ans" className="qw-ed-faq-answer">
          {resolveFaqAnswer(qTxt)}
        </div>,
      );
    }

    const label = node.attrs?.['aria-label'];
    if (label?.includes('{{count.')) {
      return <ClockLabel key={key} tag={tag} attributes={props} label={label}>{children}</ClockLabel>;
    }
    return createElement(tag, props, ...children);
  };

  const activeVariant = scene
    ? isMobile
      ? scene.variants.mobile || scene.variants.desktop
      : scene.variants.desktop || scene.variants.mobile
    : null;

  // Crimson Seal keeps all 7 slides inside `closed`; Garnet Suite switches between `closed` and `open`
  const activeTree = activeVariant
    ? isCrimsonDeck
      ? activeVariant.closed || activeVariant.open
      : phase === 'closed' && activeVariant.closed
        ? activeVariant.closed
        : activeVariant.open
    : null;

  const safeMusicUrl = toSafeHttpUrl(wedding.background_music_url);
  const surface = SURFACE_THEMES[design.slug] || { bg: design.paper, ink: '#1e1b18' };
  const connectedVars = {
    '--ed-connected-bg': surface.bg,
    '--ed-connected-ink': surface.ink,
  } as CSSProperties;

  if (wedding.is_thank_you_mode) {
    return (
      <div
        className="qw-cinematic qw-ed-scene"
        data-cinematic-invitation={design.slug}
        data-cinematic-phase="open"
        style={{ ...connectedVars, background: design.paper }}
      >
        <div className="qw-ed-thank-you">
          <PostWeddingMemories wedding={wedding} />
        </div>
      </div>
    );
  }

  const handleDeckTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (!isCrimsonDeck || deckSlide === 0 || activeModal) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.qw-ed-deck-rsvp-wrap')) return;
    const t = e.touches[0];
    if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleDeckTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (!isCrimsonDeck || deckSlide === 0 || !touchStartRef.current) return;
    const t = e.changedTouches[0];
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) setDeckSlide(prev => Math.min(CRIMSON_SLIDE_NAMES.length - 1, prev + 1));
      else setDeckSlide(prev => Math.max(1, prev - 1));
    }
  };

  const invitation = (
    <div
      id="top"
      ref={rootRef}
      className="qw-cinematic qw-ed-scene"
      data-editorial-scene={design.slug}
      data-cinematic-invitation={design.slug}
      data-cinematic-phase={phase}
      data-ed-deck-opening={deckOpening ? 'true' : undefined}
      data-ed-curtain-open={curtainOpen ? 'true' : undefined}
      data-ed-noir-panel={noirPanel !== null ? String(noirPanel) : undefined}
      style={{ ...connectedVars, background: design.paper }}
      onTouchStart={isCrimsonDeck ? handleDeckTouchStart : undefined}
      onTouchEnd={isCrimsonDeck ? handleDeckTouchEnd : undefined}
    >
      {failed ? (
        <section className="qw-ed-fallback">
          <h1>{names}</h1>
          <p>{[dateFull, weddingTime].filter(Boolean).join(' · ')}</p>
          <p>{[wedding.venue_name, wedding.venue_address].filter(Boolean).join(', ')}</p>
          {safeMapsUrl && <a href={safeMapsUrl}>Get directions</a>}
          {!wedding.is_save_the_date && renderRsvpBlock('fallback')}
        </section>
      ) : !scene || !styled || !activeTree ? (
        <div className="qw-ed-loading">Loading {design.name}…</div>
      ) : (
        <>
          {scene.svgTemplates && (
            <div className="qw-ed-svg-sprites" aria-hidden="true">
              {renderNode(scene.svgTemplates, `${design.slug}-svg-sprites`)}
            </div>
          )}

          {renderNode(
            activeTree,
            `${design.slug}-${isMobile ? 'm' : 'd'}-${isCrimsonDeck ? 'deck' : phase}`,
          )}

          {/* Crimson Seal interactive slide navigation arrows once envelope is opened */}
          {isCrimsonDeck && deckSlide > 0 && (
            <div className="qw-ed-deck-nav" aria-label="Card navigation">
              <button
                type="button"
                className="qw-ed-deck-arrow"
                aria-label="Previous card"
                onClick={() => setDeckSlide(prev => Math.max(0, prev - 1))}
              >
                ‹
              </button>
              {deckSlide < CRIMSON_SLIDE_NAMES.length - 1 ? (
                <button
                  type="button"
                  className="qw-ed-deck-arrow"
                  aria-label="Next card"
                  onClick={() => setDeckSlide(prev => Math.min(CRIMSON_SLIDE_NAMES.length - 1, prev + 1))}
                >
                  ›
                </button>
              ) : (
                <button
                  type="button"
                  className="qw-ed-deck-arrow"
                  aria-label="Back to cover"
                  onClick={() => {
                    setDeckSlide(0);
                    setPhase('closed');
                  }}
                >
                  ↺
                </button>
              )}
            </div>
          )}

          {/* Garnet Suite Theater Velvet Curtain MENU overlay */}
          {isGarnet && curtainOpen && activeVariant?.menu && (
            <div className="qw-ed-garnet-curtain-wrap">
              {renderNode(activeVariant.menu, `${design.slug}-${isMobile ? 'm' : 'd'}-curtain-menu`)}
              <div className="qw-ed-garnet-curtain-footer">
                <button
                  type="button"
                  className="qw-ed-pill-btn"
                  onClick={() => setActiveModal('wishes')}
                >
                  Wishes &amp; Gifts
                </button>
              </div>
            </div>
          )}

          {/* Template-themed mobile navigation drawer (Cedar Verse, Siena Script, Sorrento Sun, Travertine) */}
          {mobileMenuOpen && (
            <nav
              className="qw-ed-mobile-drawer"
              style={connectedVars}
              aria-label="Wedding navigation"
            >
              <button
                type="button"
                className="qw-ed-mobile-drawer-close"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                ×
              </button>
              <p className="qw-ed-mobile-drawer-kicker">{names}</p>
              <a href="#top" onClick={() => setMobileMenuOpen(false)}>Home</a>
              <a href="#rsvp" onClick={() => setMobileMenuOpen(false)}>Kindly RSVP</a>
              {safeMapsUrl && (
                <a href={safeMapsUrl} target="_blank" rel="noopener noreferrer" onClick={() => setMobileMenuOpen(false)}>
                  Venue Directions
                </a>
              )}
              <div className="qw-ed-mobile-drawer-actions">
                <button
                  type="button"
                  className="qw-ed-pill-btn"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setActiveModal('wishes');
                  }}
                >
                  Wishes &amp; Guestbook
                </button>
                {!wedding.is_save_the_date && (
                  <button
                    type="button"
                    className="qw-ed-pill-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setActiveModal('gifts');
                    }}
                  >
                    Gifts &amp; Details
                  </button>
                )}
              </div>
            </nav>
          )}

          {/* Compact, template-matched footer strip for full-scroll templates (preserves exact Framer page height) */}
          {!isViewportLocked && phase === 'open' && (
            <footer className="qw-ed-footer-strip" style={connectedVars} aria-label="Guest actions and credits">
              <div className="qw-ed-footer-strip-inner">
                <div className="qw-ed-footer-actions">
                  <button type="button" className="qw-ed-pill-btn" onClick={() => setActiveModal('wishes')}>
                    Wishes &amp; Guestbook
                  </button>
                  {!wedding.is_save_the_date && (
                    <button type="button" className="qw-ed-pill-btn" onClick={() => setActiveModal('gifts')}>
                      Gifts &amp; Details
                    </button>
                  )}
                </div>
                <div className="qw-ed-footer-meta">
                  <span>{names}{wedding.hashtag ? ` · ${wedding.hashtag}` : ''}</span>
                  {!wedding.hide_quickweds_branding && (
                    <a href="https://www.quickweds.site" target="_blank" rel="noopener noreferrer">
                      Made with QuickWeds
                    </a>
                  )}
                </div>
              </div>
            </footer>
          )}

          {/* Noir Edition phone view: sleek inline hairline bar right below the 4 accordion rows (never overlaps rows) */}
          {isNoir && isMobile && (
            <div className="qw-ed-noir-mobile-bar" aria-label="Guest actions">
              <button type="button" className="qw-ed-pill-btn" onClick={() => setActiveModal('wishes')}>
                Wishes &amp; Guestbook
              </button>
              {!wedding.is_save_the_date && (
                <button type="button" className="qw-ed-pill-btn" onClick={() => setActiveModal('gifts')}>
                  Gifts &amp; Details
                </button>
              )}
            </div>
          )}

          {/* Discreet floating Wishes & Gifts pill for 100vh templates (non-overlapping placement on mobile) */}
          {isViewportLocked &&
            !(isNoir && isMobile) &&
            !(isGarnet && curtainOpen) &&
            (phase === 'open' || isNoir || isGarnet) && (
              <button
                type="button"
                className="qw-ed-floating-extras"
                data-ed-floating-pos={isMobile && (isCrimsonDeck || isGarnet) ? 'top-right' : 'bottom-left'}
                onClick={() => setActiveModal('wishes')}
              >
                Wishes &amp; Gifts
              </button>
            )}

          {/* Sleek Modal Sheet for QuickWeds Wishes, Gifts & Garnet Suite Curtain Cards */}
          {activeModal && (
            <dialog
              ref={dialogRef}
              className="qw-ed-modal-backdrop"
              aria-labelledby="ed-dialog-heading"
              onCancel={() => setActiveModal(null)}
              onClick={() => setActiveModal(null)}
            >
              <div className="qw-ed-modal-card" onClick={e => e.stopPropagation()}>
                <button
                  type="button"
                  className="qw-ed-modal-close"
                  aria-label="Close"
                  onClick={() => setActiveModal(null)}
                >
                  ×
                </button>

                {activeModal === 'rsvp' && (
                  <>
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">Kindly RSVP</h2>
                    {renderRsvpBlock('modal-rsvp')}
                  </>
                )}

                {activeModal === 'events' && (
                  <>
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">The Celebration</h2>
                    <p>{[dateFull, weddingTime].filter(Boolean).join(' · ')}</p>
                    <div className="qw-ed-modal-list">
                      {(timelineItems.length ? timelineItems : [{ time: weddingTime, title: 'Wedding Ceremony', detail: venueName }]).map((item, idx) => (
                        <div key={idx} className="qw-ed-modal-row">
                          <strong>{item.time}{item.time ? ' — ' : ''}{item.title}</strong>
                          {item.detail && <p style={{ margin: '4px 0 0', opacity: 0.78 }}>{item.detail}</p>}
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {activeModal === 'countdown' && (
                  <>
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">Counting Down</h2>
                    <p style={{ fontSize: '1.35rem', letterSpacing: '0.08em' }}>
                      <ClockText format="{{count.days}} Days · {{count.hours}} Hours · {{count.minutes}} Min · {{count.seconds}} Sec" />
                    </p>
                    <p style={{ marginTop: 12, opacity: 0.78 }}>{weekday}, {dateFull} at {weddingTime}</p>
                  </>
                )}

                {activeModal === 'venue' && (
                  <>
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">{venueName}</h2>
                    {wedding.venue_address && <p>{wedding.venue_address}</p>}
                    <p style={{ marginTop: 10, opacity: 0.8 }}>{bindings.venueNote}</p>
                    {safeMapsUrl && (
                      <p style={{ marginTop: 14 }}>
                        <a href={safeMapsUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
                          Open in Google Maps →
                        </a>
                      </p>
                    )}
                  </>
                )}

                {activeModal === 'wishes' && (
                  <div
                    onSubmitCapture={
                      wedding.id === 'preview'
                        ? event => {
                            event.preventDefault();
                            event.stopPropagation();
                          }
                        : undefined
                    }
                  >
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">Wishes &amp; Love</h2>
                    {wedding.id === 'preview' && (
                      <p className="qw-ed-rsvp-sample">Sample invitation · wishes are not sent.</p>
                    )}
                    <GuestBook
                      weddingId={wedding.id}
                      wedding={{ ...wedding, template: 'classic', background_style: 'paper' }}
                    />
                    {!wedding.is_save_the_date && (
                      <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid rgba(30,25,23,0.12)' }}>
                        <GiftSection
                          id="gifts"
                          wedding={{ ...wedding, template: 'classic', background_style: 'paper' }}
                        />
                      </div>
                    )}
                    <InvitationContentSections wedding={wedding} gallery={gallery} designId={design.id} />
                  </div>
                )}

                {activeModal === 'gifts' && (
                  <>
                    <h2 id="ed-dialog-heading" className="qw-ed-modal-title">Gifts &amp; Wedding Details</h2>
                    {!wedding.is_save_the_date && (
                      <GiftSection
                        id="gifts"
                        wedding={{ ...wedding, template: 'classic', background_style: 'paper' }}
                      />
                    )}
                    <InvitationContentSections wedding={wedding} gallery={gallery} designId={design.id} />
                  </>
                )}
              </div>
            </dialog>
          )}
        </>
      )}

      {wedding.background_music_enabled && safeMusicUrl && (
        <>
          <audio ref={musicRef} src={safeMusicUrl} loop preload="none" />
          <button
            type="button"
            className="qw-ed-music-btn"
            aria-pressed={playing}
            aria-label={playing ? 'Pause music' : 'Play music'}
            onClick={() => {
              if (playing) {
                musicRef.current?.pause();
                setPlaying(false);
              } else {
                void musicRef.current
                  ?.play()
                  .then(() => setPlaying(true))
                  .catch(() => setPlaying(false));
              }
            }}
          >
            {playing ? 'Ⅱ' : '♫'}
          </button>
        </>
      )}
    </div>
  );
  const hasClock = activeModal === 'countdown' || (activeTree && textOf(activeTree).includes('{{count.'));
  return <InvitationClock wedding={wedding} enabled={Boolean(hasClock)}>{invitation}</InvitationClock>;
}
