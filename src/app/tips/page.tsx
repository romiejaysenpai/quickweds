import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { GUIDE_INDEX, LIVE_PHOTO_WALL_GUIDE } from '@/lib/planning-guides';
import { buildBreadcrumbJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';
import GuideDirectory from './GuideDirectory';

const title = 'Wedding Planning Guides for Filipino Couples';
const description = 'Find English and Tagalog invitation wording, sample peso budgets, checklists, seating plans and practical wedding guides for couples in the Philippines.';
export const metadata = publicPageMetadata('/tips', title, description);

const essentials = [
  'Choose three priorities together before paying deposits.',
  'Set a spending limit and keep a reserve inside it for unexpected costs.',
  'Confirm the ceremony and reception locations before printing dates.',
  'Count every guest seat, including partners and children.',
  'Keep a shared checklist and assign one person to each task.',
  'Work backwards from the ceremony and allow time for travel.',
  'Compare written supplier proposals with the same headcount and hours.',
  'Ask for replies before the caterer needs a final count.',
  'Test the invitation link and QR code on a second phone.',
  'Give a trusted helper the final schedule and supplier contacts.',
];

export default function GuidesPage() {
  const directory = [LIVE_PHOTO_WALL_GUIDE, ...GUIDE_INDEX];
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [{
      '@type': 'CollectionPage', url: siteOrigin + '/tips', name: title, description,
      mainEntity: {
        '@type': 'ItemList', numberOfItems: directory.length,
        itemListElement: directory.map((guide, index) => ({
          '@type': 'ListItem', position: index + 1, name: guide.title, url: siteOrigin + guide.path,
        })),
      },
    }, buildBreadcrumbJsonLd([{ name: 'QuickWeds', path: '/' }, { name: 'Wedding guides', path: '/tips' }])],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <main className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-14">
        <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.2em] text-[#933f56]">QuickWeds · Philippines</p>
            <h1 className="mt-4 text-balance font-serif text-5xl font-bold tracking-tight sm:text-6xl lg:text-7xl">Wedding planning <em className="text-[#933f56]">guides</em></h1>
            <p className="mt-5 max-w-lg text-lg leading-8 text-text-secondary">Set a budget in pesos, find the right words for your guests in English or Tagalog, and plan the day together.</p>
            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm font-bold text-[#933f56]">
              <Link href="/tools" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#933f56] px-6 text-white">Try free tools <ArrowRight aria-hidden className="size-4" /></Link>
              <Link href="/invitations" className="inline-flex min-h-12 items-center underline underline-offset-4">Explore invitation ideas</Link>
            </div>
          </div>
          <Link className="group relative isolate flex min-h-64 items-end overflow-hidden rounded-[2rem] bg-foreground p-6 sm:aspect-[3/2] sm:p-8" href="/tips/wedding-rsvp-wording">
            <Image src="/feature-heroes/rsvp-couple-hero.png" alt="" fill priority sizes="(min-width: 1024px) 48vw, 100vw" className="-z-20 object-cover" />
            <span className="absolute inset-0 -z-10 bg-gradient-to-t from-[#301824] via-[#301824]/50 to-transparent" />
            <span className="text-white">
              <span className="text-xs font-bold uppercase tracking-[.18em]">Featured guide</span>
              <span className="mt-2 block max-w-md font-serif text-3xl font-bold group-hover:underline">How do we ask guests to RSVP in Tagalog?</span>
            </span>
          </Link>
        </div>
        <GuideDirectory guides={directory} />
        <details className="rounded-2xl border border-border bg-white p-6">
          <summary className="cursor-pointer font-serif text-2xl font-bold">10 practical wedding planning tips</summary>
          <ol className="mt-5 list-decimal space-y-3 pl-6 text-text-secondary">{essentials.map(tip => <li key={tip}>{tip}</li>)}</ol>
        </details>
      </main>
    </>
  );
}
