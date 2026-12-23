import Image from 'next/image';
import { useEffect, useId, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Flower2, Heart, Leaf, Sparkles, Star, Aperture, Waves, Gem, Sun, Flower, Zap, Diamond, MessageCircle, Send, Bookmark, Ellipsis } from 'lucide-react';
import { defaultWallDesign, wallPrompts, type WallDesign, type WallLayout, type WallWebsite } from '@/lib/photo-wall';
import { qrLabels, type ScreenDisplay } from '@/lib/reception-screen';
import WeddingFontProvider from '@/components/WeddingFontProvider';
import styles from './wall.module.css';

type Props = {
    title: string;
    images: string[];
    design?: WallDesign;
    hearts?: number;
    featured?: boolean;
    paused?: boolean;
    invite?: string;
    screen?: ScreenDisplay | null;
    thumbnail?: boolean;
    venue?: boolean;
    website?: WallWebsite | null;
    arrival?: string;
    onImageError?: (src: string) => void;
};

const motifs = {
    rose: Heart, garden: Leaf, pearl: Flower2, midnight: Star, film: Aperture, pop: Sparkles,
    coast: Waves, neon: Zap, lilac: Flower, deco: Gem, editorial: Diamond, sunset: Sun, website: Heart,
};
const groupSizes = { spotlight: 1, cinema: 1, scrapbook: 3, heart: 5, arch: 1, grid: 4, duet: 2, cover: 1 };
const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeMotion(notify: () => void) {
    const query = window.matchMedia(motionQuery);
    query.addEventListener('change', notify);
    return () => query.removeEventListener('change', notify);
}
const prefersReducedMotion = () => window.matchMedia(motionQuery).matches;
const serverMotion = () => true;
const tiles = [
    '.xx...xx.',
    'xxxx.xxxx',
    'xxxxxxxxx',
    'xxxxxxxxx',
    '.xxxxxxx.',
    '..xxxxx..',
    '...xxx...',
    '....x....',
];

// Reference each authorized image once, even when it fills several tiles.
function HeartMosaic({ images, onImageError }: Pick<Props, 'images' | 'onImageError'>) {
    const id = useId().replace(/[^a-z0-9]/gi, '');
    return (
        <svg viewBox="0 0 90 80" className={styles.mosaic} aria-label="Heart mosaic of guest photos" role="img">
            <defs>
                {images.map((src, i) => <image id={`tile-${id}-${i}`} key={src} href={src}
                    width="9.65" height="9.65" preserveAspectRatio="xMidYMid slice" onError={() => onImageError?.(src)} />)}
            </defs>
            {tiles.map((row, y) => [...row].map((cell, x) => cell === 'x' &&
                <use key={x} x={x * 10} y={y * 10} href={`#tile-${id}-${(x + y * 3 + Math.floor(y / 2)) % images.length}`}
                    style={{ animationDelay: `${(x + y) * 40}ms` }} />))}
        </svg>
    );
}

type PaperProps = { title: string; frame: WallDesign['frame'] };
function PhotoPaper({ frame, title, children }: PaperProps & { children: ReactNode }) {
    if (frame === 'original') return children;
    return (
        <div className={styles.paper} data-paper={frame}>
            {frame === 'social' && (
                <div className={styles.account} aria-hidden>
                    <span><Heart /></span><strong>{title}</strong><Ellipsis />
                </div>
            )}
            <div className={styles.paperImage}>{children}</div>
            {frame === 'social' && (
                <div className={styles.actions} aria-hidden>
                    <Heart /><MessageCircle /><Send /><Bookmark />
                </div>
            )}
        </div>
    );
}

type GroupProps = Pick<Props, 'images' | 'onImageError' | 'featured'> & PaperProps & { layout: WallLayout };

function PhotoGroup({ layout, images, offset, featured, onImageError, frame, title, flowing }: GroupProps & { offset: number; flowing?: boolean }) {
    // Moving mosaics share a smaller set per card to limit venue downloads.
    const size = Math.min(groupSizes[layout], images.length, flowing ? 3 : 5);
    const slides = Array.from({ length: size }, (_, i) => images[(offset + i + images.length) % images.length]);
    if (layout === 'heart') return (
        <PhotoPaper frame={frame} title={title}>
            <HeartMosaic images={slides} onImageError={onImageError} />
        </PhotoPaper>
    );
    return (
        <div className={styles.picture} data-count={size}>
            {slides.map((src, i) => (
                <div className={styles.print} key={src} data-place={i}>
                    <PhotoPaper frame={frame} title={title}>
                        <Image src={src} alt={featured ? 'Couple’s chosen photo' : 'Guest photo on the reception screen'}
                            fill unoptimized loading="eager" referrerPolicy="no-referrer" className="object-contain" onError={() => onImageError?.(src)} />
                    </PhotoPaper>
                </div>
            ))}
        </div>
    );
}

// Four staggered cards loop on the compositor. Only swap a card's photos when
// it wraps offscreen. A long queue never mounts the entire album at once.
const slots = [-1, 0, 1, 2];
function MovingCard({ slot, seconds, lane, flowing, ...group }: GroupProps & {
    slot: number; seconds: number; lane: number; flowing: boolean;
}) {
    const [offset, setOffset] = useState(slot);
    const src = group.images[(offset + group.images.length) % group.images.length];
    return (
        <div className={styles.movingCard} style={{
            animationDuration: `${seconds * slots.length}s`,
            animationDelay: `${(slot - 2 - lane * 0.48) * seconds}s`,
        }} onAnimationIteration={event => {
            if (event.currentTarget === event.target) setOffset(value => value + slots.length);
        }}>
            {flowing && group.layout !== 'heart' ? (
                <div className={styles.flowPrint}>
                    <PhotoPaper frame={group.frame} title={group.title}>
                        <Image key={src} src={src} alt="Guest photo on the reception screen" fill unoptimized loading="eager"
                            className="object-cover" referrerPolicy="no-referrer" onError={() => group.onImageError?.(src)} />
                    </PhotoPaper>
                </div>
            ) : <PhotoGroup {...group} offset={offset} flowing={flowing} />}
        </div>
    );
}

function PhotoSequence({ design, thumbnail, venue, ...group }: GroupProps & Pick<Props, 'thumbnail' | 'venue'> & { design: WallDesign }) {
    const reduce = useSyncExternalStore(subscribeMotion, prefersReducedMotion, serverMotion);
    const [offset, setOffset] = useState(0);
    const rotate = group.images.length > 1 && !group.featured && !thumbnail;
    const motion = design.motion || 'fade';
    const scrolling = rotate && !reduce && motion !== 'fade';
    const timed = rotate && !scrolling && (!reduce || venue);
    useEffect(() => {
        if (!timed) return;
        const timer = window.setInterval(() => setOffset(value => value + 1), design.seconds * 1000);
        return () => window.clearInterval(timer);
    }, [timed, design.seconds]);
    if (!scrolling) return <PhotoGroup {...group} offset={offset} />;
    // Keep small collections on one path. For larger ones, split the queue so
    // the same photo never travels in both lanes at the same time.
    const lanes = design.continuous && group.images.length >= 4
        ? [group.images.filter((_, i) => i % 2 === 0), group.images.filter((_, i) => i % 2 === 1)]
        : [group.images];
    return (
        <div className={styles.track} key={`${motion}-${design.continuous ? 'flow' : design.seconds}`}
            data-scroll={motion} data-flow={design.continuous ? lanes.length : undefined}>
            {lanes.map((images, lane) => (
                <div className={styles.lane} key={lane}>
                    {slots.map(slot => <MovingCard key={slot} {...group} slot={slot} lane={lane} images={images}
                        flowing={design.continuous} seconds={design.continuous ? (lane ? 5 : 6.5) : design.seconds} />)}
                </div>
            ))}
        </div>
    );
}

function NewPhoto({ src, onImageError, title, frame }: PaperProps & { src: string; onImageError?: Props['onImageError'] }) {
    const [loaded, setLoaded] = useState(false);
    const [finished, setFinished] = useState(false);
    useEffect(() => {
        const timer = window.setTimeout(() => setFinished(true), loaded ? 4000 : 8000);
        return () => window.clearTimeout(timer);
    }, [loaded]);
    if (finished) return null;
    return (
        <div className={styles.arrival} data-ready={loaded}>
            <div>
                <PhotoPaper frame={frame} title={title}>
                    <Image fill unoptimized loading="eager" referrerPolicy="no-referrer" src={src} alt="Newest guest photo"
                        className="object-contain" onLoad={() => setLoaded(true)} onError={() => onImageError?.(src)} />
                </PhotoPaper>
                <p>Just added</p>
            </div>
        </div>
    );
}

export function ReceptionTimer({ seconds, endsAt, className }: Pick<ScreenDisplay, 'seconds' | 'endsAt'> & { className?: string }) {
    const [now, setNow] = useState(() => Date.now());
    const remaining = endsAt ? Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 1000)) : seconds;
    const running = Boolean(endsAt && remaining);
    useEffect(() => {
        if (!running) return;
        const interval = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(interval);
    }, [running]);
    return <span className={className} role="timer">
        {remaining ? `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}` : 'Time’s up!'}
    </span>;
}

function ReceptionSlide({ title, screen, website }: { title: string; screen: ScreenDisplay; website?: WallWebsite | null }) {
    const [index, setIndex] = useState(0);
    const rotating = screen.wishes.length > 1;
    useEffect(() => {
        if (!rotating) return;
        const interval = window.setInterval(() => setIndex(value => value + 1), 8000);
        return () => window.clearInterval(interval);
    }, [rotating]);

    const wish = screen.wishes.length ? screen.wishes[index % screen.wishes.length] : undefined;
    const message = wish ? '“' + wish.message.replace(/\s+/g, ' ').trim() + '”' : screen.message;
    const url = screen.path && typeof window !== 'undefined' ? window.location.origin + screen.path : null;
    const heading = <h2 style={website ? { fontFamily: website.titleFont } : undefined}>{screen.title}</h2>;
    return (
        <div className={styles.event} data-qr={!!url} data-kind={screen.kind}>
            <div className={styles.eventCopy} data-long={screen.title.length > 30}>
                <div className={styles.flourish} aria-hidden="true"><Heart /></div>
                <p className={styles.eventCouple}>{title}</p>
                {website ? <WeddingFontProvider fontStyle={website.font}>{heading}</WeddingFontProvider> : heading}
                {message && <div className={styles.eventMessage} key={message} data-long={message.length > 115 || message.split('\n').length > 3}>{message}</div>}
                {wish && <p className={styles.eventBy}>— {wish.guest_name}</p>}
                {screen.seconds > 0 && <ReceptionTimer className={styles.eventClock} seconds={screen.seconds} endsAt={screen.endsAt} />}
                {!url && screen.qr !== 'none' && <p className={styles.eventBy}>QR code unavailable</p>}
            </div>
            {url && <div className={styles.eventQr}>
                <QRCodeSVG value={url} size={640} marginSize={4} level="M" role="img" aria-label={qrLabels[screen.qr] + ' QR code'} />
                <span>{screen.path === '/live-photo-wall' ? 'Demo QR · Open rehearsal' : qrLabels[screen.qr]}</span>
            </div>}
        </div>
    );
}

export default function WallFrame({ title, images, design = defaultWallDesign, hearts = 0, featured, paused, onImageError, invite, screen, thumbnail, venue, website, arrival }: Props) {
    const qr = !paused && invite;
    const card = !paused && !qr && screen;
    const visible = images.length > 0 && !paused && !qr && !card;
    const winner = featured && visible;
    const pairedLayout = design.layout === 'duet' || design.layout === 'grid';
    const layout = !visible || winner || (pairedLayout && images.length < 2) ? 'spotlight' : design.layout;
    const challenge = !paused && !winner && wallPrompts[design.prompt];
    const Icon = winner ? Sparkles : motifs[design.theme];
    const match = design.theme === 'website' && website;
    const frame = design.frame || 'original';
    const palette = match ? {
        '--paper': match.paper, '--ink': match.ink, '--motif': match.motif,
        '--gold': match.accent, '--caption': match.ink,
        '--ornament': match.ornament ? `url("${match.ornament}")` : 'none',
    } as CSSProperties : undefined;
    const heading = paused ? 'Thank you for being here' : qr ? 'Join the photo wall' : winner ? 'Couple’s pick'
        : challenge ? 'Photo challenge' : !visible ? 'Welcome to our wedding'
            : layout === 'heart' ? 'Made with love' : 'Through your eyes';
    const caption = paused ? 'With love' : qr ? challenge || 'Share a photo or send a heart' : winner ? 'Our favorite moment' : challenge
        || (visible ? 'Our wedding day' : 'Share a photo using your table card');
    return (
        <div className={styles.frame} style={palette} data-theme-wall={design.theme} data-layout={layout}
            data-frame={frame} data-thumbnail={thumbnail} aria-label={thumbnail ? undefined : 'Reception screen'}>
            {card ? <ReceptionSlide key={card.kind + card.endsAt} title={title} screen={card} website={match || null} /> :
            <div className={visible || qr ? styles.show : styles.wait}>
                <div className={styles.lettering}>
                    <div className={styles.flourish} aria-hidden="true"><Icon /></div>
                    <p>{heading}</p>
                    {match ? <WeddingFontProvider fontStyle={match.font}>
                        <h2 style={{ fontFamily: match.titleFont }} className={title.length > 38 ? styles.long : ''}>{title}</h2>
                    </WeddingFontProvider> : <h2 className={title.length > 38 ? styles.long : ''}>{title}</h2>}
                    <span>{caption}</span>
                </div>
                {qr && (
                    <div className={styles.invite}>
                        <QRCodeSVG value={qr} size={600} marginSize={4} level="M" role="img" aria-label="Guest photo upload QR code" />
                        Scan to join
                    </div>
                )}
                {visible && <PhotoSequence layout={layout} title={title} frame={frame} images={images} design={design} featured={featured}
                    thumbnail={thumbnail} venue={venue} onImageError={onImageError} />}
                {visible && !featured && arrival && images.includes(arrival) && (
                    <NewPhoto key={arrival} src={arrival} title={title} frame={frame} onImageError={onImageError} />
                )}
            </div>}
                {hearts > 0 && !paused && (
                    <div className={styles.applause} aria-label={`${hearts} ${hearts === 1 ? 'heart' : 'hearts'}`}>
                        <Heart className="fill-current" /> {hearts}
                        <div key={hearts} aria-hidden>{[0, 1, 2, 3, 4].map(i => <Heart key={i} style={{ animationDelay: `${i * 110}ms` }} />)}</div>
                    </div>
                )}
        </div>
    );
}
