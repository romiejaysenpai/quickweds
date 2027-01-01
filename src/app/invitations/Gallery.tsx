import Link from 'next/link';
import { INVITATION_COLLECTIONS, INVITATION_PAGES, type InvitationPage } from '@/lib/invitation-pages';
import { buildBreadcrumbJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';
import DesignGrid from './DesignGrid';

export const galleryHome = {
  title: 'Digital Wedding Invitations with Online RSVP',
  description: 'Find a wedding invitation by color, style or theme. See the mobile preview, borrow sample wording and choose a palette for your celebration.',
  path: '/invitations',
  pages: INVITATION_PAGES,
  image: INVITATION_PAGES[0].image,
};

export function invitationMetadata(page: { path: string; title: string; description: string; image: string }) {
  return publicPageMetadata(page.path, page.title, page.description, 'website', {
    image: { url: siteOrigin + page.image, alt: page.title },
  });
}

export function InvitationCards({ pages, searchable }: { pages: InvitationPage[]; searchable?: boolean }) {
  const cards = pages.map(({ path, name, title, image, alt, colors, tags, format }) => (
    { path, name, title, image, alt, colors, tags, format }
  ));
  return <DesignGrid cards={cards} searchable={searchable} />;
}

export function Gallery({ collection }: { collection?: typeof INVITATION_COLLECTIONS[number] }) {
  const { path, title, description, pages } = collection ?? galleryHome;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        url: siteOrigin + path,
        name: title,
        description,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: pages.length,
          itemListElement: pages.map((page, index) => ({
            '@type': 'ListItem', position: index + 1, name: page.title, url: siteOrigin + page.path,
          })),
        },
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' },
        { name: 'Wedding invitations', path: galleryHome.path },
        ...(collection ? [{ name: title, path }] : []),
      ]),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <header className="mx-auto max-w-4xl pt-2 text-center sm:pt-6">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#933f56]">The invitation gallery</p>
        <h1 className="mt-4 font-serif text-4xl font-semibold leading-tight text-balance sm:text-6xl">{title}</h1>
        <p className="mx-auto mt-4 max-w-2xl leading-7 text-pretty text-text-secondary sm:text-lg">{description}</p>
        <p className="mt-3 text-sm leading-6 text-text-secondary">
          Free to build and preview. Publishing these designs requires <Link href="/#pricing" className="font-bold text-[#933f56] underline underline-offset-4">Pro</Link>.
          {' '}<Link href="/templates/classic" className="font-bold text-[#933f56] underline underline-offset-4">See a free-to-publish design</Link>
        </p>
      </header>
      <nav aria-label="Invitation collections" className="my-7 flex flex-wrap justify-center gap-2 sm:my-10">
        {[{ label: 'All designs', path: galleryHome.path }, ...INVITATION_COLLECTIONS].map(item => (
          <Link
            key={item.path}
            href={item.path}
            aria-current={item.path === path ? 'page' : undefined}
            className="inline-flex min-h-11 items-center rounded-full border border-border bg-white px-4 text-sm font-semibold text-text-secondary hover:border-[#933f56] aria-[current=page]:border-[#933f56] aria-[current=page]:bg-[#933f56] aria-[current=page]:text-white"
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <InvitationCards pages={pages} searchable />
      <aside className="mx-auto mt-14 max-w-3xl border-t border-border pt-8 text-center">
        <h2 className="font-serif text-3xl font-semibold">What should we include in our invitation?</h2>
        <p className="mt-3 leading-7 text-text-secondary">
          {collection?.advice ?? 'Start with your names, the wedding date, venue and arrival time. Give a reply deadline and a link where guests can confirm their seats. Send a test message to your partner and check that the address and RSVP are easy to find on a phone.'}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-x-6 text-sm font-bold text-[#933f56]">
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/tools/rsvp-wording-generator">Write an RSVP message</Link>
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/tips/wedding-dress-code-guide-philippines">Explain the dress code</Link>
          <Link className="inline-flex min-h-11 items-center hover:underline" href="/templates">Browse all templates</Link>
        </div>
      </aside>
    </>
  );
}
