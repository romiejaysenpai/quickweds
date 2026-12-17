import Link from 'next/link';
import { ArrowLeft, ArrowRight, Video } from 'lucide-react';
import TutorialPlayer from './TutorialPlayer';
import {
  buildBreadcrumbJsonLd,
  publicPageMetadata,
  serializeJsonLd,
  siteOrigin,
} from '@/lib/seo';

export const metadata = publicPageMetadata(
  '/demo',
  'Video Tutorial — Wedding Website Builder & RSVP Planner',
  'Watch how QuickWeds helps couples create wedding websites, collect online RSVPs, manage guests, track budgets, and plan seating in one workspace.',
);

export default function DemoPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${siteOrigin}/demo#webpage`,
        url: `${siteOrigin}/demo`,
        name: 'QuickWeds Demo — Wedding Website Builder & RSVP Planner',
        description:
          'Watch how QuickWeds helps couples create wedding websites, collect online RSVPs, and plan their celebration.',
        isPartOf: { '@id': `${siteOrigin}/#website` },
        inLanguage: 'en',
      },
      {
        '@type': 'VideoObject',
        name: 'QuickWeds Wedding Website & Planner Walkthrough',
        description:
          'Step-by-step product walkthrough showing how to build a wedding website, collect online RSVPs, organize seating, and manage your wedding budget with QuickWeds.',
        thumbnailUrl: [`${siteOrigin}/demo/quickweds-tutorial.jpg`],
        contentUrl: `${siteOrigin}/demo/quickweds-tutorial.mp4`,
        duration: 'PT9M23S',
        uploadDate: '2026-12-18T00:35:00+09:00',
        publisher: { '@id': `${siteOrigin}/#organization` },
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' },
        { name: 'Demo', path: '/demo' },
      ]),
    ],
  };

  return (
    <main className="min-h-screen bg-neutral px-4 py-8 text-foreground sm:px-6 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
      />
      <div className="mx-auto max-w-6xl">
        <Link
          href="/"
          className="mb-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-white px-4 py-2 text-sm font-bold text-text-secondary transition hover:border-primary/30 hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>

        <header className="mb-6">
          <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-text-secondary">
            <Video aria-hidden="true" className="size-4 text-primary" />
            Full tutorial · 9:23
          </p>
          <h1 className="font-serif text-4xl font-bold leading-tight sm:text-5xl">
            How to use QuickWeds
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-text-secondary sm:text-base">
            Follow Isabella and Julian’s sample wedding from choosing a template to checking in guests.
            The walkthrough includes Planner Pro features.
          </p>
        </header>

        <TutorialPlayer />

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href="/builder"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-xl shadow-primary/25 transition hover:bg-primary-hover"
          >
            Start Free
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <Link
            href="/templates"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-border bg-white px-5 py-3 text-sm font-bold text-foreground transition hover:border-primary hover:text-primary"
          >
            Browse Templates
          </Link>
        </div>
      </div>
    </main>
  );
}
