'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { getCinematicInvitation } from '@/lib/cinematic-invitations';
import { getCinematicWorld } from '@/lib/cinematic-worlds';
import { invitationInitials, invitationNotes } from '@/lib/invitation-content';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { getAttirePalette, parseDressCodeValue } from '@/lib/dress-code';
import { toSafeHttpUrl } from '@/lib/url-safety';
import RSVPForm from '@/components/RSVPForm';
import AttireIllustration from '@/components/AttireIllustration';
import SafeWeddingImage from '@/components/wedding/SafeWeddingImage';
import GiftSection from '@/components/wedding/GiftSection';
import GuestBook from '@/components/wedding/GuestBook';
import PostWeddingMemories from '@/components/wedding/PostWeddingMemories';
import { buildSmartCalendarLinks } from '@/components/wedding/SmartCalendar';
import { getWeddingFontVariables } from './TemplateRenderer';
import InvitationContentSections from './InvitationContentSections';
import { formatWeddingDate, useCountdown } from './shared';
import './CinematicWorldTemplate.css';

type Vars = CSSProperties & Record<`--${string}`, string | number>;
const rows = (value = '') => value.split('\n').map(line => line.trim()).filter(line => line.replace(/[|\s]/g, '')).map(line => line.split('|').map(cell => cell.trim()));

function formatSwatchLabel(hex?: string) {
  if (!hex) return '';
  if (!hex.startsWith('#')) return hex;
  const presets: Record<string, string> = {
    '#d16c78': 'Dusty Rose', '#8b5e3c': 'Warm Bronze', '#1e2c4d': 'Midnight Navy',
    '#4a3e33': 'Espresso Bark', '#5a3836': 'Burgundy Pearl', '#7a6898': 'Wisteria',
    '#8a4a35': 'Terracotta Rose', '#5e6b3a': 'Olive Leaf', '#b08d57': 'Champagne Gold',
    '#2f4b3c': 'Emerald Forest', '#c9a063': 'Warm Gold', '#1d2330': 'Charcoal Suit',
  };
  return presets[hex.toLowerCase()] || 'Selected palette tone';
}
const subscribeToHydration = () => () => {};

function Sprig() {
  return <svg className="world-sprig" viewBox="0 0 120 42" fill="none" aria-hidden="true"><path d="M8 22h29l13-5 10 5 10-5 13 5h29M60 22l-13 9m13-9 13 9M57 21c-20-22-28-13-19-3 4 4 12 5 19 3Zm6 0c20-22 28-13 19-3-4 4-12 5-19 3Z" stroke="currentColor" /><path d="m60 14 5 7-5 7-5-7Z" stroke="currentColor" /></svg>;
}

/** The original sketchbook sprite stores RGB and an alpha mask side by side. */
function SketchbookButterfly({ poster, film, reduced }: { poster: string; film?: string; reduced: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null), video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const source = video.current, target = canvas.current;
    if (reduced || !source || !target) return;
    const context = target.getContext('2d'), scratch = document.createElement('canvas');
    scratch.width = 640; scratch.height = 282;
    const scratchContext = scratch.getContext('2d', { willReadFrequently: true });
    if (!context || !scratchContext) return;
    let frame = 0, visible = false;
    const paint = () => {
      if (!visible || document.hidden) return;
      if (source.readyState >= 2) {
        scratchContext.drawImage(source, 0, 0, 640, 282);
        const colour = scratchContext.getImageData(0, 0, 320, 282), alpha = scratchContext.getImageData(320, 0, 320, 282);
        for (let pixel = 0; pixel < colour.data.length; pixel += 4) colour.data[pixel + 3] = alpha.data[pixel];
        context.putImageData(colour, 0, 0); target.style.opacity = '1';
      }
      frame = requestAnimationFrame(paint);
    };
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) { void source.play().then(paint).catch(() => {}); } else source.pause();
    });
    observer.observe(target);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); source.pause(); };
  }, [film, reduced]);
  return <span className="world-packed-butterfly" aria-hidden="true"><img src={poster} alt="" />{film && !reduced && <><canvas ref={canvas} width="320" height="282" /><video ref={video} src={film} muted loop playsInline preload="none" /></>}</span>;
}

/** Pointer scratching and a keyboard equivalent reveal the same editable date. */
function DateTile({ value, label }: { value: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [revealed, setRevealed] = useState(false);
  const strokes = useRef(0);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.fillStyle = '#bda878'; context.fillRect(0, 0, 200, 220);
    context.fillStyle = '#453b2f'; context.font = '14px Georgia'; context.textAlign = 'center'; context.fillText('Reveal', 100, 114);
  }, []);
  return <button type="button" className="world-date-tile" aria-label={`Reveal ${label}: ${value}`} aria-pressed={revealed} onClick={() => setRevealed(true)} onPointerMove={event => {
    if (!event.buttons && event.pointerType !== 'touch') return;
    const node = canvas.current, context = node?.getContext('2d');
    if (!node || !context) return;
    const rect = node.getBoundingClientRect();
    context.globalCompositeOperation = 'destination-out'; context.beginPath(); context.arc((event.clientX - rect.left) * 200 / rect.width, (event.clientY - rect.top) * 220 / rect.height, 25, 0, 2 * Math.PI); context.fill();
    if (++strokes.current > 12) setRevealed(true);
  }}><strong>{value}</strong><small>{label}</small>{!revealed && <canvas ref={canvas} width="200" height="220" aria-hidden="true" />}</button>;
}

export default function CinematicWorldTemplate({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getCinematicInvitation(wedding)!;
  const hydrated = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const scene = getCinematicWorld(design.slug);
  const root = useRef<HTMLDivElement>(null), heading = useRef<HTMLHeadingElement>(null), music = useRef<HTMLAudioElement>(null);
  const [phase, setPhase] = useState<'closed' | 'opening' | 'open'>(wedding.is_thank_you_mode ? 'open' : 'closed');
  const [reduced, setReduced] = useState(false), [playing, setPlaying] = useState(false), [musicError, setMusicError] = useState('');
  const [photo, setPhoto] = useState(0), [selectedColour, setSelectedColour] = useState('');
  const notes = invitationNotes(wedding), venues = getWeddingVenues(wedding);
  const attire = parseDressCodeValue(wedding.dress_code, wedding.motif_color || design.accent);
  const palette = getAttirePalette(attire.guests);
  const { timeLeft, isPast } = useCountdown(wedding.wedding_date, wedding.wedding_time);
  const calendar = buildSmartCalendarLinks(wedding);
  const initials = invitationInitials(wedding).filter(Boolean).join(' & ');
  const names = [wedding.bride_name, wedding.groom_name].filter(Boolean).join(' & ');
  const date = formatWeddingDate(wedding.wedding_date);
  const parsedDate = new Date(`${wedding.wedding_date?.slice(0, 10)}T12:00:00`);
  const validDate = Number.isFinite(parsedDate.getTime());
  const vintageDate = validDate ? `${parsedDate.getDate()} · ${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][parsedDate.getMonth()]} · ${parsedDate.getFullYear()}` : '';
  const photos = [...new Set([wedding.hero_image, wedding.couple_photo, ...gallery].filter((src): src is string => Boolean(src)))];
  const captions = (notes['photo captions'] || '').split('\n');
  const timeline = (wedding.program_timeline || '').split('\n').filter(line => line.trim()).map(line => {
    const match = line.match(/^(.*?)\s+[-–—]\s+(.+)$/), [title, detail] = (match?.[2] || line).split('|');
    return { time: match?.[1] || '', title: title.trim(), detail: detail?.trim() };
  });
  const storyRows = rows(notes['story moments']);
  const stationery = scene.kind === 'stationery';
  const fontOverride = wedding.font_style && wedding.font_style !== design.fontStyle ? getWeddingFontVariables(wedding.font_style)['--font-serif'] : '';
  const safeMusicUrl = wedding.background_music_url && wedding.id === 'preview' && wedding.background_music_url.startsWith('blob:')
    ? wedding.background_music_url
    : toSafeHttpUrl(wedding.background_music_url);
  const style: Vars = {
    '--world-bg': scene.background, '--world-bg2': scene.background2, '--world-paper': design.paper, '--world-ink': scene.ink,
    '--world-muted': scene.muted, '--world-accent': wedding.motif_color || design.accent,
    '--bg': scene.background, '--bg2': scene.background2, '--card': design.paper, '--ink': scene.ink, '--muted': scene.muted,
    '--accent': wedding.motif_color || design.accent, '--accent2': design.accent, '--line': `${design.accent}66`, '--dust': design.accent,
    '--seal': design.accent, '--seal-deep': scene.background, '--seal-ink': scene.ink,
    '--corner': scene.corner ? `url("${scene.corner}")` : 'none', '--corner-br': scene.cornerBottom ? `url("${scene.cornerBottom}")` : scene.corner ? `url("${scene.corner}")` : 'none', '--frame': scene.frame ? `url("${scene.frame}")` : 'none',
    '--f-script': fontOverride || '"Pinyon Script", "Cormorant Garamond", serif', '--f-caps': fontOverride || '"Cinzel", serif', '--f-serif': fontOverride || '"Cormorant Garamond", Georgia, serif',
    '--mt': 1, '--hd': '0s', '--sy': 0, '--px': 0, '--py': 0,
    ...(scene.scroll ? { '--world-scroll': `url("${scene.scroll}")` } : {}),
    ...(scene.cardTop ? { '--world-card-top': `url("${scene.cardTop}")`, '--world-card-middle': `url("${scene.cardMiddle}")`, '--world-card-bottom': `url("${scene.cardBottom}")` } : {}),
  };

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches); update(); query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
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
    if (phase !== 'opening') return;
    const timer = window.setTimeout(() => setPhase('open'), scene.film && !reduced ? 16000 : reduced ? 0 : 1900);
    return () => window.clearTimeout(timer);
  }, [phase, reduced, scene.film]);
  useEffect(() => {
    if (phase !== 'open') return;
    heading.current?.focus({ preventScroll: true });
    const node = root.current;
    if (!node) return;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.target instanceof HTMLVideoElement) {
        if (entry.isIntersecting && !reduced && !document.hidden) void entry.target.play().catch(() => {});
        else entry.target.pause();
      } else if (entry.isIntersecting) { entry.target.classList.add('world-visible'); observer.unobserve(entry.target); }
    }), { rootMargin: '60px', threshold: 0.04 });
    node.querySelectorAll('[data-world-reveal],video[data-world-ambient]').forEach(target => observer.observe(target));
    const visibility = () => { if (document.hidden) node.querySelectorAll('video').forEach(video => video.pause()); };
    document.addEventListener('visibilitychange', visibility);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', visibility); };
  }, [phase, reduced]);

  const frame = (id: string, title: string, children: ReactNode) => <section id={id} key={id} data-wedding-section={id} data-world-reveal className={`world-section ${stationery ? 'sec' : `${scene.prefix}-stop`}`}>
    {stationery && <><header className="sec-head"><span className="sh-line" /><h2 className="sec-title">{title}</h2><span className="sh-line" /></header>{scene.divider && <span className="sec-divart" aria-hidden="true"><img src={scene.divider} alt="" loading="lazy" /></span>}<span className="sec-motif tl" aria-hidden="true" /><span className="sec-motif br" aria-hidden="true" /></>}
    <div className={`world-paper ${stationery ? 'card framed' : `${scene.prefix}-paper`} ${design.slug === 'petal-paper' ? 'petal-paper-sheet' : ''}`} data-wedding-card="true">
      {stationery && <span className="card-frame" aria-hidden="true" />}
      {!stationery && <header className="world-section-heading"><Sprig /><h2>{title}</h2></header>}
      <div className="world-paper-content">{children}</div>
    </div>
    {scene.objects?.length ? <img className="world-chapter-decoration" src={scene.objects[id.length % scene.objects.length]} alt="" loading="lazy" aria-hidden="true" /> : null}
  </section>;

  const longestName = Math.max(wedding.bride_name?.length || 0, wedding.groom_name?.length || 0);
  const nameStyle = longestName > 20 ? { fontSize: `${Math.max(26, Math.round((stationery ? 64 : 80) * 20 / longestName))}px` } : undefined;
  const heroNames = <h1 ref={heading} tabIndex={-1} style={nameStyle} className={stationery ? 'h-names world-names' : 'couple-names world-names'}><span>{wedding.bride_name}</span><em>&amp;</em><span>{wedding.groom_name}</span></h1>;
  const heroCopy = <>
    {scene.grapeCrest && <span className="world-grape-crest"><img src={scene.grapeCrest} alt="" /></span>}
    <p className={stationery ? 'h-welcome' : 'wedding-label'}>{wedding.is_thank_you_mode ? 'With love and gratitude' : scene.kind === 'vineyard' ? 'Wedding Cuvée' : stationery ? 'Welcome' : 'Our wedding celebration'}</p>
    <p className={stationery ? 'h-kind caps' : 'hero-kicker'}>{wedding.is_thank_you_mode ? wedding.thank_you_message : notes['welcome message'] || (stationery ? 'To our wedding' : 'Together with our families')}</p>
    {heroNames}
    {!wedding.is_thank_you_mode && notes['invitation wording'] && <p className="hero-introduction world-prose">{notes['invitation wording']}</p>}
    <p className={stationery ? 'h-date caps' : 'hero-date'}>{scene.kind === 'vineyard' && <span className="world-small world-vintage-label">Vintage</span>}{scene.kind === 'vineyard' ? vintageDate : date}</p>
    {wedding.venue_name && !wedding.is_thank_you_mode && <p className="hero-place">{wedding.venue_name}</p>}
  </>;

  return <div ref={root} className={`qw-cinematic qw-world world-${design.slug} ${reduced ? 'world-reduced' : ''}`} style={style} data-cinematic-invitation={design.slug} data-cinematic-phase={phase}>
    <link rel="stylesheet" href={`/templates/cinematic/worlds/${design.slug}.css`} />
    {phase !== 'open' && <div className={`world-cover world-cover-${scene.openingStyle || 'film'} world-cover-${phase}`}>
      {scene.opening && <img className="world-cover-art" src={scene.opening} alt="" fetchPriority="high" />}
      {!scene.opening && <><span className="world-cover-panel world-cover-left" /><span className="world-cover-panel world-cover-right" /></>}
      {phase === 'opening' && scene.film && !reduced && <video className="world-opening-film" autoPlay muted playsInline preload="auto" poster={scene.opening} src={scene.film} onEnded={() => setPhase('open')} onError={() => setPhase('open')} />}
      {phase === 'closed' ? <button type="button" className="world-open" data-cinematic-open disabled={!hydrated} aria-label={`Open ${design.name}`} onClick={() => setPhase(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'open' : 'opening')}>
        <span className="world-cover-kicker">You are invited</span><strong>{scene.openingStyle === 'ticket' ? names : initials}</strong><span>{scene.openingStyle === 'ticket' && date}</span><span className="world-open-label">Open the invitation</span>{scene.openingStyle === 'ticket' && <small className="world-ticket-number">Nº 01</small>}
      </button> : <button type="button" className="world-skip" onClick={() => setPhase('open')}>Skip opening</button>}
    </div>}
    <div hidden={phase !== 'open'} className={`${stationery ? 'ivt' : 'invitation collection-template'} ${scene.classes} phase-open world-invitation`} lang="en">
      {design.slug === 'moonlit-rose' && scene.scroll && <div className="world-background-scene" aria-hidden="true" style={{ backgroundImage: `url("${scene.scroll}")` }} />}
      <div className={`world-hero ${stationery ? 'hero has-photo' : `invitation-hero ${scene.prefix}-hero`}`}>
        {scene.hero && <img src={scene.hero} className={stationery ? 'hero-photo world-hero-art' : 'world-hero-art'} alt="" fetchPriority="high" />}
        {scene.kind === 'vineyard' && (!wedding.is_thank_you_mode || wedding.show_photos_in_thank_you_mode !== false) && (wedding.hero_image || wedding.couple_photo) && <SafeWeddingImage src={wedding.hero_image || wedding.couple_photo!} alt="" className="world-hero-art world-vineyard-photo" />}
        {phase === 'open' && scene.loop && !reduced && <video data-world-ambient className="world-hero-art" src={scene.loop} poster={scene.hero} muted playsInline loop preload="none" aria-hidden="true" />}
        {stationery ? <div className="hero-arch">{scene.wreath && <img className="hero-wreath" src={scene.wreath} alt="" />}<div className="hero-inner">{heroCopy}</div></div> : <div className={`hero-content world-hero-paper ${scene.prefix}-paper ${scene.prefix}-hero-paper ${design.slug === 'petal-paper' ? 'petal-paper-sheet' : ''} ${design.slug === 'moonlit-rose' ? 'moonlit-rose-field moonlit-rose-hero-copy' : ''}`}>
          {scene.vineCorner ? Array.from({ length: 4 }, (_, index) => <img className={`world-vine-corner world-vine-corner-${index}`} src={scene.vineCorner} key={index} alt="" />) : <Sprig />}
          {heroCopy}{!scene.vineCorner && <Sprig />}
        </div>}
        <div className="world-atmosphere" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} style={{ '--particle-x': `${(index * 37 + 7) % 100}%`, '--particle-delay': `${-index * 1.4}s`, '--particle-duration': `${9 + index % 6}s` } as Vars} />)}</div>
        {scene.objects?.slice(0, 3).map((src, index) => <img key={src} src={src} className={`world-floating world-floating-${index}`} alt="" aria-hidden="true" />)}
        {scene.butterfly && phase === 'open' && <SketchbookButterfly poster={scene.butterfly} film={scene.butterflyFilm} reduced={reduced} />}
        {!wedding.is_thank_you_mode && <a className="world-scroll" href="#event-details">Wedding details <span aria-hidden="true">↓</span></a>}
      </div>

      {wedding.is_thank_you_mode ? <PostWeddingMemories wedding={wedding} /> : <>
        {validDate && frame('event-details', 'Save the Date', <>
          {stationery ? <><p className="world-small">Scratch or tap to reveal</p><div className="world-date-tiles"><DateTile value={String(parsedDate.getDate()).padStart(2, '0')} label="Day" /><DateTile value={parsedDate.toLocaleDateString('en', { month: 'long' })} label="Month" /><DateTile value={String(parsedDate.getFullYear())} label="Year" /></div></> : <><p className="world-small">{parsedDate.toLocaleDateString('en', { weekday: 'long' })}</p><p className="world-date-day">{parsedDate.getDate()}</p><p>{date}</p></>}
          {wedding.wedding_time && <p>{wedding.wedding_time}</p>}{calendar && <a className="world-button" href={calendar.google} target="_blank" rel="noopener noreferrer">Add to calendar</a>}
        </>)}
        {validDate && !isPast && frame('countdown', scene.kind === 'vineyard' ? 'Until we uncork the bottle' : 'Counting down', <div className="world-countdown">{Object.entries(timeLeft).map(([unit, value]) => <div key={unit}><strong>{String(value).padStart(2, '0')}</strong><small>{unit}</small></div>)}</div>)}
        {!wedding.is_save_the_date && timeline.length > 0 && frame('timeline', scene.kind === 'vineyard' ? 'The evening’s selection' : 'The Day', <ol className="world-timeline">{timeline.map((item, index) => <li key={index}><time>{item.time}</time><div><h3>{item.title}</h3>{item.detail && <p>{item.detail}</p>}</div></li>)}</ol>)}
        {venues.available.length > 0 && frame('venue', 'When & Where', <div className="world-venues">{venues.available.map(venue => <article key={venue.role} data-invitation-venue={venue.role}><p className="world-small">{venue.label}</p>{venue.photos.map((src, index) => <SafeWeddingImage key={`${src}-${index}`} src={src} alt={`${venue.label} venue${venue.name ? `: ${venue.name}` : ''}`} loading="lazy" />)}{venue.name && <h3>{venue.name}</h3>}{venue.address && <p>{venue.address}</p>}{venue.time && <p>{venue.time}</p>}{venue.directions && <a className="world-button" href={venue.directions} target="_blank" rel="noopener noreferrer">Directions</a>}</article>)}{notes['venue note'] && <p className="world-prose">{notes['venue note']}</p>}</div>)}
        {!wedding.is_save_the_date && wedding.dress_code && frame('attire', 'Dress Code', <><div className="world-attire">{(['sponsors', 'guests', 'bridesmaids', 'groomsmen'] as const).filter(key => attire[key]).map(key => {
          const group = attire[key]!;
          return <article key={key} data-invitation-attire={key}><h3>{{ sponsors: 'Principal Sponsors', guests: 'Guests', bridesmaids: 'Bridesmaids', groomsmen: 'Groomsmen' }[key]}</h3><div className="world-attire-frame"><AttireIllustration variant={key} color={group.dressColor || group.color} suitColor={group.suitColor} artwork={group.artwork} /></div><p>{group.attire}</p>{group.notes && <p>{group.notes}</p>}</article>;
        })}</div><div className="world-palette" aria-label="Wedding colours">{palette.map(colour => <button type="button" key={colour} style={{ background: colour }} aria-label={`Wedding colour ${formatSwatchLabel(colour)}`} aria-pressed={selectedColour === colour} onClick={() => setSelectedColour(colour)} />)}</div>{selectedColour && <p className="world-small" role="status">{formatSwatchLabel(selectedColour)}</p>}</>)}
        {!wedding.is_save_the_date && (wedding.story?.trim() || storyRows.length > 0) && frame('story', 'Our Story', <><p className="world-prose">{wedding.story}</p>{storyRows.length > 0 && <ol className="world-story">{storyRows.map(([year, title, detail], index) => <li key={index}><span>{year}</span><h3>{title}</h3><p>{detail}</p></li>)}</ol>}{wedding.quote && <blockquote>{wedding.quote}</blockquote>}</>)}
        {!wedding.is_save_the_date && photos.length > 0 && frame('gallery', 'A collection of memories', <div className="world-gallery"><figure><SafeWeddingImage src={photos[photo % photos.length]} alt={captions[gallery.indexOf(photos[photo % photos.length])] || `Our memory ${photo + 1}`} loading="lazy" />{captions[gallery.indexOf(photos[photo % photos.length])] && <figcaption>{captions[gallery.indexOf(photos[photo % photos.length])]}</figcaption>}</figure>{photos.length > 1 && <div className="world-gallery-controls"><button type="button" aria-label="Previous photo" onClick={() => setPhoto(value => (value + photos.length - 1) % photos.length)}>←</button><span aria-live="polite">{photo % photos.length + 1} / {photos.length}</span><button type="button" aria-label="Next photo" onClick={() => setPhoto(value => (value + 1) % photos.length)}>→</button></div>}</div>)}
        <div className="world-native-content">{!wedding.is_save_the_date && <GiftSection id="gifts" wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} />}<InvitationContentSections wedding={wedding} gallery={gallery} designId={design.id} /></div>
        {frame('rsvp', 'Kindly Reply', <div className="world-reply qw-cinematic-reply">{wedding.rsvp_deadline && <p className="world-small">Please reply by {formatWeddingDate(wedding.rsvp_deadline)}</p>}{isExpired ? <p>Replies for this invitation are closed.</p> : <div onSubmitCapture={wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>{wedding.id === 'preview' && <p className="world-small">Sample invitation · replies are not sent.</p>}<RSVPForm weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper', ...(wedding.id === 'preview' ? { rsvp_search_guest_list: false } : {}) }} /></div>}</div>)}
        {frame('wishes', 'Wishes & Love', <div className="world-wishes" onSubmitCapture={wedding.id === 'preview' ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>{wedding.id === 'preview' && <p className="world-small">Sample invitation · wishes are not sent.</p>}<GuestBook weddingId={wedding.id} wedding={{ ...wedding, template: 'classic', background_style: 'paper' }} /></div>)}
      </>}
      <footer className="world-footer"><Sprig /><p className="world-small">With love</p><p className="world-footer-names">{names}</p>{wedding.hashtag && <p>{wedding.hashtag}</p>}{!wedding.hide_quickweds_branding && <a href="https://www.quickweds.site" target="_blank" rel="noopener noreferrer">Made with QuickWeds</a>}</footer>
    </div>
    {wedding.background_music_enabled && safeMusicUrl && <><audio ref={music} src={safeMusicUrl} loop preload="none" /><button type="button" className="world-music" aria-pressed={playing} aria-label={playing ? 'Pause music' : 'Play music'} onClick={() => {
      if (playing) { music.current?.pause(); setPlaying(false); }
      else void music.current?.play().then(() => { setPlaying(true); setMusicError(''); }).catch(() => setMusicError('Music is unavailable. Please try again.'));
    }}>{playing ? 'Ⅱ' : '♫'}</button>{musicError && <p className="world-music-error" role="status">{musicError}</p>}</>}
  </div>;
}
