'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { getImmersiveInvitation } from '@/lib/immersive-invitations';
import { getInvitationCouplePhoto, invitationInitials, invitationNotes } from '@/lib/invitation-content';
import { getWeddingFontVariables } from './TemplateRenderer';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { DetailsSection, TimelineSection, CountdownTimer, GiftSection } from '../wedding';
import SafeWeddingImage from '../wedding/SafeWeddingImage';
import WeddingFooter from '../wedding/WeddingFooter';
import GuestBook from '../wedding/GuestBook';
import RSVPForm from '../RSVPForm';
import InvitationContentSections from './InvitationContentSections';
import { formatWeddingDate, resolveTemplateCopy } from './shared';
import './ImmersiveInvitation.css';

const base = '/templates/cinematic/immersive/';
const sceneNames = ['velvet-coronation', 'candlelight-passage', 'firefly-vows', 'azure-reverie'];

function Ornament({ kind }: { kind: string }) {
  return <svg viewBox="0 0 180 80" fill="none" className="im-ornament" aria-hidden="true">
    {kind === 'passport' ? <><path d="m20 45 55-10 32-27 9 2-18 26 51 15-4 7-58-9-23 19-7-2 9-24-46 9Z" fill="currentColor"/><path d="M20 70Q-5 25 25 20" stroke="currentColor" strokeDasharray="3 4"/></>
      : kind === 'palace' ? <><path d="m55 58-9-33 24 15 20-27 20 27 24-15-9 33ZM55 66h70" stroke="currentColor" strokeWidth="2"/><circle cx="90" cy="12" r="4" fill="currentColor"/></>
        : <><path d="M12 56q40 2 78-30 38 32 78 30M90 26v45M51 49q-25-33-27-8 10 16 27 8ZM70 37q-7-35-19-15 1 15 19 15Zm39 0q7-35 19-15-1 15-19 15Zm20 12q25-33 27-8-10 16-27 8Z" stroke="currentColor"/><circle cx="90" cy="18" r="5" stroke="currentColor"/></>}
  </svg>;
}

/** Decorative films are local, silent and optional. User photographs always stay separate. */
function Scene({ slug, playing }: { slug: string; playing: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [motion, setMotion] = useState(false);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setMotion(!preference.matches && !(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
    update(); preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    const video = ref.current;
    if (!video || !playing || !motion) return;
    let visible = false;
    const update = () => { if (visible && !document.hidden) void video.play().catch(() => {}); else video.pause(); };
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; update(); });
    observer.observe(video); document.addEventListener('visibilitychange', update);
    return () => { observer.disconnect(); document.removeEventListener('visibilitychange', update); video.pause(); };
  }, [playing, motion]);
  return <div className="im-scene" aria-hidden="true">
    <Image src={`${base}${slug}.webp`} alt="" fill sizes="100vw" priority />
    {playing && motion && slug !== 'candlelight-passage' && <video ref={ref} src={`${base}${slug}.mp4`} poster={`${base}${slug}.webp`} muted loop playsInline preload="none" />}
  </div>;
}

export default function ImmersiveInvitation({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getImmersiveInvitation(wedding.template_style)!;
  const [open, setOpen] = useState(false);
  const [openingFilm, setOpeningFilm] = useState(false);
  const [turn, setTurn] = useState(false);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicError, setMusicError] = useState('');
  const music = useRef<HTMLAudioElement>(null);
  const skipFilm = useRef<HTMLButtonElement>(null);
  const hero = useRef<HTMLElement>(null);
  const thanks = Boolean(wedding.is_thank_you_mode);
  const compact = Boolean(wedding.is_save_the_date);
  const preview = wedding.id === 'preview';
  const portrait = getInvitationCouplePhoto(wedding, gallery);
  const photos = thanks && wedding.show_photos_in_thank_you_mode === false ? [] : gallery;
  const notes = invitationNotes(wedding);
  const initials = invitationInitials(wedding).join(' · ');
  const names = `${wedding.bride_name} & ${wedding.groom_name}`;
  const copy = resolveTemplateCopy(wedding);
  const date = wedding.wedding_date ? formatWeddingDate(wedding.wedding_date) : '';
  const motif = wedding.motif_color || design.accent;
  const details = { ...wedding, template: 'classic', background_style: 'paper' };
  const title = getSectionTitleStyle(wedding);
  const heroTitleStyle = { ...title.style, color: title.style?.backgroundImage ? 'transparent' : 'inherit', fontFamily: ({ 'editorial-serif': 'var(--font-bodoni)', 'romantic-script': 'var(--font-script)', 'modern-sans': 'var(--font-modern)' } as Record<string, string>)[wedding.section_title_font_style || ''] };
  const safeMusic = toSafeHttpUrl(wedding.background_music_url);
  const cinematic = sceneNames.includes(design.slug);
  const isOpen = open || thanks;
  const vars = { ...getWeddingFontVariables(wedding.font_style), '--im-accent': motif, '--im-paper': design.paper, '--qw-paper': design.paper,
    '--builder-paper': design.paper, '--builder-ink': '#302c26', '--qw-content-ink': '#302c26', '--wedding-heading': motif, '--wedding-ink': '#302c26' } as CSSProperties;
  useEffect(() => { if (!openingFilm) return; const timer = window.setTimeout(() => setOpeningFilm(false), 12000); return () => window.clearTimeout(timer); }, [openingFilm]);
  useEffect(() => { if (openingFilm) skipFilm.current?.focus(); }, [openingFilm]);
  const endFilm = () => { setOpeningFilm(false); hero.current?.focus({ preventScroll: true }); };
  const reveal = () => { const film = design.kind === 'book' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches; if (film) setOpeningFilm(true); setOpen(true); if (!film) requestAnimationFrame(() => hero.current?.focus({ preventScroll: true })); };
  const heading = <h1 className={`im-names ${title.className}`} style={heroTitleStyle}><span>{wedding.bride_name}</span><em>&amp;</em><span>{wedding.groom_name}</span></h1>;
  const photo = <div className="im-personal-photo">{portrait ? <SafeWeddingImage src={portrait} alt={names} /> : <span>{initials}</span>}</div>;
  const action = <nav className="im-actions" aria-label="Wedding information"><a href="#details">Details</a>{!compact && !thanks && !isExpired && <a href="#rsvp">RSVP</a>}</nav>;
  const meta = <div className="im-meta">{date && <time dateTime={wedding.wedding_date}>{date}</time>}{!thanks && wedding.venue_name && <p>{wedding.venue_name}</p>}{!thanks && action}</div>;

  return <div className="qw-immersive" data-cinematic-invitation={design.slug} data-cinematic-phase={isOpen ? 'open' : 'closed'} data-im-kind={design.kind} style={vars}
    onSubmitCapture={preview ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>
    {!isOpen && <section className="im-opening" aria-label="Invitation cover">
      {design.kind === 'book' && <Image className="im-book-still" src={`${base}book-still.jpg`} alt="" fill sizes="100vw" priority />}
      {cinematic && <Scene slug={design.slug} playing={false} />}
      <div className="im-opening-content"><p className="im-eyebrow">{compact ? 'Save the date' : 'A celebration awaits'}</p>
        {design.kind === 'collage' ? <div className="im-collage-cover" aria-hidden="true"><span className="im-stamp">♥</span><span className="im-ticket">WELCOME TO<br/>OUR FOREVER</span><span className="im-flower">✿</span><span className="im-note">{names}</span><span className="im-postcard">{wedding.venue_name || 'With love'}</span></div>
          : design.kind !== 'book' && <div className="im-envelope" aria-hidden="true"><span className="im-envelope-flap"/><span className="im-seal">{design.kind === 'palace' ? '♛' : design.kind === 'passport' ? '✈' : initials}</span>{design.kind === 'passport' && <span className="im-postmark">WITH LOVE<br/>AIR MAIL</span>}</div>}
        <p className="im-cover-names">{names}</p>
        <button type="button" data-cinematic-open className="im-open-button" onClick={reveal}>{design.kind === 'book' ? 'Open our storybook' : design.kind === 'gazette' ? 'Read our wedding edition' : 'Open the invitation'} <span aria-hidden="true">↗</span></button>
      </div>
    </section>}
    {openingFilm && <div className="im-opening-film"><video src={`${base}book-open-sm.mp4`} poster={`${base}book-still.jpg`} autoPlay muted playsInline onEnded={endFilm} onError={endFilm}/><button ref={skipFilm} type="button" onClick={endFilm}>Skip opening</button></div>}
    {isOpen && <main className="im-invitation">
      <header ref={hero} tabIndex={-1} className="im-hero">
        {cinematic && <Scene slug={design.slug} playing />}
        {design.kind === 'palace' && <div className="im-curtains" aria-hidden="true"><i/><i/></div>}
        {design.kind === 'garden' && <div className="im-fireflies" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 23) % 95}%`, animationDelay: `${i * -.7}s` }}/>)}</div>}
        {design.kind === 'book' ? <div className="im-storybook">
          <div className="im-book-sheet"><Image className="im-book-page" src={`${base}page.jpg`} alt="" fill sizes="(max-width:600px) 90vw, 45vw"/><p className="im-eyebrow">{thanks ? 'Happily ever after' : 'Once upon a time'}</p><Ornament kind="book"/>{heading}{meta}</div>
          <div className={`im-book-sheet im-turning ${turn ? 'im-turned' : ''}`}><div className="im-book-front">{photo}<p className="im-eyebrow">Our next chapter</p></div><div className="im-book-back"><Ornament kind="book"/><p className="im-prose">{wedding.quote || names}</p><p className="im-eyebrow">{thanks ? 'With gratitude' : 'With all our love'}</p></div></div>
          <button className="im-turn-button" type="button" onClick={() => setTurn(value => !value)} aria-pressed={turn}>{turn ? 'Back to our portrait' : 'Turn the page'} <span aria-hidden="true">↗</span></button>
        </div> : design.kind === 'passport' ? <div className="im-passport-spread">
          <div className="im-passport-cover"><Ornament kind="passport"/><p className="im-eyebrow">Together is our destination</p><h2>WEDDING<br/>PASSPORT</h2><span className="im-passport-initials">{initials}</span><p>{names}</p></div>
          <div className="im-passport-page"><p className="im-eyebrow">{thanks ? 'A journey to remember' : compact ? 'Save the date' : 'The journey begins'}</p>{photo}{heading}{meta}<div className="im-passport-code" aria-hidden="true">LOVE &lt;&lt; FOREVER &lt;&lt; TOGETHER</div></div>
        </div> : design.kind === 'gazette' ? <div className="im-newspaper"><p className="im-edition">{date || 'A special edition'} <span>LOVE &amp; CELEBRATION</span></p><h2>{design.name}</h2><p className="im-headline">{thanks ? 'A day to remember' : compact ? 'Save this date' : 'We are getting married'}</p>{heading}{photo}<p className="im-newspaper-caption">{wedding.quote || 'A new chapter, together'}</p>{meta}</div>
          : design.kind === 'collage' ? <div className="im-collage"><p className="im-eyebrow">{thanks ? 'Best day ever' : 'Welcome to our forever'}</p><span className="im-sticker" aria-hidden="true">✿</span>{heading}<div className="im-polaroid">{photo}<p>{wedding.quote || names}</p></div><span className="im-save-ticket">{thanks ? 'THANK YOU' : compact ? 'SAVE THE DATE' : 'YOU ARE INVITED'}</span>{meta}</div>
            : <div className="im-hero-card"><p className="im-eyebrow">{thanks ? 'With gratitude' : compact ? 'Save the date' : 'Together with our families'}</p><Ornament kind={design.kind}/>{heading}{meta}{design.kind === 'manor' && <><p className="im-chapter-number" aria-hidden="true">I</p>{portrait && <div className="im-manor-portrait">{photo}</div>}</>}</div>}
      </header>
      {!thanks && <>
        {design.kind === 'passport' && <div className="im-boarding-pass"><span className="im-eyebrow">BOARDING PASS · ONE WAY TO FOREVER</span><strong>{names}</strong><div><span>DESTINATION<br/><b>{wedding.venue_name || 'To be announced'}</b></span><span>DEPARTURE<br/><b>{date || 'To be announced'}</b></span></div><span className="im-barcode" aria-hidden="true"/></div>}
        <div className="im-body">
          <DetailsSection wedding={details} id="details"/>
          <CountdownTimer wedding={details} weddingDate={wedding.wedding_date} weddingTime={wedding.wedding_time} brideName={wedding.bride_name} groomName={wedding.groom_name} venueName={wedding.venue_name} venueAddress={wedding.venue_address} template="classic" motifColor={motif} id="countdown"/>
          {!compact && <TimelineSection wedding={details} timeline={wedding.program_timeline || ''} id="timeline"/>}
          {!compact && <GiftSection wedding={details} id="gift"/>}
        </div>
      </>}
      <div className="im-chapters"><InvitationContentSections wedding={details} gallery={photos} designId={design.id} separateGiftAndGuestBook compactMode={compact}/></div>
      {!thanks && !compact && <section className="im-reply" id="rsvp"><Ornament kind={design.kind}/><p className="im-eyebrow">Your presence means everything</p><h2 className={title.className} style={title.style}>Kindly reply</h2>{wedding.rsvp_deadline && <p>Please reply by {formatWeddingDate(wedding.rsvp_deadline)}</p>}
        {isExpired ? <p>Replies for this invitation are closed.</p> : <>{preview && <p>Sample invitation · replies are not sent.</p>}<RSVPForm weddingId={wedding.id} wedding={preview ? { ...details, rsvp_search_guest_list: false } : details}/></>}
      </section>}
      {!thanks && !compact && <div className="im-guestbook"><GuestBook weddingId={wedding.id} wedding={details}/></div>}
      {notes['invitation wording'] && compact && <p className="im-save-message">{copy.subtitle}</p>}
      <WeddingFooter wedding={details}/>
    </main>}
    {isOpen && wedding.background_music_enabled && safeMusic && <><audio ref={music} src={safeMusic} loop preload="none"/><button className="im-music" type="button" aria-pressed={musicPlaying} aria-label={musicPlaying ? 'Pause music' : 'Play music'} onClick={() => {
      if (musicPlaying) { music.current?.pause(); setMusicPlaying(false); }
      else void music.current?.play().then(() => { setMusicPlaying(true); setMusicError(''); }).catch(() => setMusicError('Music is unavailable. Please try again.'));
    }}>{musicPlaying ? 'Ⅱ' : '♫'}</button>{musicError && <p role="status" className="im-music-error">{musicError}</p>}</>}
  </div>;
}
