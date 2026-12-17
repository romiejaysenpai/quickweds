'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import UseTemplateButton from '@/components/UseTemplateButton';
import { CINEMATIC_INVITATIONS } from '@/lib/cinematic-invitations';

export default function CinematicInvitationCatalog() {
  const [format, setFormat] = useState('all');
  const designs = CINEMATIC_INVITATIONS.filter(design => format === 'all' || (format === 'invitation' ? !design.format || design.format === 'invitation' : format === 'stationery' ? design.renderer === 'canva' && design.format === 'save-the-date' : design.format === 'save-the-date' && design.renderer !== 'canva'));
  return <section aria-labelledby="cinematic-catalog-title" className="mb-14 rounded-3xl border border-primary/20 bg-white p-5 sm:p-8">
    <div className="flex flex-wrap items-center gap-2.5">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Cinematic Invitations</p>
      <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
        Free to build &amp; preview · Pro to publish
      </span>
    </div>
    <h2 id="cinematic-catalog-title" className="mt-2 font-serif text-2xl font-bold sm:text-3xl">An invitation that opens into your day</h2>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">Floating gardens, woodland stories, autumn tables, winter landscapes and candlelit stationery. Choose your setting, then personalise the details.</p>
    <div className="mt-5 flex flex-wrap gap-2" aria-label="Invitation format">{[['all', 'All designs'], ['invitation', 'Wedding invitations'], ['save-the-date', 'Cinematic save the dates'], ['stationery', 'Stationery save the dates']].map(([value, label]) => <button key={value} type="button" aria-pressed={format === value} onClick={() => setFormat(value)} className={`min-h-11 rounded-full border px-4 text-sm ${format === value ? 'border-primary bg-primary text-white' : 'border-border'}`}>{label}</button>)}</div>
    <p className="mt-4 text-sm text-text-secondary" role="status">{designs.length} designs</p>
    <div className="mt-6 grid gap-5 sm:grid-cols-3">{designs.map(design => <article key={design.id} className="overflow-hidden rounded-2xl border border-border">
      <Link href={`/preview/cinematic/${design.slug}`} aria-label={`Preview ${design.name} cinematic invitation`}>
        <div className="relative aspect-[3/4]" style={{ background: design.paper }}><Image src={`/templates/cinematic/previews/${design.slug}.webp`} alt={`${design.name} invitation`} fill sizes="(max-width: 639px) 90vw, 380px" className="object-cover object-top" /></div>
        <div className="p-4"><p className="mb-2 text-xs uppercase tracking-wider text-text-secondary">{design.renderer === 'canva' ? (design.format === 'invitation' ? 'Canva-style invitation' : 'Stationery · Save the date') : design.renderer === 'editorial' ? 'Editorial cinema' : design.format === 'save-the-date' ? 'Cinematic · Save the date' : 'Wedding invitation'}</p><h3 className="font-serif text-xl font-bold">{design.name}</h3><p className="mt-2 text-sm leading-6 text-text-secondary">{design.description}</p><span className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-primary">Preview Template →</span></div>
      </Link>
      <div className="px-4 pb-4"><UseTemplateButton templateId={design.templateId} style={design.id} /></div>
    </article>)}</div>
  </section>;
}
