'use client';

import { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Blend, ChevronLeft, ChevronRight, Columns2, GalleryVerticalEnd, Grid2X2, Heart, Images, Infinity as InfinityIcon, Instagram, Maximize, PanelLeft, Proportions, Square, SquareDashed, Sticker } from 'lucide-react';
import { defaultWallDesign, wallFrames, wallLayouts, wallMotions, wallPresets, wallPrompts, wallSpeeds, wallThemes, type WallDesign, type WallFrameStyle, type WallLayout, type WallMotion, type WallPrompt, type WallWebsite } from '@/lib/photo-wall';
import WallFrame from '@/app/live-photo-wall/WallFrame';

const icons = { spotlight: PanelLeft, cinema: Proportions, scrapbook: Images, heart: Heart,
    duet: Columns2, grid: Grid2X2, cover: Maximize, arch: GalleryVerticalEnd };
const motionIcons = { fade: Blend, left: ArrowLeft, right: ArrowRight, up: ArrowUp, down: ArrowDown };
const frameIcons = { original: SquareDashed, social: Instagram, instant: Square, taped: Sticker };
const option = 'flex min-h-11 items-center justify-center gap-2 rounded-xl border px-2 py-2 text-xs font-bold transition hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-primary disabled:cursor-wait';
const legend = 'mb-2 text-xs font-bold uppercase tracking-widest text-text-secondary';

type StudioProps = {
    design: WallDesign;
    onChange: (next: WallDesign) => void;
    disabled?: boolean;
};

const photos = ['reception', 'meadow', 'city', 'heritage'].map(key => `/templates/canva-pages/previews/couple-${key}.webp`);
const pageSize = 6;
const pageCount = Math.ceil(wallPresets.length / pageSize);

export function ScreenDesigns({ design, onChange, disabled }: StudioProps) {
    const [page, setPage] = useState(0);
    return (
        <section aria-label="Screen designs" className="min-w-0">
            <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-widest text-text-secondary">Screen designs</h2>
                <div className="flex items-center gap-1">
                    <button type="button" aria-label="Previous designs" className="grid size-11 place-items-center rounded-full hover:bg-primary/10"
                        onClick={() => setPage((page + pageCount - 1) % pageCount)}><ChevronLeft size={17} /></button>
                    <span className="text-xs tabular-nums text-text-secondary" aria-live="polite">{page + 1} / {pageCount}</span>
                    <button type="button" aria-label="More designs" className="grid size-11 place-items-center rounded-full hover:bg-primary/10"
                        onClick={() => setPage((page + 1) % pageCount)}><ChevronRight size={17} /></button>
                </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
                {wallPresets.slice(page * pageSize, (page + 1) * pageSize).map(({ name, ...preset }, index) => (
                    <button type="button" key={name} aria-label={name} disabled={disabled}
                        aria-pressed={design.theme === preset.theme && design.layout === preset.layout && design.motion === preset.motion}
                        onClick={() => onChange({ ...design, ...preset, continuous: design.continuous && preset.motion !== 'fade' })}
                        className="group min-w-0 rounded-xl border border-border bg-white p-1 text-xs font-semibold transition hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary/5 aria-pressed:ring-1 aria-pressed:ring-primary">
                        <div className="pointer-events-none aspect-video w-full overflow-hidden rounded-lg" aria-hidden>
                            <WallFrame thumbnail title="Mia & Nico" design={{ ...defaultWallDesign, ...preset }}
                                images={[...photos.slice(index % photos.length), ...photos.slice(0, index % photos.length)]} />
                        </div>
                        <span className="mt-1 block pb-0.5 text-[11px] sm:text-xs">{name}</span>
                    </button>
                ))}
            </div>
        </section>
    );
}

export default function WallStudio({ design, onChange, disabled = false, website, sample }: StudioProps & {
    website: WallWebsite | null; sample?: boolean;
}) {
    return (
        <div className="min-w-0 space-y-4">
            {website && (
                <button type="button" disabled={disabled} aria-pressed={design.theme === 'website'}
                    onClick={() => onChange({ ...design, theme: 'website' })}
                    className={`${option} w-full justify-start border-border p-3 text-left`}>
                    <span className="flex shrink-0 -space-x-2" aria-hidden>
                        {[website.motif, website.paper, website.ink].map((color, i) => (
                            <span key={i} className="size-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: color }} />
                        ))}
                    </span>
                    <span className="min-w-0">
                        <span className="block text-sm">{sample ? 'Try a sample website design' : 'Match wedding website'}</span>
                        <span className="mt-0.5 block truncate font-medium text-text-secondary">{website.name} · {website.font}</span>
                    </span>
                </button>
            )}
            <fieldset disabled={disabled}>
                <legend className={legend}>Slide animation</legend>
                <div className="grid grid-cols-5 gap-1.5">
                    {(Object.keys(wallMotions) as WallMotion[]).map(motion => {
                        const Icon = motionIcons[motion];
                        return (
                            <button type="button" key={motion} aria-label={wallMotions[motion]}
                                aria-pressed={motion === design.motion} onClick={() => onChange({ ...design, motion, continuous: design.continuous && motion !== 'fade' })}
                                className={`${option} min-w-0 flex-col gap-1 border-border px-0! text-[11px] sm:text-xs`}>
                                <Icon size={18} aria-hidden /><span className="capitalize">{motion}</span>
                            </button>
                        );
                    })}
                </div>
            </fieldset>
            <fieldset disabled={disabled}>
                <legend className={legend}>Slide duration</legend>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-[repeat(3,minmax(0,1fr))_minmax(7rem,1.8fr)]">
                    {wallSpeeds.map(seconds => <button key={seconds} type="button" className={`${option} border-border px-0! whitespace-nowrap`}
                        aria-pressed={!design.continuous && seconds === design.seconds}
                        onClick={() => onChange({ ...design, seconds, continuous: false })}>{seconds} sec</button>)}
                    <button type="button" className={`${option} col-span-3 gap-1 border-border px-1 sm:col-span-1`} aria-pressed={design.continuous}
                        onClick={() => onChange({ ...design, motion: design.motion === 'fade' ? 'left' : design.motion, continuous: true })}>
                        <InfinityIcon size={16} aria-hidden /> Continuous
                    </button>
                </div>
                <p className="mt-2 text-xs leading-5 text-text-secondary" aria-live="polite">
                    {design.continuous
                        ? `Mixed-size photos flow ${design.motion} with no stops. Add at least two photos.`
                        : design.motion === 'fade' ? 'Show one slide at a time.' : `${wallMotions[design.motion]} one slide every ${design.seconds} seconds.`}
                    <span className="hidden motion-reduce:block">Reduced motion is on for this preview.</span>
                </p>
            </fieldset>
            <fieldset disabled={disabled}>
                <legend className={legend}>Photo frame</legend>
                <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(wallFrames) as WallFrameStyle[]).map(frame => {
                        const Icon = frameIcons[frame];
                        return (
                            <button type="button" key={frame} className={`${option} border-border`}
                                aria-pressed={frame === design.frame} onClick={() => onChange({ ...design, frame })}>
                                <Icon className="shrink-0" size={16} /> {wallFrames[frame]}
                            </button>
                        );
                    })}
                </div>
            </fieldset>
            <fieldset disabled={disabled}>
                <legend className={legend}>Layout</legend>
                <div className="grid grid-cols-2 gap-2">
                    {(Object.keys(wallLayouts) as WallLayout[]).map(layout => {
                        const Icon = icons[layout];
                        return (
                            <button type="button" key={layout} className={`${option} border-border`}
                                aria-pressed={layout === design.layout} onClick={() => onChange({ ...design, layout })}>
                                <Icon className="shrink-0" size={16} /> {wallLayouts[layout]}
                            </button>
                        );
                    })}
                </div>
            </fieldset>
            <fieldset disabled={disabled}>
                <legend className={legend}>Style</legend>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {(Object.keys(wallThemes) as (keyof typeof wallThemes)[]).map(theme => {
                        const { name, colors } = wallThemes[theme];
                        return (
                            <button type="button" key={theme} aria-pressed={theme === design.theme}
                                onClick={() => onChange({ ...design, theme })} className={`${option} flex-col gap-1 border-border`}>
                                <span aria-hidden className="h-4 w-full rounded-md border border-black/5" style={{
                                    background: `linear-gradient(115deg, ${colors[0]} 65%, ${colors[1]} 65%)`,
                                }} />
                                {name}
                            </button>
                        );
                    })}
                </div>
            </fieldset>
            <label className="block">
                <span className={legend}>Photo challenge</span>
                <select value={design.prompt} disabled={disabled} className="mt-2 block min-h-11 w-full rounded-xl border border-border bg-white px-2 text-sm font-medium"
                    onChange={e => onChange({ ...design, prompt: e.target.value as WallPrompt })}>
                    {Object.entries(wallPrompts).map(([id, prompt]) => <option key={id} value={id}>{prompt || 'No challenge'}</option>)}
                </select>
            </label>
        </div>
    );
}
