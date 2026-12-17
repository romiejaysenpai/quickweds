'use client';

import { createElement, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { TemplateProps } from '@/types/wedding';
import { getImmersiveInvitation } from '@/lib/immersive-invitations';
import { getInvitationCouplePhoto, invitationInitials, invitationNotes } from '@/lib/invitation-content';
import { getWeddingVenues } from '@/lib/wedding-venues';
import { parseDressCodeValue } from '@/lib/dress-code';
import { toSafeHttpUrl } from '@/lib/url-safety';
import { getWeddingFontVariables } from './TemplateRenderer';
import { getSectionTitleStyle } from '@/lib/theme-engine';
import RSVPForm from '../RSVPForm';
import SafeWeddingImage from '../wedding/SafeWeddingImage';
import InvitationContentSections from './InvitationContentSections';
import PostWeddingMemories from '../wedding/PostWeddingMemories';
import GuestBook from '../wedding/GuestBook';
import { buildSmartCalendarLinks } from '../wedding/SmartCalendar';
import GiftSection from '../wedding/GiftSection';
import { formatWeddingDate, parseTimelineItems, useCountdown } from './shared';
import './SourceCinematicInvitation.css';

type SourceNode = string | { tag: string; attrs: Record<string, string>; style: Record<string, string>; children: SourceNode[] };
type Document = { folder: string; tree: SourceNode[]; translations: Record<string, { keys: Record<string, string>; ids: Record<string, string> }>; media: Record<string, string>; source: string; defaults: { languages: string[]; media: Record<string, string>; scenes?: { image?: string; video?: string }[]; photos?: { src: string }[] } };
const documentCache = new Map<string, Document>();
const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const has = (node: SourceNode, id: string): boolean => typeof node !== 'string' && (node.attrs.id === id || node.children.some(child => has(child, id)));

/** A literal local capture of each original presentation with safe React slots for saved wedding data. */
export default function SourceCinematicInvitation({ wedding, gallery, isExpired }: TemplateProps) {
  const design = getImmersiveInvitation(wedding.template_style)!;
  const slug = design.slug;
  const [doc, setDoc] = useState<Document | undefined>(() => documentCache.get(slug));
  const [failed, setFailed] = useState(false);
  const [cssReady, setCssReady] = useState(false);
  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState(false);
  const [language, setLanguage] = useState('en');
  const [active, setActive] = useState(0);
  const [chapterLabels, setChapterLabels] = useState<string[]>([]);
  const [unlocked, setUnlocked] = useState(false);
  const [pageTurn, setPageTurn] = useState(0);
  const [albumPage, setAlbumPage] = useState(0);
  const [wishOpen, setWishOpen] = useState(false);
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [lightbox, setLightbox] = useState<string>();
  const root = useRef<HTMLDivElement>(null);
  const music = useRef<HTMLAudioElement>(null);
  const openTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const { timeLeft } = useCountdown(wedding.wedding_date, wedding.wedding_time);
  const thanks = Boolean(wedding.is_thank_you_mode);
  const compact = Boolean(wedding.is_save_the_date);
  const preview = wedding.id === 'preview';
  const open = opened || thanks;
  const names = `${wedding.bride_name} & ${wedding.groom_name}`;
  const initials = invitationInitials(wedding).join(' · ');
  const portrait = getInvitationCouplePhoto(wedding, gallery);
  const photos = thanks && wedding.show_photos_in_thank_you_mode === false ? [] : [...new Set([portrait, ...gallery].filter((src): src is string => Boolean(src)))];
  const bookPhotos = thanks && wedding.show_photos_in_thank_you_mode === false ? [] : [...new Set(gallery.length ? gallery : portrait ? [portrait] : [])];
  const bookLeafTotal = bookPhotos.length + 2;
  const notes = invitationNotes(wedding);
  const venues = getWeddingVenues(wedding).available;
  const primaryVenue = venues[0];
  const date = wedding.wedding_date ? formatWeddingDate(wedding.wedding_date) : '';
  const city = [primaryVenue?.name, primaryVenue?.address].filter(Boolean).join(' · ');
  const deadline = wedding.rsvp_deadline ? `Please reply by ${formatWeddingDate(wedding.rsvp_deadline)}` : '';
  const timeline = (wedding.program_timeline || '').split('\n').filter(line=>line.trim()).flatMap(line=>{ const match=line.match(/^(.*?)\s[-–—]\s(.+)$/); return match ? [{time:match[1].trim(),event:match[2].trim()}] : parseTimelineItems(line); }).map(row => ({ ...row, parts: row.event.split('|').map(cell => cell.trim()) }));
  const attire = parseDressCodeValue(wedding.dress_code, wedding.motif_color);
  const title = getSectionTitleStyle(wedding);
  const safeMusic = toSafeHttpUrl(wedding.background_music_url);
  const sourceBase = doc?.source || '';
  const localMedia = (value?: string) => value && doc?.media[new URL(value, sourceBase).href];
  const sourceFilm = localMedia(doc?.defaults.media.heroVideo);
  const sourcePoster = localMedia(doc?.defaults.media.heroPoster);
  const isManor = doc?.folder === 'lumiere';
  const isBook = doc?.folder === 'castle';
  const dark = doc?.folder === 'royal' || isManor || isBook;
  const calendar = buildSmartCalendarLinks(wedding);
  const userMotif = wedding.motif_color || design.accent;
  const customized = userMotif.toLowerCase() !== design.accent.toLowerCase();
  const fontChanged = wedding.font_style !== design.fontStyle;
  const font = getWeddingFontVariables(wedding.font_style);
  const theme = { ...wedding, template: dark ? 'midnight' : 'classic', background_style: dark ? '' : 'paper' };

  useEffect(() => {
    setFailed(false);
    let disposed = false;
    const controller = new AbortController();
    if (documentCache.has(slug)) setDoc(documentCache.get(slug));
    else fetch(`/templates/cinematic/source/${slug}.json`, { signal: controller.signal }).then(response => {
      if (!response.ok) throw Error('The invitation presentation could not be loaded.');
      return response.json();
    }).then((data: Document) => { if (!disposed) { documentCache.set(slug, data); setDoc(data); } }).catch(error => { if (error.name !== 'AbortError') { console.error('Invitation presentation load failed', slug); setFailed(true); } });
    return () => { disposed = true; controller.abort(); };
  }, [slug]);
  useEffect(() => {
    const href = `/templates/cinematic/source/${slug}.css`;
    let link = window.document.querySelector<HTMLLinkElement>(`link[data-qw-source-css="${slug}"]`);
    if (!link) { link = window.document.createElement('link'); link.rel = 'stylesheet'; link.href = href; link.dataset.qwSourceCss = slug; window.document.head.appendChild(link); }
    const ready = () => setCssReady(true);
    const failure = () => setFailed(true);
    link.addEventListener('load', ready); link.addEventListener('error', failure);
    if (link.sheet) ready();
    return () => { link.removeEventListener('load', ready); link.removeEventListener('error', failure); };
  }, [slug]);
  useEffect(() => () => { if (openTimer.current) clearTimeout(openTimer.current); }, []);
  useEffect(() => {
    if (!open || !doc || !root.current) return;
    const container = root.current.querySelector('.chambers');
    setChapterLabels([...root.current.querySelectorAll<HTMLElement>('.chamber')].map(section => section.dataset.rail || 'Chapter'));
    const blocks = root.current.querySelectorAll<HTMLElement>('.chamber,.reveal,.fade-in,[data-kinetic],.block');
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in', 'on', 'visible');
        const section = entry.target as HTMLElement;
        if (section.dataset.stage) setStage(Number(section.dataset.stage));
        if (container) setActive([...container.querySelectorAll('.chamber')].indexOf(section));
      });
    }, { root: container, threshold: .12 });
    blocks.forEach(block => observer.observe(block));
    const first = root.current.querySelector('.chamber'); first?.classList.add('in');
    return () => observer.disconnect();
  }, [open, doc, wedding, gallery]);
  useEffect(() => {
    if (!open || !root.current) return;
    const videos = root.current.querySelectorAll<HTMLVideoElement>('video');
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      const video = entry.target as HTMLVideoElement;
      if (entry.isIntersecting && !preference.matches && !document.hidden) void video.play().catch(() => {});
      else video.pause();
    }));
    videos.forEach(video => observer.observe(video));
    return () => { observer.disconnect(); videos.forEach(video => video.pause()); };
  }, [open, doc, stage]);
  const reveal = () => {
    if (open || opening) return;
    setOpening(true);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    openTimer.current = setTimeout(() => { setOpened(true); setOpening(false); root.current?.querySelector<HTMLElement>('.chambers,.split,.invite,.hero')?.focus({ preventScroll: true }); }, reduced ? 0 : isBook ? 12000 : doc?.folder === 'jardin' ? 4400 : 900);
  };
  const toggleMusic = () => {
    if (playing) { music.current?.pause(); setPlaying(false); }
    else void music.current?.play().then(() => { setPlaying(true); setMusicError(''); }).catch(() => setMusicError('Music is unavailable. Please try again.'));
  };
  const languageButtons = (className: string) => doc?.defaults.languages.map(code => <button key={code} type="button" className={`${className} ${language === code ? 'active' : ''}`} aria-pressed={language === code} onClick={() => setLanguage(code)}>{className === '' ? code.toUpperCase() : ({ en: 'English', fr: 'Français', es: 'Español', it: 'Italiano' }[code] || code)}</button>);
  const translated = doc?.translations[language] || doc?.translations.en;
  const vars: CSSProperties & Record<`--${string}`, string | undefined> = {
    '--source-accent': userMotif,
    '--qw-paper': dark ? 'transparent' : design.paper,
    '--qw-content-ink': dark ? '#f3e9d6' : '#302c26',
    '--source-intro-image': `url("${portrait || '/templates/cinematic/immersive/candlelight-passage.webp'}")`,
    ...(fontChanged ? { '--serif': font['--font-serif'], '--sans': font['--font-sans'], '--script': font['--font-serif'] } : {}),
    ...(customized ? { '--gold': userMotif, '--gold-bright': `color-mix(in srgb,${userMotif} 45%,white)`, '--gold-dim': `color-mix(in srgb,${userMotif} 32%,transparent)`, '--sage': userMotif, '--green': userMotif, '--ink-green': userMotif, '--gold-deep': userMotif, '--sepia': userMotif, '--blue': userMotif, '--btn': userMotif } : {}),
  };
  if (wedding.section_title_font_style === 'romantic-script') vars['--script'] = 'var(--font-script)';
  const formTheme = { ...theme, template: 'classic', background_style: 'paper' };
  const form = <div className="qw-native-reply">{isExpired ? <p>Replies for this invitation are closed.</p> : <>{preview && <p>Sample invitation · replies are not sent.</p>}<RSVPForm weddingId={wedding.id} wedding={preview ? { ...formTheme, rsvp_search_guest_list: false } : formTheme}/></>}</div>;
  const supplementary = <div className="qw-native-supplement"><InvitationContentSections wedding={theme} gallery={photos} designId={design.id} separateGiftAndGuestBook completeAttire completeGiftNote compactMode={compact}/></div>;
  const bindings: Record<string, ReactNode> = {
    envMono: initials, envMonogram: initials, envNames: names, envDate: date, introMono: initials, stageMono: initials,
    introNames: names, heroNames: names, name1: wedding.bride_name, name2: wedding.groom_name,
    rvN1: wedding.bride_name, rvN2: wedding.groom_name, rvDate: date, rvCity: city,
    heroDate: date, heroCity: city, storyText: <>{wedding.story}{wedding.quote && <><br/><em>{wedding.quote}</em></>}</>,
    introText: notes['invitation wording'] || wedding.story || wedding.quote || '', hashtag: wedding.hashtag || '', storySign: `— ${names}`,
    venueName: primaryVenue?.name || '', venueAddr: primaryVenue?.address || '', venueNote: notes['venue note'] || '',
    dressTitle: 'Dress code', giftsTitle: 'Gifts', rsvpDeadline: deadline, decreeMono: `— ${initials} —`, stationeryMono: `— ${initials} —`,
    names, dateLine: date, dateLong: date, timeLine: wedding.wedding_time || '', weekday: '', venue: primaryVenue?.name || '', city: primaryVenue?.address || '', note: notes['invitation wording'] || '', mono: initials, footDate: [date,city].filter(Boolean).join(' · '), dressCode: wedding.dress_code?.split('||')[0] || '', giftNote: notes['gift note'] || '', contactLine: wedding.contact_person || '', rsvpBy: deadline, rsvpSeats: '',
    stampMono: initials, stampYear: wedding.wedding_date?.slice(0, 4) || '', archCaption: notes['venue note'] || '',
    countSentence: <><strong>{timeLeft.days}</strong> days until we say I do</>, cdDays: timeLeft.days, cdHours: String(timeLeft.hours).padStart(2, '0'), cdMins: String(timeLeft.minutes).padStart(2, '0'), cdSecs: String(timeLeft.seconds).padStart(2, '0'),
    cdLine: `${timeLeft.hours} hours · ${timeLeft.minutes} minutes · ${timeLeft.seconds} seconds`,
    menuSub: [date, city].filter(Boolean).join(' · '),
  };
  const extraVenues = (all = false) => (all ? venues : venues.slice(1)).map(venue => <article key={venue.role} className="qw-source-additional-venue" data-wedding-venue={venue.role}><p className="label ch-label eyebrow">{venue.label}</p><h2 className="venue-name">{venue.name}</h2><p className="venue-addr">{venue.address}</p>{venue.time && <p>{venue.time}</p>}{venue.photos.map((src,index) => <SafeWeddingImage key={index} src={src} alt={venue.name || venue.label}/>)}{venue.directions && <a className="btn-line" href={venue.directions} target="_blank" rel="noopener noreferrer">Directions ↗</a>}</article>);
  const schedule = () => timeline.map((row, index) => isBook ? <li className="prog-item" key={index}><span className="prog-time">{row.time}</span><span className="prog-dot" aria-hidden="true">✨</span><span className="prog-body"><b>{row.parts[0]}</b><em>{row.parts.slice(1).join(' · ')}</em></span></li> : doc?.folder === 'royal' ? <div className="prog-row" key={index}><div className="prog-num">{roman[index] || index + 1}</div><div><div className="prog-name">{row.parts[0]}</div><div className="prog-detail">{row.parts.slice(1).join(' · ')}</div></div><div className="prog-when">{row.time}</div></div>
    : doc?.folder === 'jardin' ? <div className="menu-row row-visible" key={index}><p className="menu-time">{row.time}</p><p className="menu-name"><span className="mn">{row.parts[0]}</span></p><p className="menu-detail">{row.parts.slice(1).join(' · ')}</p></div>
      : isManor ? <div className="sched-row" key={index}><div className="sched-time">{row.time}</div><div className="sched-name">{row.parts[0]}</div><div className="sched-detail">{row.parts.slice(1).join(' · ')}</div></div>
        : <div className="chapter fade-in in visible" key={index}><p className="ch-numeral">{roman[index] || index + 1}</p><h3 className="ch-name">{row.parts[0]}</h3><p className="ch-when">{row.time}</p><p className="ch-detail">{row.parts.slice(1).join(' · ')}</p></div>);

  const turnPage = () => { setPageTurn(1); setUnlocked(true); };
  let albumImage = 0;
  let albumLeaf = 0;
  function render(node: SourceNode, key: string, sourceStage?: number): ReactNode {
    if (typeof node === 'string') return isBook && /Hannah|Jack/.test(node) ? '' : node;
    if (['script','style','iframe','object','embed','base','link','meta','foreignobject'].includes(node.tag.toLowerCase())) return null;
    const { attrs } = node;
    const id = attrs.id || '';
    const classes = (attrs.class || '').split(/\s+/);
    const isSection = node.tag === 'section' || node.tag === 'header';
    const isFooter = node.tag === 'footer' || classes.includes('foot-block') || attrs['data-rail'] === 'Farewell';
    if (isBook && (['boot','sheet','moreCue','toast','scratchCanvas','ageBadge','voiceSect','voiceSlot','wishMic','wishSteps','wishDone','wishMsg','wishCaption','blowBtn','vAudio','rsvpThanks','pollSect','wallSect'].includes(id) || classes.includes('reveal-cta') || classes.includes('greet') || classes.includes('opening-greet') || classes.includes('greet-line') || classes.includes('wish-card') || classes.includes('ww') || classes.some(name=>name.startsWith('ww-')&&!['ww-view','ww-cards'].includes(name)) || attrs['data-t']==='wishMicNote')) return null;
    if (['bgMusic','lightbox','adminPanel','revealPetals'].includes(id)) return null;
    if (id === 'reveal' && !(opening && doc?.folder === 'jardin')) return null;
    if (id === 'curtains') return <div key={key} className={`curtains ${open || opening ? 'part' : ''} ${open ? 'gone' : ''}`} aria-hidden="true">{node.children.map((child, index) => render(child, `${key}-${index}`))}</div>;
    if (isSection && thanks && !isFooter) return null;
    if (isSection && compact && (id === 'rsvp' || has(node, 'dressText') || has(node, 'storyText') || has(node, 'progList') || has(node, 'sched') || has(node, 'menuRows') || has(node, 'chapters') || classes.includes('sc-title'))) return null;
    if (isSection && !thanks && (has(node, 'progList') || has(node, 'sched') || has(node, 'menuRows') || has(node, 'chapters')) && !timeline.length) return null;
    if (isSection && has(node, 'storyText') && !wedding.story?.trim() && !wedding.quote?.trim()) return null;
    if (isSection && has(node, 'venueName') && !venues.length) return null;
    if ((id === 'gate' || id === 'intro') && thanks) return null;
    if (classes.includes('float-controls') || classes.includes('controls')) return <div key={key} className={attrs.class}>{safeMusic && wedding.background_music_enabled && <button type="button" className={isManor ? 'ctrl-btn' : 'float-btn'} aria-label={playing ? 'Pause music' : 'Play music'} aria-pressed={playing} onClick={toggleMusic}>{playing ? 'Ⅱ' : '♪'}</button>}{!isManor && doc && doc.defaults.languages.length > 1 && <button type="button" className="float-btn" aria-label="Change interface language" onClick={() => setLanguage(doc.defaults.languages[(doc.defaults.languages.indexOf(language) + 1) % doc.defaults.languages.length])}>{language.toUpperCase()}</button>}</div>;
    if (id === 'langPills' || id === 'gateLangs' || id === 'langBar') return <nav key={key} className={attrs.class || (id === 'langBar' ? 'lang-bar' : 'gate-langs')} aria-label="Interface language">{languageButtons(id === 'langBar' ? '' : doc?.folder === 'jardin' ? 'gate-lang-pill' : 'lang-pill')}</nav>;
    if (id === 'rail') {
      return open && <nav className="rail" aria-label="Chapters" key={key}>{chapterLabels.map((label, index) => <button key={index} type="button" className={`rail-dot ${index === active ? 'active' : ''}`} aria-label={label} data-label={label} onClick={() => root.current?.querySelectorAll('.chamber')[index]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}/>)}</nav>;
    }
    if (classes.includes('footer-brand') || classes.includes('foot-brand')) return wedding.hide_quickweds_branding ? null : <p key={key} className={attrs.class}>Made with <a href="https://www.quickweds.site" target="_blank" rel="noopener noreferrer">QuickWeds</a></p>;
    if (id === 'rsvpForm') return <div key={key} className={`${attrs.class} qw-native-form-frame`}><p className="decree-mono">{initials}</p>{form}</div>;
    if (isBook && id === 'portrait') return <SafeWeddingImage key={key} id={id} src={portrait} alt={names} style={node.style as CSSProperties}/>;
    if (isBook && id === 'albumSect' && !photos.length) return null;
    if (isBook && node.tag === 'img' && attrs['data-original-src']?.includes('/demo/album/')) { const index = albumImage++; return <SafeWeddingImage key={key} src={bookPhotos[index % Math.max(bookPhotos.length,1)]} alt={`Our memory ${index+1}`} style={node.style as CSSProperties}/>; }
    if (isBook && node.tag === 'form' && id !== 'rsvpForm') return null;
    if (isBook && id === 'musicBtn') return safeMusic && wedding.background_music_enabled ? <button key={key} className={`music-btn on ${playing ? 'playing' : ''}`} type="button" aria-label={playing ? 'Pause music' : 'Play music'} aria-pressed={playing} onClick={toggleMusic}>♪</button> : null;
    if (isBook && id === 'replayBtn') return <button key={key} className="music-btn replay-btn on" type="button" aria-label="Replay invitation" onClick={() => { setOpened(false); setOpening(false); setUnlocked(false); setPageTurn(0); setAlbumPage(0); }}>↻</button>;
    if (isBook && id === 'rsvpPill') return open && unlocked && !thanks && !compact ? <button key={key} className="rsvp-pill tiny" type="button" onClick={() => root.current?.querySelector('#rsvp')?.scrollIntoView({behavior:'smooth'})}>RSVP</button> : null;
    if (isBook && id === 'giftBtn') return null;
    if (isBook && id === 'giftNote') return <div key={key} className="gift-note" data-invitation-field={notes['gift note'] ? 'gift note' : undefined}>{notes['gift note']}<GiftSection id="gift" wedding={theme}/></div>;
    if (isBook && id === 'dressCode' && !wedding.dress_code?.trim().startsWith('{')) return <p key={key} className="dress">{wedding.dress_code?.split('||')[0] || ''}</p>;
    if (isBook && id === 'dressCode') return <div key={key} className="dress">{(['sponsors','guests','bridesmaids','groomsmen'] as const).filter(group=>attire[group]).map(group=><div key={group} data-invitation-attire={group}><p>{attire[group]?.attire}</p>{attire[group]?.notes&&<p>{attire[group]?.notes}</p>}</div>)}</div>;
    if (isBook && id === 'swatches') return <div key={key} className="swatches">{[...new Set(Object.values(attire).flatMap(group=>group?.colors||[]))].map(colour=><span key={colour} style={{background:colour}} aria-label={colour}/>)}</div>;
    if (isBook && id === 'infoCards') return null;
    if (isBook && id === 'faqBox') return null;
    if (isBook && ['waBtn','callBtn'].includes(id)) return null;
    if (isBook && id === 'mapBtn') return primaryVenue?.directions ? <a key={key} className="link-btn" href={primaryVenue.directions} target="_blank" rel="noopener noreferrer">Open location</a> : null;
    if (isBook && id === 'calBtn') return calendar ? <a key={key} className="link-btn" href={calendar.google} target="_blank" rel="noopener noreferrer">Add to calendar</a> : null;
    if (isBook && id === 'shareBtn') return <button key={key} type="button" className="link-btn" onClick={() => { const url=window.location.href; if(navigator.share) void navigator.share({title:names,url}).catch(()=>{}); else void navigator.clipboard?.writeText(url).then(()=>setMusicError('Invitation link copied.')).catch(()=>setMusicError('Please copy the invitation link from your browser.')); }}>Share invitation</button>;
    if (isBook && classes.includes('legal-link')) return wedding.hide_quickweds_branding ? null : <p key={key} className="legal-link"><a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy</a> · <a href="https://www.quickweds.site">QuickWeds</a></p>;
    if (isBook && id === 'photosSect') return null;
    if (id === 'photosSect') return photos.length ? <section key={key} className="sect photos-sect fade-in in"><p className="label">Our moments</p><div className="photos-scroll">{photos.map((src, index) => <button key={index} className="photo-card" style={{opacity:1}} type="button" aria-label={`Open photo ${index + 1}`} onClick={() => setLightbox(src)}><SafeWeddingImage src={src} alt={`Our memory ${index + 1}`}/></button>)}</div><p className="scroll-hint">scroll ›</p></section> : null;
    if (['progList','sched','menuRows','chapters'].includes(id)) return <div key={key} id={id} className={attrs.class}>{schedule()}{doc?.folder === 'jardin' && !preview && extraVenues(true)}</div>;
    if (['ribbon1','ribbon2','ribbon3'].includes(id)) return <div className="ribbon-track" key={key}>{Array.from({ length: 12 }, (_, index) => <span key={index}><span>{names}</span><span className="rb-sep">✦</span><span>{date}</span><span className="rb-sep">✦</span><span>{city}</span><span className="rb-sep">✦</span></span>)}</div>;
    if (id === 'dressText' && !wedding.dress_code?.trim().startsWith('{')) return <p key={key} id={id}>{wedding.dress_code?.split('||')[0] || ''}</p>;
    if (id === 'dressText') return <div id={id} key={key} className="qw-source-attire">{(['sponsors','guests','bridesmaids','groomsmen'] as const).filter(group => attire[group]).map(group => <div key={group} data-invitation-attire={group}>{Object.keys(attire).length > 1 && <h4>{{ sponsors:'Principal sponsors',guests:'Guests',bridesmaids:'Bridesmaids',groomsmen:'Groomsmen' }[group]}</h4>}<p>{attire[group]?.attire}</p>{attire[group]?.notes && <p>{attire[group]?.notes}</p>}<div className="qw-source-swatches" aria-label={`${group} colours`}>{[...new Set([...(attire[group]?.colors || []), attire[group]?.color, attire[group]?.dressColor, attire[group]?.suitColor].filter((colour): colour is string => Boolean(colour)))].map(colour => <span key={colour} aria-label={colour} style={{ background: colour }}/>)}</div></div>)}</div>;
    if (id === 'giftsText') return <div id={id} key={key}>{notes['gift note'] && <p data-invitation-field="gift note">{notes['gift note']}</p>}<GiftSection id="gift" wedding={theme}/></div>;
    if (id === 'venueMap') return primaryVenue?.directions ? <a key={key} className={attrs.class} href={primaryVenue.directions} target="_blank" rel="noopener noreferrer">Directions ↗</a> : null;
    if (id === 'venueImg') return primaryVenue?.photos[0] ? <SafeWeddingImage key={key} id={id} src={primaryVenue.photos[0]} alt={primaryVenue.name || 'Our venue'} /> : null;
    if (classes.includes('venue-frame') && !primaryVenue?.photos.length) return null;
    if (classes.includes('sc-eyebrow') || classes.includes('sc-title') || classes.includes('sc-text')) {
      if (preview) return createElement(node.tag, { key, className: attrs.class }, node.children.map((child, index) => render(child, `${key}-${index}`)));
      const moments = (notes['story moments'] || '').split('\n').map(line => line.split('|').map(cell => cell.trim()));
      const moment = moments[(sourceStage || 1) - 1];
      return createElement(node.tag, { key, className: attrs.class }, classes.includes('sc-eyebrow') ? moment?.[0] || `Chapter ${roman[(sourceStage || 1) - 1]}` : classes.includes('sc-title') ? moment?.[1] || ['Our story','Side by side','Together, always'][(sourceStage || 1) - 1] : moment?.[2] || wedding.story?.split('\n')[(sourceStage || 1) - 1] || ((sourceStage || 1) === 3 ? wedding.quote : ''));
    }
    if (node.tag === 'video' || (node.tag === 'img' && (id.startsWith('stageImg') || classes.includes('bm-img')))) {
      const number = sourceStage ?? Number(attrs['data-v'] || 0);
      const sample = preview ? attrs.src : undefined;
      const originalPoster = preview ? attrs.poster : undefined;
      const src = isManor ? photos[Math.max(0, number - 1) % Math.max(1, photos.length)] || portrait : undefined;
      const poster = src || (isManor ? '/templates/cinematic/immersive/candlelight-passage.webp' : sourcePoster);
      const film = isManor && !preview ? undefined : sample && /\.mp4/.test(sample) ? sample : sourceFilm;
      if (isBook && id === 'film') return opening ? <video key={key} className="film" id="film" src={sourceFilm} poster={sourcePoster} autoPlay muted playsInline onEnded={()=>{if(openTimer.current)clearTimeout(openTimer.current);setOpened(true);setOpening(false);}}/> : null;
      const nodeProps = { key, className: attrs.class, id: id || undefined, style: node.style as CSSProperties };
      return film ? <video {...nodeProps} src={film} poster={originalPoster || poster} muted loop playsInline preload="none"/> : <SafeWeddingImage {...nodeProps} src={poster} alt=""/>;
    }
    const props: Record<string, unknown> = { key, style: { ...node.style } };
    for (const [name, value] of Object.entries(attrs)) {
      if (name === 'data-original-src') continue;
      if (/^on|^(?:srcdoc|action|formaction)$/i.test(name)) continue;
      if (name === 'src' && !value) continue;
      const attribute = ({ class:'className', tabindex:'tabIndex', viewbox:'viewBox', 'stroke-width':'strokeWidth', 'stroke-linecap':'strokeLinecap', 'stroke-linejoin':'strokeLinejoin', 'fill-rule':'fillRule', 'clip-rule':'clipRule', for:'htmlFor', autoplay:'autoPlay', playsinline:'playsInline', crossorigin:'crossOrigin' } as Record<string,string>)[name] || name;
      if (name === 'href') { if (value.startsWith('#')) props.href = value; else { const safe = toSafeHttpUrl(value); if (safe) props.href = safe; } }
      else if(isBook&&name==='aria-label')props[attribute]=value.replace(/Isabelle\s*&\s*Adrian/g,names).replace(/Dear Hannah & Jack[^·]*/, 'Open invitation');
      else props[attribute] = ['hidden','muted','loop','autoplay','playsinline'].includes(name) ? true : value;
    }
    const propsStyle = props.style as CSSProperties;
    if (isBook) {
      if (id === 'opening') { props.hidden=open;props['data-cinematic-open']='';props.className=`opening ready ${opening?'tapped filming':''} ${open?'gone':''}`;props['aria-label']='Open invitation';props.onClick=reveal;props.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();reveal();}}; }
      if(id==='invite'){props.className=`invite ${open?'show':''}`;props['aria-hidden']=!open;}
      if(id==='hero')props.className='hero go';
      if(id==='details')props.hidden=!(unlocked||thanks);
      if(id==='portraitBox'){props.className=`sketch paged ${unlocked?'turned unveiled':''}`;(propsStyle as CSSProperties & Record<string,string>)['--turn']=String(pageTurn);}
      if(classes.includes('step'))props.className=`${attrs.class?.replace(/\bon\b/g,'')} ${unlocked?'on':''}`;
      if(id==='scratchHint'||id==='swipe')props.className=`${id==='scratchHint'?'scratch-hint':'swipe'} ${unlocked?'off':''}`;
      if(id==='skipBtn'){props.hidden=unlocked;props['data-source-turn-page']='';props.type='button';props.onClick=turnPage;}
      if(classes.includes('leaf')){props['data-source-turn-page']='';props.onClick=turnPage;props.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();turnPage();}};props.onPointerDown=(event:React.PointerEvent<HTMLElement>)=>{drag.current={x:event.clientX,width:event.currentTarget.clientWidth};event.currentTarget.setPointerCapture(event.pointerId);};props.onPointerMove=(event:React.PointerEvent)=>{if(drag.current)setPageTurn(Math.max(0,Math.min(1,(drag.current.x-event.clientX)/drag.current.width)));};props.onPointerUp=()=>{if(pageTurn>.25)turnPage();else setPageTurn(0);drag.current=null;};}
      if(['progSect','extrasSect','dressBox','giftNote','infoSect','contactBox'].includes(id))props.hidden=false;
      if(classes.includes('bk-leaf')){const index=albumLeaf++;props.className=`${attrs.class} ${index>=Math.max(0,bookLeafTotal-albumPage)?'turned':''}`;}
      if(classes.includes('bk')||classes.includes('bk-pic')){props.onClick=(event:React.MouseEvent)=>{event.stopPropagation();setAlbumPage(value=>(value+1)%(bookLeafTotal+1));};props.onKeyDown=(event:React.KeyboardEvent)=>{if(event.key==='Enter'||event.key==='ArrowRight')setAlbumPage(value=>(value+1)%(bookLeafTotal+1));if(event.key==='ArrowLeft')setAlbumPage(value=>(value+bookLeafTotal)%(bookLeafTotal+1));};}
      if(id==='albumPrev'||id==='albumNext'){props.type='button';props.onClick=()=>setAlbumPage(value=>(value+(id==='albumPrev'?bookLeafTotal:1))%(bookLeafTotal+1));}
      if(id==='wishSect')props.hidden=thanks||compact;
      if(id==='tapBtn'){props.onClick=()=>setWishOpen(value=>!value);props.type='button';}
    }
    let sourceChildren = node.children;
    if (isBook && node.children.some(child => typeof child !== 'string' && (child.attrs.class || '').split(/\s+/).includes('bk-leaf'))) {
      const leaves = node.children.filter((child): child is Exclude<SourceNode,string> => typeof child !== 'string' && (child.attrs.class || '').split(/\s+/).includes('bk-leaf'));
      const photoLeaves = leaves.filter(leaf => JSON.stringify(leaf).includes('bk-pic'));
      const endLeaves = leaves.filter(leaf => !photoLeaves.includes(leaf));
      sourceChildren = [...node.children.filter(child => !leaves.includes(child as Exclude<SourceNode,string>)), ...bookPhotos.map((_,index) => { const original = photoLeaves[index % Math.max(1,photoLeaves.length)]; return { ...original, style: { ...original.style, zIndex: String(index+7) } }; }), ...endLeaves.map((leaf,index) => ({...leaf,style:{...leaf.style,zIndex:String(bookPhotos.length+7+index)}}))];
    }
    let children: ReactNode = sourceChildren.map((child, index) => render(child, `${key}-${index}`, Number(attrs['data-stage'] ?? attrs['data-layer'] ?? sourceStage ?? 0)));
    if (id in bindings) children = bindings[id];
    else if (attrs['data-i18n']) children = translated?.keys[attrs['data-i18n']] || children;
    else if (id && node.children.every(child => typeof child === 'string') && translated?.ids[id] !== undefined) children = translated.ids[id];
    if(isBook&&['bk-cn','bk-tn'].some(className=>classes.includes(className)))children=names;
    if(isBook&&['bk-cd','bk-td'].some(className=>classes.includes(className)))children=date;
    if(isBook&&classes.includes('bk-tp'))children=city;
    if(isBook&&node.tag==='figcaption'&&!preview)children=notes['photo captions']?.split('\n')[Math.max(0,albumImage-1)] || `Our memory ${Math.max(1,albumImage)}`;
    if(isBook&&id==='albumCount')children=`${Math.min(albumPage+1,bookPhotos.length)} / ${bookPhotos.length}`;
    if(isBook&&id==='wishSect'&&wishOpen)children=<>{children}<GuestBook weddingId={wedding.id} wedding={theme}/></>;
    if (id === 'envSeal') children = <><span className="seal-mono">{initials}</span><span className="seal-ring">· · · · · ·</span></>;
    if (id === 'waxSeal' && doc?.folder === 'celeste') children = initials;
    if (id === 'envelope') { props.className = `${attrs.class} ${open || opening ? 'open' : ''}`; props['data-cinematic-open'] = ''; props.onClick = reveal; props.onKeyDown = (event: React.KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); reveal(); } }; }
    if (id === 'intro') { props.className = `${attrs.class} ${open ? 'open' : ''}`; propsStyle.backgroundImage = 'radial-gradient(120% 85% at 50% 32%,rgba(193,154,91,.2),transparent 58%),linear-gradient(180deg,rgba(24,17,10,.55),rgba(20,14,8,.74) 55%,rgba(16,11,6,.92)),var(--source-intro-image)'; props.onClick = reveal; }
    if (id === 'introEnter') { props['data-cinematic-open'] = ''; props.type = 'button'; props.onClick = reveal; }
    if (id === 'gate') props.className = `${attrs.class} ${open || opening ? 'opening' : ''}`;
    if (id === 'reveal') { props.className = 'reveal active'; props['aria-hidden'] = false; }
    if (id === 'revealStage') props.className = 'reveal-stage go';
    if (id === 'revealSkip') { props.onClick = () => { if (openTimer.current) clearTimeout(openTimer.current); setOpened(true); setOpening(false); }; props.type = 'button'; }
    if (classes.includes('stage-layer')) props.className = `stage-layer ${Number(attrs['data-layer']) === stage ? 'active' : ''}`;
    if (id === 'chambers') props.tabIndex = -1;
    if (node.tag === 'h1' || classes.includes('hero-names') || classes.includes('intro-names')) { props.className = `${props.className || ''} ${title.className}`; if (title.style?.backgroundImage) { Object.assign(propsStyle, title.style); propsStyle.color = 'transparent'; } const selectedFont = ({ 'editorial-serif': 'var(--font-bodoni)', 'romantic-script': 'var(--font-script)', 'modern-sans': 'var(--font-modern)' } as Record<string,string>)[wedding.section_title_font_style || '']; if (selectedFont) propsStyle.fontFamily = selectedFont; }
    if (isBook && isSection && classes.includes('where') && venues.length > 1) return createElement(node.tag, props, children, extraVenues());
    if (isSection && has(node, 'venueName') && venues.length > 1) return createElement(node.tag, props, children, extraVenues());
    if (isSection && id === 'rsvp') {
      if (compact || thanks) return null;
      return <div key={key} className="qw-native-rsvp-and-extra">{supplementary}{createElement(node.tag, props, children)}</div>;
    }
    if (isFooter) return <div key={key}>{!thanks && !compact && <details className="qw-native-wishes"><summary>Leave a wish for the couple</summary><GuestBook weddingId={wedding.id} wedding={theme}/></details>}{thanks && <PostWeddingMemories wedding={theme}/>}<div data-wedding-footer>{createElement(node.tag, props, children)}</div></div>;
    if (['img','input','br','hr','source','wbr','meta','link'].includes(node.tag)) return createElement(node.tag, props);
    return createElement(node.tag, props, children);
  }

  return <>
    {failed ? <div role="alert">This invitation could not be loaded. Please reload the page.</div> : !doc || !cssReady ? <div className="p-8 text-center">Preparing your invitation…</div> : <div ref={root} className={`qw-source ${open ? 'invite-open entered' : 'locked'} ${dark ? 'qw-source-dark' : ''}`} data-source={doc.folder} data-cinematic-invitation={slug} data-cinematic-phase={open ? 'open' : 'closed'} style={vars} onSubmitCapture={preview ? event => { event.preventDefault(); event.stopPropagation(); } : undefined}>
      {doc.tree.map((node, index) => render(node, String(index)))}
      {compact && supplementary}
      {open && safeMusic && wedding.background_music_enabled && <audio ref={music} src={safeMusic} loop preload="none"/>}
      {musicError && <p role="status">{musicError}</p>}
      {lightbox && <div className="qw-source-lightbox" role="dialog" aria-modal="true" aria-label="Wedding photograph"><button type="button" onClick={() => setLightbox(undefined)}>Close photograph</button><SafeWeddingImage src={lightbox} alt="Our memory"/></div>}
    </div>}
  </>;
}
