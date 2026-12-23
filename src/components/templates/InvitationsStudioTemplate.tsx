'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import { invitationNotes } from '@/lib/invitation-content';
import { signatureLayout } from '@/lib/signature-layout';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import AttireSection from '../wedding/AttireSection';
import GiftSection from '../wedding/GiftSection';
import GuestBook from '../wedding/GuestBook';
import RSVPSection from '../wedding/RSVPSection';
import RSVPForm from '../RSVPForm';
import SafeWeddingImage from '../wedding/SafeWeddingImage';
import { buildSmartCalendarLinks, parseWeddingStartDateTime } from '../wedding/SmartCalendar';
import InvitationContentSections from './InvitationContentSections';
import { fitCoupleNames, localMedia, mountScene, sampleAttireSection, studioShell, STUDIO_ROOT, STUDIO_REVISION, type StudioDocument, type StudioDetails } from './InvitationsStudioScene';
import { resolveStudioScene, studioBindings, studioGalleryLayout, type ResolvedStudioScene } from './InvitationsStudioBindings';
import { prepareStudioStyles, presentStudioFilm, observeStudioLayout, runStudioCountdown } from './InvitationsStudioLayout';
import { mirrorStudioActions, supportsStudioEvents } from './InvitationsStudioActions';
import { formatWeddingDate, useCountdown } from './shared';
import styles from './InvitationsStudioTemplate.module.css';

type Props = TemplateProps & { sample?: boolean; fullSample?: boolean };
type Phase = 'closed' | 'opening' | 'open';
const supplementalScripts: Record<string, string> = {
  'istudio-rideau-save-the-date': STUDIO_ROOT + 'assets/e937d166f1158da31a3e9004.woff2',
  'istudio-dentelle-save-the-date': STUDIO_ROOT + 'assets/4bf65668f8b1772d7cecbef8.woff2',
};

function useStudioFont(slug: string, kind: string, path?: string) {
  const family = `qw-${slug}-${kind}`;
  const valid = path && /^\/templates\/cinematic\/istudio\/assets\/[a-f0-9]+\.woff2$/.test(path);
  useEffect(() => {
    if (!valid || !window.FontFace) return;
    const font = new FontFace(family, `url("${path}")`, { display: 'swap' });
    document.fonts.add(font);
    void font.load().catch(() => console.warn('Invitation font unavailable', family));
    return () => { document.fonts.delete(font); };
  }, [family, path, valid]);
  return valid ? `"${family}", var(--font-serif, Georgia, serif)` : undefined;
}

function useStudioPalette(wedding: TemplateProps['wedding'], details?: StudioDetails) {
  const design = getCinematicInvitation(wedding)!;
  const useOriginal = !wedding.font_style || wedding.font_style === 'Elegant' || wedding.font_style === design.fontStyle;
  const heading = useStudioFont(design.slug, 'heading', supplementalScripts[design.slug] || details?.headingFont);
  const body = useStudioFont(design.slug, 'body', useOriginal ? details?.bodyFont : undefined);
  return {
    '--body': body || 'var(--builder-body-font, Georgia, serif)',
    '--builder-body-font': body,
    '--studio-heading': heading,
    '--studio-background': localMedia(details?.background) ? `url("${details?.background}")` : undefined,
    '--studio-ornament': localMedia(details?.ornament) ? `url("${details?.ornament}")` : undefined,
  } as CSSProperties;
}

// The shared parser supplies editing defaults for missing or invalid settings.
// A guest invitation should only display attire the couple actually configured.
function hasStudioAttire(value?: string) {
  const raw = value?.trim();
  if (!raw || /^(?:disabled|false|null|\[\])$/i.test(raw)) return false;
  if (!raw.startsWith('{')) return Boolean(raw.replace(/[|\s]/g, ''));
  try {
    const { guests, sponsors, bridesmaids, groomsmen } = JSON.parse(raw);
    if (!guests || !sponsors) return false;
    return [guests, sponsors, bridesmaids, groomsmen].some(group =>
      group && typeof group === 'object' && (group.colors?.length || group.artwork ||
        [group.attire, group.notes, group.color, group.dressColor, group.suitColor].some(value => typeof value === 'string' && value.trim())));
  } catch {
    return false;
  }
}

function WeddingDetails({ wedding, gallery, isExpired, details, palette, presented, closing }: TemplateProps & {
  details?: StudioDetails; palette: CSSProperties; presented?: ResolvedStudioScene; closing?: ResolvedStudioScene;
}) {
  const design = getCinematicInvitation(wedding)!;
  const title = getSectionTitleStyle(wedding);
  const artwork = details?.art?.filter(localMedia) || [];
  const compact = signatureLayout(design, wedding.faq_items).compact || Boolean(wedding.is_save_the_date);
  const names = [wedding.bride_name, wedding.groom_name].filter(Boolean).join(' & ');
  const calendar = buildSmartCalendarLinks(wedding);
  const { timeLeft, isPast } = useCountdown(wedding.wedding_date, wedding.wedding_time);
  const venues = getWeddingVenues(wedding).available;
  const timeline = (wedding.program_timeline || '').split('\n').map(line => line.trim()).filter(Boolean);
  const preview = wedding.id === 'preview';
  const layout = studioGalleryLayout(wedding.gallery_layout);
  const stationery = { ...wedding, template: 'classic', background_style: 'paper', ...(preview ? { rsvp_search_guest_list: false } : {}) };
  const nativeReply = !compact && !wedding.is_thank_you_mode;
  const showAttire = nativeReply && hasStudioAttire(wedding.dress_code);
  const guidance = showAttire && invitationNotes(wedding)['attire guidance']?.trim();
  const hasReply = presented?.chapters.has('reply');
  const hasVenue = presented?.chapters.has('venue');
  const remainingVenues = hasVenue ? venues.map(place => ({
    ...place, photos: place.photos.filter(photo => !presented?.venuePhotos.has(toSafeHttpUrl(photo) || photo)),
  })).filter(place => !compact && place.photos.length > 0) : venues;
  const addCalendar = calendar && !presented?.actions.has('calendar') && !closing?.actions.has('calendar');
  const showCountdown = calendar && !compact && !isPast && !presented?.chapters.has('countdown') && !closing?.chapters.has('countdown');
  const filled = presented && closing ? {
    fields: new Set([...presented.fields, ...closing.fields]),
    photos: new Set([...presented.photos, ...closing.photos]),
  } : presented;

  return <div className={styles.details} data-studio-details data-family={design.family} style={palette}
    data-custom-title={wedding.section_title_font_style && wedding.section_title_font_style !== 'default' || undefined}
    data-ornament={localMedia(details?.ornament) || undefined}
    onSubmitCapture={preview ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>
    {wedding.is_thank_you_mode || !presented ? <header className={styles.chapter}>
      {localMedia(details?.ornament) && <SafeWeddingImage className={styles.ornament} src={details?.ornament} alt="" loading="lazy" />}
      <p className={styles.kicker}>{wedding.is_thank_you_mode ? 'With gratitude' : compact ? 'Save the date' : 'Our wedding'}</p>
      <h1>{names}</h1>
      {!wedding.is_thank_you_mode && <p>{[formatWeddingDate(wedding.wedding_date), wedding.wedding_time].filter(Boolean).join(' · ')}</p>}
    </header> : <h1 className="sr-only">{names}</h1>}
    {nativeReply && hasReply && <section id="rsvp" aria-label="RSVP" className={styles.reply}>
      {!presented?.fields.has('deadline') && wedding.rsvp_deadline && <p>Please reply by {formatWeddingDate(wedding.rsvp_deadline)}</p>}
      {isExpired ? <p>RSVP has closed for this celebration.</p> : <>
        {preview && <p>Sample invitation · replies are not sent.</p>}
        <RSVPForm weddingId={wedding.id} wedding={stationery} />
      </>}
    </section>}
    {!wedding.is_thank_you_mode && <>
      {(showCountdown || addCalendar) && <div className={styles.calendar}>
        {showCountdown && <div className={styles.countdown}>
          {Object.entries(timeLeft).map(([unit, count]) => <span key={unit}><strong>{String(count).padStart(2, '0')}</strong>{unit}</span>)}
        </div>}
        {addCalendar && <a className={styles.link} href={calendar.google} target="_blank" rel="noopener noreferrer">Add to calendar</a>}
      </div>}
      {!compact && !presented?.chapters.has('timeline') && timeline.length > 0 && <section className={styles.chapter} data-wedding-section="timeline" id="timeline">
        {artwork[0] && <SafeWeddingImage className={styles.flourish} src={artwork[0]} alt="" loading="lazy" />}
        <h2 {...title}>The schedule</h2>
        <ol>{timeline.map((line, index) => {
          const match = line.match(/^(.*?)\s+[-–—]\s+(.+)$/);
          const [title, ...details] = (match?.[2] || line).split('|');
          return <li key={index}>{match && <time>{match[1]}</time>}<h3>{title.trim()}</h3>{details.map((detail, i) => <p key={i}>{detail.trim()}</p>)}</li>;
        })}</ol>
      </section>}
      {remainingVenues.length > 0 && <section className={styles.chapter} data-wedding-section="venue" id="venue">
        {artwork[1] && <SafeWeddingImage className={styles.flourish} src={artwork[1]} alt="" loading="lazy" />}
        <h2 {...title}>{hasVenue ? 'Venue photos' : 'When and where'}</h2>
        {remainingVenues.map(place => <article data-invitation-venue={place.role} key={place.role}>
          <p className={styles.kicker}>{place.label}</p>
          {!hasVenue && place.name && <h3>{place.name}</h3>}
          {!hasVenue && place.address && <p>{place.address}</p>}
          {!hasVenue && place.time && <p>{place.time}</p>}
          {!compact && place.photos.length > 0 && <div className={styles.venuePhotos}>
            {place.photos.map((src, index) => <SafeWeddingImage key={index} src={src} alt={place.name || place.label} loading="lazy" />)}
          </div>}
          {!hasVenue && place.directions && <a className={styles.link} href={place.directions} target="_blank" rel="noopener noreferrer">Directions</a>}
        </article>)}
      </section>}
      {compact && wedding.contact_person && <p className={styles.chapter}>{wedding.contact_person}</p>}
    </>}
    {showAttire && <div className={styles.attire}>
      <AttireSection wedding={stationery} />
      {guidance && <p className={styles.attireGuidance} data-invitation-field="attire guidance">{guidance}</p>}
    </div>}
    <InvitationContentSections wedding={layout === wedding.gallery_layout ? wedding : { ...wedding, gallery_layout: layout }}
      gallery={gallery} designId={design.id} compactMode={compact} fullInvitation={!compact} separateGiftAndGuestBook completeAttire attireGuidancePresented={showAttire} presented={filled} />
    {nativeReply && <div className={styles.formPaper}>
      <GiftSection wedding={stationery} id="gifts" />
      {!hasReply && <RSVPSection wedding={stationery} isExpired={isExpired} />}
      <GuestBook wedding={stationery} weddingId={wedding.id} />
    </div>}
    {!wedding.hide_quickweds_branding && !closing?.chapters.has('footer') && !presented?.chapters.has('footer') && <footer className={styles.chapter}><a href="https://www.quickweds.site" target="_blank" rel="noopener noreferrer">Made with QuickWeds</a></footer>}
  </div>;
}

function rotatePhotographs(doc: Document, action: string, reduced: boolean) {
  const images = [...doc.querySelectorAll<HTMLImageElement>('img[data-slide],img[data-user-slide]')];
  if (!images.length) return;
  const previous = Number(doc.body.dataset.slideIndex || 0);
  const offset = action === 'photo-next' ? 1 : action === 'photo-prev' ? -1 : Number(action.slice(6)) - 1 - previous;
  const current = (previous + offset + images.length) % images.length;
  const sources = images.map(image => image.src);
  images.forEach((image, index) => {
    image.src = sources[(index + offset + images.length) % images.length];
    if (!reduced) image.animate([{ opacity: 0.5 }, { opacity: 1 }], { duration: 350 });
  });
  doc.body.dataset.slideIndex = String(current);
  const dots = [...doc.querySelectorAll<HTMLElement>('[data-action]')].filter(node => /^photo-\d+$/.test(node.dataset.action || ''));
  if (dots[current] && dots[previous]) {
    [dots[current].className, dots[previous].className] = [dots[previous].className, dots[current].className];
    dots[previous].removeAttribute('aria-current');
    dots[current].setAttribute('aria-current', 'true');
  }
}

const footerLinks = new Map([
  ['quickweds', 'https://www.quickweds.site/'],
  ['quickweds-facebook', 'https://www.facebook.com/profile.php?id=61587661715324'],
  ['quickweds-whatsapp', 'https://wa.me/639454602270'],
]);

function connectActions(doc: Document, frame: HTMLIFrameElement, wrapper: HTMLElement, sample: boolean, reduced: boolean, setNotice: (message: string) => void, calendar?: string) {
  function activate(target: HTMLElement) {
    const action = target.dataset.action;
    if (!action) return;
    const footerLink = footerLinks.get(action);
    if (footerLink) {
      window.open(footerLink, '_blank', 'noopener,noreferrer');
    } else if (action === 'scroll') {
      window.scrollBy({ top: window.innerHeight * .85, behavior: reduced ? 'instant' : 'smooth' });
    } else if (/^photo-(?:next|prev|\d+)$/.test(action)) {
      rotatePhotographs(doc, action, reduced);
    } else if (sample) {
      setNotice(action === 'reply' ? 'Sample invitation. No reply was sent.' : 'This is a sample. Personalize the invitation to use this feature.');
    } else if (action === 'reply') wrapper.querySelector('#rsvp')?.scrollIntoView();
    else {
      const link = action === 'calendar' ? calendar : action === 'map' ? toSafeHttpUrl(target.dataset.directions) : null;
      if (link) window.open(link, '_blank', 'noopener,noreferrer');
    }
  }
  if (!supportsStudioEvents(doc)) return mirrorStudioActions(doc, frame, activate);
  function click(event: MouseEvent) {
    const target = (event.target as Element | null)?.closest<HTMLElement>('[data-action]');
    if (!target) return;
    event.preventDefault();
    activate(target);
  }
  function keydown(event: KeyboardEvent) {
    const element = event.target as HTMLElement;
    if (!event.repeat && ['Enter', ' '].includes(event.key) && element.matches?.('[data-action][role="button"]:not(button)')) {
      event.preventDefault();
      element.click();
    }
  }
  doc.addEventListener('click', click);
  doc.addEventListener('keydown', keydown);
  return () => {
    doc.removeEventListener('keydown', keydown);
    doc.removeEventListener('click', click);
  };
}

export default function InvitationsStudioTemplate({ wedding, gallery, isExpired, sample = false, fullSample = false }: Props) {
  const design = getCinematicInvitation(wedding)!;
  const [presentation, setPresentation] = useState<StudioDocument>();
  const shell = useMemo(() => studioShell(design.slug), [design.slug]);
  const [doc, setDoc] = useState<Document>();
  const [closingDoc, setClosingDoc] = useState<Document>();
  const [closingFailed, setClosingFailed] = useState(false);
  const [failed, setFailed] = useState(false);
  const [desktop, setDesktop] = useState(false);
  const direct = design.slug === 'istudio-amara';
  const layout = signatureLayout(design, wedding.faq_items);
  const compact = Boolean(wedding.is_save_the_date) || (layout.compact && !(sample && layout.supplemental && fullSample));
  const [inside] = useState(() => sample && !compact && typeof window !== 'undefined' && window.location.hash === '#sections');
  const [phase, setPhase] = useState<Phase>(direct || inside ? 'open' : 'closed');
  const [jump, setJump] = useState(inside ? 1 : 0);
  const lastJump = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [notice, setNotice] = useState('');
  const wrapper = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const sampleLayer = useRef<HTMLDivElement>(null);
  const closingFrame = useRef<HTMLIFrameElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const thanks = Boolean(wedding.is_thank_you_mode);
  const variant = desktop ? presentation?.desktop : presentation?.mobile;
  const title = compact ? design.name : design.name.replace(/ Save the Date$/, '');
  // Builder previews also use id "preview". Only the catalog route opts in to sample scenes.
  const states = sample ? variant : variant?.personalized;
  const full = !compact && layout.supplemental ? variant?.full : undefined;
  const opened = (sample ? full?.opened : full?.personalized.opened) || states?.opened;
  const ending = full?.personalized.closing || states?.closing;
  const selected = phase === 'open' ? opened : states?.[phase];
  const duration = variant?.duration || 0;
  const content = useMemo(() => sample || thanks ? null : studioBindings(wedding, gallery, compact), [sample, thanks, wedding, gallery, compact]);
  const resolved = useMemo(() => selected && content && !failed ? resolveStudioScene(selected, content) : undefined, [selected, content, failed]);
  const scene = resolved?.scene || selected;
  const palette = useStudioPalette(wedding, presentation?.details);
  const sampleAttire = useMemo(() => sample && phase === 'open' && !compact && scene
    ? sampleAttireSection(scene) : undefined, [sample, phase, compact, scene]);
  const closing = useMemo(() => ending && content && phase === 'open' && !failed && !closingFailed
    ? resolveStudioScene(ending, content) : undefined, [ending, content, phase, failed, closingFailed]);
  const customMusic = wedding.id === 'preview' && wedding.background_music_url?.startsWith('blob:') ? wedding.background_music_url : toSafeHttpUrl(wedding.background_music_url);
  const track = sample ? (localMedia(presentation?.music) ? presentation?.music : undefined) : wedding.background_music_enabled && customMusic;
  useEffect(() => {
    if (thanks) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort('timeout'), 20000);
    fetch(`${STUDIO_ROOT}${design.slug}.json${STUDIO_REVISION}`, { signal: controller.signal }).then(response => {
      if (!response.ok) throw Error(`Invitation unavailable (${response.status})`);
      return response.json() as Promise<StudioDocument>;
    }).then(data => {
      for (const viewport of [data.mobile, data.desktop]) {
        const scenes = sample ? viewport : viewport?.personalized;
        if (!scenes?.opened || !scenes.closed || !scenes.opening) throw Error('Incomplete invitation data');
      }
      setPresentation(data);
    }).catch(() => {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        console.error('Could not load the invitation design', design.slug);
        setFailed(true);
      }
    }).finally(() => window.clearTimeout(timer));
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [design.slug, sample, thanks]);

  useEffect(() => {
    const element = wrapper.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => setDesktop(entries[0].contentRect.width >= 768));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const ready = Boolean(scene && doc);
  useEffect(() => {
    if (sample || wedding.id !== 'preview' || window.parent === window || !ready || thanks) return;
    function replay(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const { type, styleId, compact: requested } = event.data || {};
      if (styleId !== design.id || requested !== compact) return;
      if (type === 'SHOW_SIGNATURE_SECTIONS' && !compact) {
        setPhase('open');
        setJump(previous => previous + 1);
        return;
      }
      if (type !== 'REPLAY_ENTRANCE') return;
      player.current?.pause();
      setPhase(direct ? 'open' : 'closed');
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.addEventListener('message', replay);
    window.parent.postMessage({ type: 'SIGNATURE_PREVIEW_READY', styleId: design.id, compact }, window.location.origin);
    return () => window.removeEventListener('message', replay);
  }, [direct, ready, design.id, sample, wedding.id, compact, thanks]);

  useEffect(() => {
    if (!doc || phase !== 'open' || jump === lastJump.current) return;
    const id = window.requestAnimationFrame(() => {
      const frameTop = frame.current?.getBoundingClientRect().top || 0;
      const chapter = [...doc.querySelectorAll<HTMLElement>('[data-chapter]')].find(node =>
        !node.closest('[data-chapter="hero"],[data-chapter="footer"],[data-chapter="closing"]') && node.getBoundingClientRect().height > 0);
      const section = chapter || (sample && [...doc.querySelectorAll('section')].find(node => {
        const rect = node.getBoundingClientRect();
        return rect.height > 0 && rect.top > window.innerHeight * .5 && rect.top < window.innerHeight * 1.5;
      }));
      const top = section ? frameTop + section.getBoundingClientRect().top : sample ? frameTop + window.innerHeight * .93
        : wrapper.current?.querySelector('[data-studio-details]')?.getBoundingClientRect().top;
      if (top !== undefined) window.scrollBy({ top, behavior: 'instant' });
      lastJump.current = jump;
    });
    return () => window.cancelAnimationFrame(id);
  }, [doc, phase, jump, sample]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showMain = Boolean(presentation && !thanks && !failed);
  const showClosing = Boolean(closing);
  useEffect(() => {
    if (!showMain || frame.current?.contentDocument === doc) return;
    const timer = window.setTimeout(() => setFailed(true), 20000);
    return () => window.clearTimeout(timer);
  }, [showMain, doc]);
  useEffect(() => {
    if (!showClosing || closingFrame.current?.contentDocument === closingDoc) return;
    const timer = window.setTimeout(() => setClosingFailed(true), 20000);
    return () => window.clearTimeout(timer);
  }, [showClosing, closingDoc]);

  function initialize(target: HTMLIFrameElement, isClosing = false) {
    const ref = isClosing ? closingFrame : frame;
    const loaded = target.contentDocument;
    if (ref.current !== target || loaded?.URL === 'about:blank') return;
    try {
      if (!loaded) throw Error('Invitation frame unavailable');
      prepareStudioStyles(loaded);
      (isClosing ? setClosingDoc : setDoc)(loaded);
    } catch {
      console.error('Could not load the invitation styles', design.slug);
      (isClosing ? setClosingFailed : setFailed)(true);
    }
  }

  useLayoutEffect(() => {
    if (!closing || !content || !closingDoc || closingFrame.current?.contentDocument !== closingDoc || !wrapper.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    mountScene(closingDoc, closing.scene, content);
    const stopLayout = observeStudioLayout(closingDoc, closingFrame.current, true, reduced);
    const stopFitting = fitCoupleNames(closingDoc);
    const stopCountdown = runStudioCountdown(closingDoc, content.date);
    const stopActions = connectActions(closingDoc, closingFrame.current, wrapper.current, false, reduced, setNotice, content.calendar);
    const videos = [...closingDoc.querySelectorAll('video[loop]')] as HTMLVideoElement[];
    if (!reduced) videos.forEach(video => void video.play().catch(() => { if (video.poster) video.load(); }));
    return () => {
      stopLayout();
      stopFitting?.();
      stopActions();
      stopCountdown?.();
      videos.forEach(video => video.pause());
    };
  }, [closing, closingDoc, content]);

  useLayoutEffect(() => {
    if (!scene || !doc || failed || thanks || frame.current?.contentDocument !== doc) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const interactive = phase === 'open';
    const staticFilms = phase === 'closed' || (interactive && (reduced || inside));
    mountScene(doc, scene, content, sampleAttire, staticFilms);
    const stopLayout = interactive ? observeStudioLayout(doc, frame.current, false, reduced, sampleLayer.current) : undefined;
    const stopFitting = content ? fitCoupleNames(doc) : undefined;
    const date = sample ? parseWeddingStartDateTime(presentation?.sampleDate, presentation?.sampleTime) : content?.date;
    const stopCountdown = interactive ? runStudioCountdown(doc, date || null) : undefined;
    doc.body.toggleAttribute('inert', !interactive);
    if (interactive && !reduced) doc.body.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 550, easing: 'ease-out' });
    const videos = [...doc.querySelectorAll('video')];
    const stopFilms = videos.map(presentStudioFilm);
    const films = phase === 'opening' ? videos.filter(video => video.hasAttribute('data-film')) : [];
    const film = films.at(-1);
    let disposed = false;
    const finish = () => { if (!disposed) setPhase('open'); };
    let timer: number | undefined;
    let playbackTimer: number | undefined;
    if (phase === 'opening') {
      timer = window.setTimeout(finish, reduced ? 0 : Math.min(18000, duration + (film ? 3000 : 0)));
      if (film && !reduced) {
        const rate = Number(film.dataset.rate);
        if (rate >= 0.25 && rate <= 2) film.playbackRate = rate;
        if (supportsStudioEvents(doc)) {
          film.addEventListener('ended', finish);
          film.addEventListener('error', finish);
        } else {
          // Check the actual media clock after startup. The outer timeout
          // still bounds a stalled download or interrupted playback.
          const checkPlayback = () => {
            if (disposed) return;
            if (film.ended || film.error) return finish();
            const remaining = (film.duration - film.currentTime) * 1000 / film.playbackRate;
            playbackTimer = window.setTimeout(checkPlayback, Number.isFinite(remaining) ? Math.max(80, remaining) : 250);
          };
          checkPlayback();
        }
        for (const layer of films) {
          layer.playbackRate = film.playbackRate;
          void layer.play().catch(() => { if (layer === film) finish(); else layer.hidden = true; });
        }
      }
    }
    if (interactive && !reduced && !inside) {
      for (const video of videos) if (video.loop) {
        void video.play().catch(() => { if (!disposed && video.poster) video.load(); });
      }
    }
    const stopActions = interactive && wrapper.current ? connectActions(doc, frame.current, wrapper.current, sample, reduced, setNotice, content?.calendar) : undefined;
    return () => {
      disposed = true;
      stopFitting?.();
      stopCountdown?.();
      stopActions?.();
      stopLayout?.();
      stopFilms.forEach(stop => stop?.());
      window.clearTimeout(timer);
      window.clearTimeout(playbackTimer);
      if (film) {
        film.removeEventListener('ended', finish);
        film.removeEventListener('error', finish);
      }
      videos.forEach(video => video.pause());
    };
  }, [scene, doc, content, phase, sample, sampleAttire, duration, presentation, failed, thanks, inside]);

  function toggleMusic() {
    const audio = player.current;
    if (!audio) return;
    if (!audio.paused) audio.pause();
    else void audio.play().catch(() => setNotice('Music is unavailable. Please try again.'));
  }
  function open() {
    if (sample && track && !playing) toggleMusic();
    setPhase(!duration || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'open' : 'opening');
  }
  const customAccent = wedding.motif_color && !['#c08081', '#d16c78', design.accent.toLowerCase()].includes(wedding.motif_color.toLowerCase());
  const style = { '--paper': design.paper, '--accent': customAccent ? wedding.motif_color : design.accent } as CSSProperties;
  return <div ref={wrapper} className={styles.root} style={style} data-family={design.family} data-cinematic-invitation={design.slug} data-cinematic-phase={thanks || failed ? 'open' : phase}
    data-studio-preview={!sample && wedding.id === 'preview' && typeof window !== 'undefined' && window.parent !== window || undefined}>
    {!thanks && !failed && <div className={styles.stage}>
      {/* Mount after hydration so a cached frame cannot load before React attaches onLoad. */}
      {presentation && <iframe data-studio-main title={title} ref={frame} sandbox="allow-same-origin" srcDoc={shell} onLoad={event => initialize(event.currentTarget)}
        aria-hidden={phase !== 'open'} tabIndex={phase === 'open' ? 0 : -1} />}
      {ready && sampleAttire && hasStudioAttire(wedding.dress_code) && <div ref={sampleLayer} data-family={design.family} style={palette}
        className={styles.details + ' ' + styles.sampleAttire + ' ' + styles.attire}>
        <AttireSection wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} />
      </div>}
      {!ready && <p className={styles.loading} role="status">Preparing your invitation…</p>}
      {ready && phase === 'closed' && <button type="button" className={styles.open} data-cinematic-open aria-label={`Open ${title}`} onClick={open} />}
      {phase === 'opening' && <button type="button" className={styles.skip} onClick={() => setPhase('open')}>Skip opening</button>}
    </div>}
    {failed && <p className={styles.chapter} role="alert">The opening artwork is unavailable. Please reload to try again.</p>}
    {!sample && (thanks || failed || phase === 'open') && <WeddingDetails wedding={wedding} gallery={gallery} isExpired={isExpired} details={presentation?.details} palette={palette} presented={resolved} closing={closing} />}
    {closing && <div className={styles.stage + ' ' + styles.closing}>
      <iframe data-studio-closing title={title + ' closing'} ref={closingFrame} sandbox="allow-same-origin" srcDoc={shell}
        onLoad={event => initialize(event.currentTarget, true)} />
    </div>}
    {!thanks && track && <>
      <audio ref={player} loop src={track} preload="none" onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
      {phase !== 'closed' && <button className={styles.music} type="button" onClick={toggleMusic} aria-label={playing ? 'Pause music' : 'Play music'} aria-pressed={playing}>{playing ? 'Ⅱ' : '♫'}</button>}
    </>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
  </div>;
}
