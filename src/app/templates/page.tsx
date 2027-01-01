'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Sparkles } from 'lucide-react';
import { landingTemplatePreviews } from '@/lib/landing-templates';
import { CANVA_WEDDING_DESIGNS, hasCanvaEnvelope } from '@/lib/canva-wedding-designs';
import { catalogWeddingDesigns } from '@/lib/featured-wedding-designs';
import { templateMatchesFilter, type TemplateFilter } from '@/lib/template-catalog';
import {
  buildBreadcrumbJsonLd,
  rsvpWordingPath,
  serializeJsonLd,
  siteOrigin,
} from '@/lib/seo';
import { useAuth } from '@/context/AuthContext';
import UseTemplateButton from '@/components/UseTemplateButton';
import CinematicInvitationCatalog from '@/components/CinematicInvitationCatalog';

const CATALOG_FILTERS: { id: TemplateFilter; label: string }[] = [
  { id: 'all', label: 'All Designs' },
  { id: 'classic', label: 'Classic' },
  { id: 'modern', label: 'Modern' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'destination', label: 'Destination' },
  { id: 'bold', label: 'Bold' },
];

function UnavailableTemplateNotice() {
  const searchParams = useSearchParams();
  return searchParams?.get('unavailable') === '1'
    ? <p role="alert" className="mb-6 rounded-2xl border border-primary/20 bg-white p-4 text-sm text-foreground">That template selection is unavailable. Please choose another design below.</p>
    : null;
}

export default function TemplatesPage() {
  const { user } = useAuth();
  const [selectedFilter, setSelectedFilter] = useState<TemplateFilter>('all');
  const [showAllCanva, setShowAllCanva] = useState(false);

  const visibleCanvaDesigns = showAllCanva ? catalogWeddingDesigns : catalogWeddingDesigns.slice(0, 8);
  const filteredTemplates = landingTemplatePreviews.filter((t) =>
    templateMatchesFilter(t.id, selectedFilter)
  );

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${siteOrigin}/templates#webpage`,
        url: `${siteOrigin}/templates`,
        name: 'Wedding Website Templates & Invitation Designs | QuickWeds',
        description:
          'Browse handcrafted wedding website templates across classic, modern, romantic, destination, and bold styles.',
        isPartOf: { '@id': `${siteOrigin}/#website` },
        inLanguage: 'en',
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' },
        { name: 'Templates', path: '/templates' },
      ]),
      {
        '@type': 'ItemList',
        name: 'QuickWeds Wedding Website Templates',
        numberOfItems: landingTemplatePreviews.length,
        itemListElement: landingTemplatePreviews.map((template, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: template.name,
          url: `${siteOrigin}/templates/${template.id}`,
        })),
      },
    ],
  };

  return (
    <div className="min-h-screen bg-neutral text-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
      />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-24 lg:px-8">
        <div className="mb-10 text-center sm:mb-14">
          <div className="mx-auto mb-4 inline-flex items-center justify-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Design Catalog</span>
          </div>
          <h1 className="font-serif text-3xl font-black leading-tight text-foreground sm:text-5xl lg:text-6xl">
            Wedding website <span className="text-primary">templates</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-text-secondary sm:text-lg">
            Start with an interactive envelope stationery suite or a classic QuickWeds layout, then make it entirely your own with your story, photos, schedule, and RSVP details.
          </p>
          <Link href="/invitations" className="mt-3 inline-flex min-h-11 items-center gap-2 font-bold text-[#933f56] underline underline-offset-4">
            Explore invitations by style, color and wording <ArrowRight className="size-4" aria-hidden />
          </Link>
        </div>

        <Suspense fallback={null}><UnavailableTemplateNotice /></Suspense>
        <CinematicInvitationCatalog />
        {/* Featured Highlight: Canva-style Interactive Wedding Pages (Top of /templates) */}
        <section aria-labelledby="canva-featured-heading" className="mb-14 rounded-3xl border border-primary/20 bg-white p-5 shadow-[0_20px_54px_rgba(87,55,62,0.08)] sm:mb-16 sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-primary">
                <Sparkles className="h-3 w-3" />
                <span>Featured · Interactive Stationery &amp; Envelope Suites</span>
              </div>
              <h2 id="canva-featured-heading" className="mt-2.5 font-serif text-2xl font-bold text-foreground sm:text-3xl">
                Canva-style Wedding Pages ({CANVA_WEDDING_DESIGNS.length})
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-text-secondary">
                Illustrated envelopes, animated stationery cards, editorial broadsheets, and travel keepsakes — ready to preview instantly and connected directly to QuickWeds RSVP, maps, dress code, and calendar. Build and preview for free. Publishing Canva-style designs requires Pro.
              </p>
            </div>
            <Link
              href="/templates/canva-style"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary-hover"
            >
              Browse full collection
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {visibleCanvaDesigns.map((design) => {
              const invitationHref = design.id === 'sofia-sand' ? '/preview/sofia-sand' : `/preview/canva/${design.id}#invitation`;
              const hasEnvelope = hasCanvaEnvelope(design.id);
              return (
                <article
                  key={design.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-lg"
                >
                  <Link href={invitationHref} aria-label={`Preview ${design.name}`} className="block">
                    <div className="relative aspect-[4/5] overflow-hidden" style={{ backgroundColor: design.paper }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={design.preview}
                        alt={`${design.name} invitation design`}
                        loading="lazy"
                        className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      {hasEnvelope && (
                        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/92 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-primary shadow-sm">
                          Envelope Reveal
                        </span>
                      )}
                    </div>
                  </Link>
                  <div className="flex flex-1 flex-col justify-between p-3.5 sm:p-4">
                    <h3 className="font-serif text-sm font-bold leading-snug text-foreground sm:text-base">{design.name}</h3>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
                      <Link href={invitationHref} className="font-semibold text-primary hover:underline">Preview invitation →</Link>
                      {hasEnvelope && (
                        <Link href={`/preview/canva/${design.id}#envelope`} className="underline underline-offset-4 hover:text-foreground">Envelope</Link>
                      )}
                    </div>
                    <div className="mt-3"><UseTemplateButton templateId={design.templateId} style={design.id} /></div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setShowAllCanva((prev) => !prev)}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-primary/25 bg-white px-5 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/5"
            >
              {showAllCanva ? 'Show fewer Canva-style suites' : `Show all ${CANVA_WEDDING_DESIGNS.length} Canva-style suites`}
            </button>
          </div>
        </section>

        <div className="mb-8 text-center">
          <h2 className="font-serif text-2xl font-bold text-foreground sm:text-3xl">
            Classic QuickWeds Templates ({landingTemplatePreviews.length})
          </h2>
          {/* Category Filter Tabs */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {CATALOG_FILTERS.map((filter) => {
              const isActive = selectedFilter === filter.id;
              const count =
                filter.id === 'all'
                  ? landingTemplatePreviews.length
                  : landingTemplatePreviews.filter((t) =>
                      templateMatchesFilter(t.id, filter.id)
                    ).length;

              return (
                <button
                  key={filter.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedFilter(filter.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition duration-200 sm:px-4 ${
                    isActive
                      ? 'bg-primary text-white shadow-md shadow-primary/25'
                      : 'border border-border/80 bg-white text-text-secondary hover:border-primary/40 hover:text-primary'
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                      isActive ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-6 flex justify-end"><Link href="/templates/review" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-white px-4 text-sm font-semibold text-primary">Compare live mobile &amp; desktop layouts</Link></div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {filteredTemplates.map((template, index) => (
            <article
              key={template.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl sm:rounded-[1.75rem]"
            >
              <Link
                href={`/preview/template/${template.id}`}
                className="flex flex-col h-full"
                aria-label={`Preview the ${template.name} wedding website template`}
              >
                <div className="relative shrink-0 aspect-[4/5] overflow-hidden bg-[#fffaf7]">
                  <Image
                    src={template.image}
                    alt={`${template.name} wedding website template preview`}
                    fill
                    priority={index < 4}
                    sizes="(max-width: 639px) calc(50vw - 1rem), (max-width: 1023px) calc(50vw - 2rem), 300px"
                    className="object-cover object-top transition duration-500 group-hover:scale-[1.035]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
                  <span className="absolute bottom-2 left-2 hidden items-center gap-1.5 rounded-full bg-white px-2 py-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-primary opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100 sm:bottom-4 sm:left-4 sm:inline-flex sm:px-3 sm:py-2 sm:text-[10px]">
                    Preview template <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
                  </span>
                </div>
                <div className="flex flex-1 flex-col justify-between p-3 sm:flex-row sm:items-start sm:gap-3 sm:p-5">
                  <div className="min-w-0">
                    <p className="truncate text-[8px] font-black uppercase tracking-[0.15em] text-primary/65 sm:text-[10px] sm:tracking-[0.18em]">{template.mood}</p>
                    <h2 className="mt-0.5 font-serif text-[11px] font-bold leading-tight text-foreground sm:mt-1 sm:text-xl">{template.name}</h2>
                  </div>
                  <ArrowRight className="mt-1 hidden h-4 w-4 shrink-0 text-primary transition-transform duration-300 group-hover:translate-x-1 sm:block sm:h-5 sm:w-5" />
                </div>
              </Link>
              <div className="flex flex-col gap-2 px-3 pb-3 sm:px-5 sm:pb-5">
                <Link href={`/templates/${template.id}`} className="inline-flex min-h-11 items-center text-xs font-bold text-primary underline underline-offset-4">Template details</Link>
                <UseTemplateButton templateId={template.id} />
              </div>
            </article>
          ))}
        </div>

        <div className="mt-12 text-center sm:mt-20">
          <Link href={user ? '/builder' : '/login'} className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-xl bg-primary px-8 py-3 text-sm font-bold text-white shadow-xl shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary-hover sm:text-base">
            Create your wedding website
            <ArrowRight className="h-5 w-5" />
          </Link>
          <div className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-3 text-sm font-semibold">
            <Link href="/wedding-website-builder" className="text-primary underline">Explore the wedding website builder</Link>
            <Link href={rsvpWordingPath} className="text-primary underline">Wedding RSVP wording examples</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
