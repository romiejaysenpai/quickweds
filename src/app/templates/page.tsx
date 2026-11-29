'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Sparkles } from 'lucide-react';
import { landingTemplatePreviews } from '@/lib/landing-templates';
import { templateMatchesFilter, type TemplateFilter } from '@/lib/template-catalog';
import {
  buildBreadcrumbJsonLd,
  rsvpWordingPath,
  serializeJsonLd,
  siteOrigin,
} from '@/lib/seo';
import { useAuth } from '@/context/AuthContext';

const CATALOG_FILTERS: { id: TemplateFilter; label: string }[] = [
  { id: 'all', label: 'All Designs' },
  { id: 'classic', label: 'Classic' },
  { id: 'modern', label: 'Modern' },
  { id: 'romantic', label: 'Romantic' },
  { id: 'destination', label: 'Destination' },
  { id: 'bold', label: 'Bold' },
];

export default function TemplatesPage() {
  const { user } = useAuth();
  const [selectedFilter, setSelectedFilter] = useState<TemplateFilter>('all');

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
            Start with a polished layout, then make it entirely your own with your story, photos, schedule, and RSVP details. Browse our collection of {landingTemplatePreviews.length} handcrafted designs.
          </p>

          {/* Category Filter Tabs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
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

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {filteredTemplates.map((template, index) => (
            <article
              key={template.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl sm:rounded-[1.75rem]"
            >
              <Link
                href={`/templates/${template.id}`}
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
