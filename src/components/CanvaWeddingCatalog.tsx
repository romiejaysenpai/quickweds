'use client';

import Link from 'next/link';
import UseTemplateButton from '@/components/UseTemplateButton';
import { useState } from 'react';
import { CANVA_WEDDING_DESIGNS, type CanvaWeddingDesign } from '@/lib/canva-wedding-designs';
import { catalogWeddingDesigns } from '@/lib/featured-wedding-designs';

type FilterId = 'all' | 'botanical' | 'luxury' | 'destination' | 'editorial';

const FILTERS: { id: FilterId; label: string }[] = [
    { id: 'all', label: 'All designs' },
    { id: 'botanical', label: 'Botanical & Floral' },
    { id: 'luxury', label: 'Luxury & Evening' },
    { id: 'destination', label: 'Destination & Coastal' },
    { id: 'editorial', label: 'Editorial & Classic' },
];

function categoryForDesign(design: CanvaWeddingDesign): Exclude<FilterId, 'all'> {
    if (['garden', 'botanical-arch', 'romantic', 'wildflower', 'sakura', 'rustic'].includes(design.templateId)) {
        return 'botanical';
    }
    if (['luxury', 'celestial'].includes(design.templateId)) {
        return 'luxury';
    }
    if (['elopement', 'tropical', 'riviera', 'pearl-coastal', 'coastal-vow'].includes(design.templateId)) {
        return 'destination';
    }
    return 'editorial';
}

const WITHOUT_ENVELOPE = new Set([
  'secret-garden-postcards', 'retro-checkered',
    'sofia-sand', 'beach', 'sofia-gold',
    'pearls-and-pears', 'tropical-aloha', 'italian-burgundy', 'garden-green-botanical',
    'beige-editorial-neutral', 'colorful-bloom-summer', 'western-desert-romance', 'lavender-sage-floral',
]);

export default function CanvaWeddingCatalog() {
    const [activeFilter, setActiveFilter] = useState<FilterId>('all');
    const visibleDesigns = activeFilter === 'all'
        ? catalogWeddingDesigns
        : catalogWeddingDesigns.filter(design => categoryForDesign(design) === activeFilter);

    return <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20">
        <Link href="/templates" className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">All template collections</Link>
        <div className="mt-5 flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl sm:text-5xl">Canva-style Wedding Pages</h1>
            <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-bold text-primary">
                Free to build &amp; preview · Pro to publish
            </span>
        </div>
        <p className="mt-5 max-w-3xl text-base leading-7 text-text-secondary">Layered stationery, illustrated envelopes, floral artwork and travel keepsakes. Explore {CANVA_WEDDING_DESIGNS.length} designs, then personalise your names, photos, wedding details and RSVP in QuickWeds.</p>

        <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Filter Canva-style wedding designs">
            {FILTERS.map(filter => {
                const count = filter.id === 'all'
                    ? CANVA_WEDDING_DESIGNS.length
                    : CANVA_WEDDING_DESIGNS.filter(design => categoryForDesign(design) === filter.id).length;
                const selected = activeFilter === filter.id;
                return (
                    <button
                        key={filter.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveFilter(filter.id)}
                        className={`min-h-10 rounded-full border px-4 py-2 text-xs font-medium tracking-wide transition-colors ${selected ? 'border-primary bg-primary text-white' : 'border-border bg-white text-text-secondary hover:border-primary/40 hover:text-text-primary'}`}
                    >
                        {filter.label} ({count})
                    </button>
                );
            })}
        </div>

        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{visibleDesigns.map(design => {
            const invitationHref = design.id === 'sofia-sand' ? '/preview/sofia-sand' : `/preview/canva/${design.id}#invitation`;
            const hasEnvelope = !WITHOUT_ENVELOPE.has(design.id);
            return <article key={design.id} className="overflow-hidden rounded-2xl border border-border bg-white">
                <Link href={invitationHref} aria-label={`Preview ${design.name}`} className="group block">
                    <div className="aspect-[4/5] overflow-hidden" style={{ backgroundColor: design.paper }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={design.preview} alt={`${design.name} invitation design`} loading="lazy" className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.025]" />
                    </div>
                </Link>
                <div className="p-4">
                    <h2 className="font-serif text-lg">{design.name}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                        <Link href={invitationHref} className="font-medium hover:text-text-primary">Preview invitation →</Link>
                        {hasEnvelope && <Link href={`/preview/canva/${design.id}#envelope`} className="underline underline-offset-4 hover:text-text-primary">Envelope</Link>}
                    </div>
                    <div className="mt-3"><UseTemplateButton templateId={design.templateId} style={design.id} /></div>
                </div>
            </article>;
        })}</div>
        <Link href="/builder" className="mt-10 inline-flex min-h-12 items-center rounded-xl bg-primary px-6 font-semibold text-white">Create your wedding pages</Link>
    </main>;
}
