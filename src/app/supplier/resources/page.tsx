import Link from 'next/link';
import { ResourceShell } from '@/components/resources/ResourceShell';
import CopyText from '@/components/resources/CopyText';
import { buildBreadcrumbJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';

const resources = [
  { audience: 'Venues', title: 'Prepare for a site visit', path: '/tips/wedding-venue-questions', message: 'Bring these questions to our venue walkthrough so we can check access, backup rooms and closing times together.' },
  { audience: 'Coordinators', title: 'Draft a reception timeline', path: '/tools/wedding-timeline-generator', message: 'Try your ceremony time, portrait session and travel time here. We can adjust the outline together at our next meeting.' },
  { audience: 'Caterers', title: 'Confirm the headcount', path: '/tools/guest-list-calculator', message: 'Count adults, children and additional guests here. Please send me the totals and flag any separate meals for suppliers.' },
  { audience: 'Photographers', title: 'Plan family portraits', path: '/tips/wedding-family-photo-list', message: 'Use this guide to choose a few essential family groups. Please nominate someone who can help me gather each group on the day.' },
  { audience: 'Stationers', title: 'Test a printed QR code', path: '/tips/wedding-invitation-qr-code', message: 'Before we approve the print run, please check the RSVP link on a test card using these steps.' },
  { audience: 'Stylists', title: 'Choose a starting palette', path: '/tools/wedding-color-palette', message: 'Pick a starting color and send me your favorite palette. We can compare it with real fabric swatches in the venue light.' },
];

const path = '/supplier/resources';
const title = 'Free Wedding Resources for Suppliers and Coordinators';
const description = 'Share planning checklists, guest count tools and ready-to-copy messages with couples before a venue visit, tasting, shoot or design meeting.';
export const metadata = publicPageMetadata(path, title, description);

export default function SupplierResourcesPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', name: title, description, url: siteOrigin + path,
        mainEntity: { '@type': 'ItemList', itemListElement: resources.map((item, index) => ({
          '@type': 'ListItem', position: index + 1, name: item.title, url: siteOrigin + item.path,
        })) },
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' }, { name: 'Suppliers', path: '/suppliers' }, { name: title, path },
      ]),
    ],
  };
  return (
    <ResourceShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <main className="mx-auto max-w-5xl px-5 py-12 sm:py-16">
        <p className="text-xs font-bold uppercase tracking-[.18em] text-[#933f56]">For wedding suppliers</p>
        <h1 className="mt-3 max-w-3xl text-balance font-serif text-4xl font-bold sm:text-6xl">Help couples prepare for your next meeting</h1>
        <p className="mt-5 max-w-2xl leading-7 text-text-secondary">Add a guide to your client welcome page, or copy a message with its link. Couples can open each resource without an account.</p>
        <ul className="my-10 grid gap-4 sm:grid-cols-2">
          {resources.map(item => (
            <li key={item.path} className="flex flex-col rounded-2xl border border-border bg-white p-6">
              <p className="text-xs font-bold uppercase tracking-widest text-[#933f56]">{item.audience}</p>
              <h2 className="my-3 font-serif text-2xl font-bold"><Link href={item.path} className="underline decoration-border underline-offset-4 hover:decoration-current">{item.title}</Link></h2>
              <p className="mb-4 flex-1 leading-7 text-text-secondary">{item.message}</p>
              <CopyText label="Copy message and link" text={item.message + '\n' + siteOrigin + item.path} />
            </li>
          ))}
        </ul>
        <Link className="inline-flex min-h-12 items-center rounded-full bg-[#933f56] px-6 text-sm font-bold text-white" href="/supplier/signup">List your wedding business</Link>
      </main>
    </ResourceShell>
  );
}
