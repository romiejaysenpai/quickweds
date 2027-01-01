import Link from 'next/link';
import { ArrowUpRight, CalendarHeart, Clock3, Hash, Mail, Palette, QrCode, Users, Wallet } from 'lucide-react';
import { ResourceShell } from '@/components/resources/ResourceShell';
import { buildBreadcrumbJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';
import { WEDDING_TOOLS, type WeddingToolSlug } from '@/lib/wedding-tools';

const title = 'Free Wedding Planning Tools';
const description = 'Plan a wedding budget in pesos, count guests, write an RSVP in English or Tagalog and create an invitation QR code. Use all eight tools without signing up.';
export const metadata = publicPageMetadata('/tools', title, description);

const icons = {
  'wedding-budget-calculator': Wallet,
  'rsvp-wording-generator': Mail,
  'wedding-hashtag-generator': Hash,
  'wedding-countdown': CalendarHeart,
  'guest-list-calculator': Users,
  'wedding-qr-code-generator': QrCode,
  'wedding-color-palette': Palette,
  'wedding-timeline-generator': Clock3,
} satisfies Record<WeddingToolSlug, typeof Wallet>;

export default function ToolsPage() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: title,
        description,
        url: `${siteOrigin}/tools`,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: WEDDING_TOOLS.map((tool, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: tool.title,
            url: `${siteOrigin}/tools/${tool.slug}`,
          })),
        },
      },
      buildBreadcrumbJsonLd([{ name: 'QuickWeds', path: '/' }, { name: title, path: '/tools' }]),
    ],
  };

  return (
    <ResourceShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <main className="mx-auto max-w-6xl px-4 py-9 sm:px-8 sm:py-16">
        <header className="mx-auto mb-8 max-w-3xl text-center sm:mb-12">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#933f56]">No account needed</p>
          <h1 className="mt-3 text-balance font-serif text-4xl font-bold sm:text-6xl">{title}</h1>
          <p className="mx-auto mt-4 max-w-xl text-pretty leading-7 text-text-secondary">
            Start with a headcount, choose a color or find the words to invite your family. Take a copy of your results wherever you plan together.
          </p>
        </header>
        <ul className="grid gap-4 md:grid-cols-2 md:gap-5">
          {WEDDING_TOOLS.map((tool) => {
            const Icon = icons[tool.slug];
            return (
              <li key={tool.slug}>
                <Link href={`/tools/${tool.slug}`} prefetch={false} className="group flex h-full flex-col rounded-3xl border border-border bg-white p-6 transition hover:border-[#933f56] hover:shadow-sm sm:p-8">
                  <span className="flex items-center justify-between text-[#933f56]">
                    <span className="rounded-2xl bg-[#faeceb] p-3"><Icon aria-hidden className="size-6" /></span>
                    <ArrowUpRight aria-hidden className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
                  </span>
                  <h2 className="mt-4 text-balance font-serif text-2xl font-bold group-hover:text-[#933f56] sm:text-3xl">{tool.title}</h2>
                  <p className="mt-2 leading-7 text-text-secondary">{tool.description}</p>
                </Link>
              </li>
            );
          })}
        </ul>
        <aside className="mt-10 text-center text-text-secondary">
          Looking for examples?{' '}
          <Link className="inline-flex min-h-11 items-center font-semibold text-[#933f56] underline underline-offset-4" href="/tips">
            Browse the wedding guides
          </Link>
        </aside>
      </main>
    </ResourceShell>
  );
}
