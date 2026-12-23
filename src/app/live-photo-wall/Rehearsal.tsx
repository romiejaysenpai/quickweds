'use client';

import Image from 'next/image';
import { Check, Heart, ImagePlus, Pause, Play, RotateCcw, Star } from 'lucide-react';
import { useState } from 'react';
import WallStudio, { ScreenDesigns } from '@/components/photo-wall/WallStudio';
import SwipePhoto from '@/components/photo-wall/SwipePhoto';
import ReceptionStudio, { demoScreen } from '@/components/photo-wall/ReceptionStudio';
import { screenPreset, type ScreenDisplay } from '@/lib/reception-screen';
import { defaultWallDesign, type WallDesign, type WallWebsite } from '@/lib/photo-wall';
import WallFrame from './WallFrame';

const samples = [
    ['reception', 'Laughing together'],
    ['city', 'An evening in the city'],
    ['meadow', 'A quiet moment by the sea'],
    ['heritage', 'A wedding portrait'],
];
const photoUrl = (key: string) => `/templates/canva-pages/previews/couple-${key}.webp`;
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:border-primary disabled:cursor-not-allowed disabled:opacity-50';
const primary = `${button} bg-foreground text-white`;

export default function Rehearsal({ website }: { website: WallWebsite | null }) {
    const [studio, setStudio] = useState(true);
    const [screen, setScreen] = useState<ScreenDisplay | null>(null);
    const [design, setDesign] = useState<WallDesign>({ ...defaultWallDesign, layout: 'scrapbook', motion: 'left', continuous: true });
    const [hearts, setHearts] = useState(0);
    const [offset, setOffset] = useState(0);
    const [arrival, setArrival] = useState<string>();
    const [photo, setPhoto] = useState('reception');
    const [allowed, setAllowed] = useState(false);
    const [stage, setStage] = useState<'guest' | 'gallery' | 'review' | 'live' | 'pick' | 'removed'>('guest');
    const [paused, setPaused] = useState(false);
    const visible = stage === 'live' || stage === 'pick';
    function sendSample() {
        if (stage === 'guest') setStage(allowed ? 'review' : 'gallery');
    }
    function advance() {
        const next = (offset + 1) % samples.length;
        setOffset(next);
        setArrival(photoUrl(samples[next][0]));
    }
    const reel = samples.map((_, i) => photoUrl(samples[(offset + i) % samples.length][0]));
    const next = {
        guest: 'Choose a sample and send it as a guest.',
        gallery: 'Gallery only. The host cannot show this photo on screen.',
        review: 'Gallery approved. The host can now choose to show this photo.',
        live: 'On screen. Try featuring this photo or pausing the wall.',
        pick: 'The couple’s pick is on screen.',
        removed: 'Removed from the screen. The gallery copy stays saved.',
    }[stage];

    return (
        <section className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(360px,1fr)]">
            <div className="contents lg:sticky lg:top-4 lg:block lg:min-w-0 lg:self-start">
            <div className="sticky top-0 z-10 min-w-0 self-start bg-[#FFF8F9] pb-2 lg:static">
                <div className="aspect-video w-full max-h-[36dvh] overflow-hidden rounded-2xl shadow-xl shadow-primary/10 lg:max-h-none">
                    <WallFrame design={design} website={website} hearts={hearts} screen={screen} images={studio ? reel : visible ? [photoUrl(photo)] : []}
                        arrival={arrival}
                        featured={!studio && stage === 'pick'} title="Mia & Nico" paused={paused} />
                </div>
                <div className="mt-3 flex flex-wrap justify-center gap-2 max-sm:gap-1 max-sm:[&_button]:gap-1 max-sm:[&_button]:px-1.5 max-sm:[&_button]:text-xs">
                    <button className={button} disabled={paused} onClick={() => setHearts(value => value + 1)}><Heart size={16} className="fill-primary text-primary" /> Send a heart</button>
                    {(studio || screen) && <>
                        <button className={button} onClick={() => { setArrival(undefined); setPaused(!paused); }}>{paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Resume' : 'Pause'}</button>
                        {screen ? <button className={button} onClick={() => { setScreen(null); setStudio(true); setPaused(false); }}>Back to photos</button>
                            : <button className={button} disabled={paused} onClick={advance}><ImagePlus size={15} /> New photo</button>}
                    </>}
                </div>
                {!studio && !screen && <p role="status" className="mt-3 text-center text-sm font-semibold text-text-secondary">{paused ? 'Screen paused. Guest uploads stay open.' : next}</p>}
            </div>
            {studio && !screen && <div className="min-w-0 rounded-3xl border border-primary/15 bg-white px-4 pb-4 pt-2 shadow-lg shadow-primary/5 lg:mt-3">
                <ScreenDesigns design={design} onChange={setDesign} />
            </div>}
            </div>
            <div className="min-w-0 space-y-4 self-start rounded-3xl border border-primary/15 bg-white p-4 shadow-xl shadow-primary/10 sm:p-6">
                <div className="grid grid-cols-3 gap-1 rounded-2xl bg-neutral p-1 [&_button]:px-1 max-sm:[&_button]:text-xs">
                    <button aria-pressed={studio && !screen} className={studio && !screen ? primary : button} onClick={() => { setScreen(null); setStudio(true); setPaused(false); setArrival(undefined); }}>Try styles</button>
                    <button aria-pressed={!!screen} className={screen ? primary : button} onClick={() => { if (!screen) setScreen(demoScreen(screenPreset('welcome'))); setPaused(false); setArrival(undefined); }}>Reception screens</button>
                    <button aria-pressed={!studio && !screen} className={!studio && !screen ? primary : button} onClick={() => { setScreen(null); setStudio(false); setPaused(false); setArrival(undefined); }}>Guest &amp; host</button>
                </div>
                {screen ? <ReceptionStudio title="Mia & Nico" onPreview={setScreen} onShow={draft => { setScreen(demoScreen(draft, true)); setPaused(false); }} /> :
                studio ? <WallStudio design={design} onChange={setDesign} website={website} sample /> : <>
                <div className="flex items-center justify-between gap-3">
                    <h2 className="font-serif text-xl font-bold">Guest phone</h2>
                    <button className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#99525c]" onClick={() => {
                        setStage('guest'); setHearts(0); setPhoto('reception'); setPaused(false); setAllowed(false);
                    }}><RotateCcw size={15} /> Reset</button>
                </div>
                <div className="grid grid-cols-4 gap-3">
                    {samples.map(([key, name]) => (
                        <button key={key} disabled={stage !== 'guest'} aria-pressed={photo === key} aria-label={name}
                            className={`relative aspect-square overflow-hidden rounded-xl ${key === photo ? 'ring-2 ring-primary ring-offset-2' : 'opacity-70'}`}
                            onClick={() => { if (key !== photo) setAllowed(false); setPhoto(key); }}>
                            <Image unoptimized fill src={photoUrl(key)} alt="" className="object-cover" />
                            {key === photo && <span className="absolute bottom-1.5 right-1.5 rounded-full bg-white p-1"><Check size={14} /></span>}
                        </button>
                    ))}
                </div>
                <label className="flex items-start gap-2 text-sm leading-5">
                    <input className="mt-0.5 size-4 shrink-0 accent-primary" type="checkbox" checked={allowed}
                        disabled={stage !== 'guest'} onChange={e => setAllowed(e.target.checked)} />
                    Also allow this photo on the reception screen.
                </label>
                {stage === 'guest' && (
                    <SwipePhoto key={`${photo}-${allowed}`} onSend={sendSample}>
                        <div className="relative h-40 overflow-hidden rounded-xl bg-neutral">
                            <Image unoptimized fill src={photoUrl(photo)} alt="Selected sample photo" className="object-cover" draggable={false} />
                        </div>
                    </SwipePhoto>
                )}
                <button className={`${primary} w-full`} disabled={stage !== 'guest'} onClick={sendSample}>
                    {stage === 'guest' ? 'Send sample' : 'Sample sent'}
                </button>
                <div className="space-y-3 border-t border-border pt-4">
                    <h2 className="font-serif text-xl font-bold">Host phone</h2>
                    <p className="text-sm leading-5 text-text-secondary">This sample has gallery approval. Only guests who opt in can have their photos shown.</p>
                    <div className="flex flex-wrap gap-2">
                        {visible ? (
                            <button className={primary} disabled={paused} onClick={() => { setArrival(undefined); setStage(stage === 'pick' ? 'live' : 'pick'); }}>
                                <Star size={15} /> {stage === 'pick' ? 'Return to slideshow' : 'Feature photo'}
                            </button>
                        ) : (
                            <button className={primary} disabled={stage !== 'review' || paused} onClick={() => { setArrival(photoUrl(photo)); setStage('live'); }}>Show on screen</button>
                        )}
                        <button className={button} onClick={() => { setArrival(undefined); setPaused(!paused); }}>
                            {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Resume wall' : 'Pause wall'}
                        </button>
                        {visible && <button className={button} onClick={() => setStage('removed')}>Remove from wall</button>}
                    </div>
                </div>
                </>}
                <p className="text-xs leading-5 text-text-secondary">Sample photos only. Nothing is uploaded or saved.</p>
            </div>
        </section>
    );
}
