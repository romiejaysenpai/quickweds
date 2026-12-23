'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import UseTemplateButton from '@/components/UseTemplateButton';
import { CINEMATIC_INVITATIONS, type CinematicInvitation } from '@/lib/cinematic-invitations';
import { signatureLayout } from '@/lib/signature-layout';

const filters = [
  ['all', 'All designs'],
  ['signature', 'Signature collection'],
  ['invitation', 'Wedding invitations'],
  ['save-the-date', 'Cinematic save the dates'],
  ['stationery', 'Stationery save the dates'],
] as const;

function matchesCollection(design: CinematicInvitation, collection: string) {
  switch (collection) {
    case 'signature': return design.renderer === 'istudio';
    case 'invitation': return !design.format || design.format === 'invitation';
    case 'stationery': return design.renderer === 'canva' && design.format === 'save-the-date';
    case 'save-the-date': return design.renderer !== 'canva' && design.format === 'save-the-date';
    default: return true;
  }
}

function FullInvitationLink({ design }: { design: CinematicInvitation }) {
  if (design.renderer !== 'istudio' || design.format !== 'save-the-date') return null;
  return <Link href={signatureLayout(design).sample} prefetch={false}
    className="mb-2 inline-flex min-h-11 items-center justify-center rounded-xl border border-primary/30 px-2 text-center text-xs font-bold text-[#88394e] hover:bg-primary/5">
    Preview full invitation →
  </Link>;
}

function SignatureCard({ design }: { design: CinematicInvitation }) {
  return <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white text-center">
    <Link href={`/preview/cinematic/${design.slug}`} prefetch={false} aria-label={`Preview ${design.name} cinematic invitation`}
      className="group flex grow flex-col focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      <Image src={`/templates/cinematic/previews/${design.slug}.webp`} alt={`${design.name} invitation`}
        width={390} height={844} unoptimized className="h-auto w-full object-contain" style={{ background: design.paper }} />
      <h3 className="mt-3 grow px-2 font-serif text-base font-bold leading-tight text-balance sm:text-lg">{design.name}</h3>
      <span className="inline-flex min-h-11 items-center justify-center gap-1 text-sm font-bold text-[#933f56] group-hover:underline">Preview <span aria-hidden>→</span></span>
    </Link>
    <div className="grid px-2 pb-2 sm:px-3 sm:pb-3">
      <FullInvitationLink design={design} />
      <UseTemplateButton templateId={design.templateId} style={design.id} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[#933f56] px-1 py-2 text-xs font-bold text-white transition hover:bg-[#793347] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:text-sm" />
    </div>
  </article>;
}

export default function CinematicInvitationCatalog({ collection }: { collection?: string }) {
  const router = useRouter();
  const [embeddedFilter, setEmbeddedFilter] = useState('all');
  const requested = collection ?? embeddedFilter;
  const format = filters.some(([value]) => value === requested) ? requested : 'all';
  const signature = format === 'signature';
  const designs = CINEMATIC_INVITATIONS.filter(design => matchesCollection(design, format));

  function selectFilter(value: string) {
    if (value === format) return;
    if (collection === undefined) {
      setEmbeddedFilter(value);
      return;
    }
    const url = new URL(window.location.href);
    if (value === 'all') url.searchParams.delete('collection');
    else url.searchParams.set('collection', value);
    router.push(url.pathname + url.search + url.hash, { scroll: false });
  }

  return <section aria-labelledby="cinematic-catalog-title" className={signature ? 'mb-14' : 'mb-14 rounded-3xl border border-primary/20 bg-white p-5 sm:p-8'}>
    <div className="flex flex-wrap items-center gap-2.5">
      <p className="text-xs font-bold uppercase tracking-widest text-primary">Cinematic Invitations</p>
      <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-[#933f56]">
        Free to build &amp; preview · Pro to publish
      </span>
    </div>
    <h2 id="cinematic-catalog-title" className={signature && collection ? 'sr-only' : 'mt-2 font-serif text-2xl font-bold sm:text-3xl'}>
      {signature ? 'Signature collection' : 'An invitation that opens into your day'}
    </h2>
    {!signature && <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary">Floating gardens, woodland stories, autumn tables, winter landscapes and candlelit stationery. Choose your setting, then personalise the details.</p>}
    <div role="group" aria-label="Invitation format" className={`flex gap-2 ${signature ? 'mt-3 overflow-x-auto pb-1' : 'mt-5 flex-wrap'}`}>
      {filters.map(([value, label]) => <button key={value} type="button" aria-pressed={format === value} onClick={() => selectFilter(value)}
        className={`min-h-11 shrink-0 rounded-full border px-3 text-sm transition sm:px-4 ${format === value ? 'border-[#933f56] bg-[#933f56] text-white' : 'border-border bg-white hover:border-primary'}`}>{label}</button>)}
    </div>
    <div className={`flex flex-wrap items-center justify-between gap-2 text-sm text-text-secondary ${signature ? 'mt-2' : 'mt-4'}`}>
      <p role="status">{designs.length} designs</p>
      {signature && !collection && <Link href="/templates/cinematic?collection=signature" className="inline-flex min-h-11 items-center font-bold text-[#933f56] hover:underline">View collection →</Link>}
    </div>
    {signature ? <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
      {designs.map(design => <SignatureCard key={design.id} design={design} />)}
    </div> : <div className="mt-6 grid gap-5 sm:grid-cols-3">{designs.map(design => <article key={design.id} className="overflow-hidden rounded-2xl border border-border">
      <Link href={`/preview/cinematic/${design.slug}`} aria-label={`Preview ${design.name} cinematic invitation`}>
        <div className="relative aspect-[3/4]" style={{ background: design.paper }}><Image src={`/templates/cinematic/previews/${design.slug}.webp`} alt={`${design.name} invitation`} fill sizes="(max-width: 639px) 90vw, 380px" className="object-cover object-top" /></div>
        <div className="p-4"><p className="mb-2 text-xs uppercase tracking-wider text-text-secondary">{design.renderer === 'canva' ? (design.format === 'invitation' ? 'Canva-style invitation' : 'Stationery · Save the date') : design.renderer === 'editorial' ? 'Editorial cinema' : design.format === 'save-the-date' ? 'Cinematic · Save the date' : 'Wedding invitation'}</p><h3 className="font-serif text-xl font-bold">{design.name}</h3><p className="mt-2 text-sm leading-6 text-text-secondary">{design.description}</p><span className="mt-3 inline-flex min-h-11 items-center text-sm font-bold text-primary">Preview Template →</span></div>
      </Link>
      <div className="flex flex-wrap items-start gap-x-2 px-4 pb-4"><FullInvitationLink design={design} /><UseTemplateButton templateId={design.templateId} style={design.id} /></div>
    </article>)}</div>}
  </section>;
}
