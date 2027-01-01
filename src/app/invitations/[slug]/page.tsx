import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Smartphone } from 'lucide-react';
import CopyText from '@/components/resources/CopyText';
import UseTemplateButton from '@/components/UseTemplateButton';
import { INVITATION_COLLECTIONS, INVITATION_PAGES } from '@/lib/invitation-pages';
import { buildBreadcrumbJsonLd, rsvpWordingPath, serializeJsonLd, siteOrigin } from '@/lib/seo';
import { InvitationCards, invitationMetadata } from '../Gallery';

type Props = { params: Promise<{ slug: string }> };

function findDesign(slug: string) {
  return INVITATION_PAGES.find(item => item.slug === slug) ?? notFound();
}

export function generateStaticParams() {
  return INVITATION_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  return invitationMetadata(findDesign((await params).slug));
}

const linkStyle = 'inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-[#933f56] hover:underline underline-offset-4';

export default async function InvitationPage({ params }: Props) {
  const design = findDesign((await params).slug);
  const collections = INVITATION_COLLECTIONS.filter(item => design.tags.includes(item.slug));
  const related = INVITATION_PAGES.filter(item => (
    item !== design && item.tags.some(tag => design.tags.includes(tag))
  )).slice(0, 4);
  const url = siteOrigin + design.path;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        url,
        name: design.title,
        description: design.description,
        mainEntity: {
          '@type': 'CreativeWork',
          name: design.name,
          url,
          image: siteOrigin + design.image,
          description: design.description,
          genre: 'Digital wedding invitation',
        },
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' },
        { name: 'Wedding invitations', path: '/invitations' },
        { name: design.title, path: design.path },
      ]),
    ],
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <div className="mx-auto max-w-5xl">
        <Link href="/invitations" className={linkStyle}>
          <ArrowLeft size={16} aria-hidden /> All wedding invitations
        </Link>
        <section className="mt-4 grid items-center gap-x-12 gap-y-5 md:grid-cols-[0.85fr_1.15fr] md:gap-y-6">
          <header className="text-center md:self-end md:text-left">
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#933f56]">{design.format} · {design.name}</p>
            <h1 className="mt-3 font-serif text-4xl font-semibold leading-tight text-balance lg:text-5xl">{design.title}</h1>
          </header>
          <Link
            href={design.preview}
            prefetch={false}
            aria-label={`Preview ${design.name} on a sample wedding website`}
            className="relative mx-auto block h-72 w-full md:col-start-1 md:row-start-1 md:row-end-3 md:h-full md:min-h-[34rem]"
          >
            <Image
              src={design.image}
              alt={design.alt}
              fill
              sizes="(max-width: 767px) 240px, (max-width: 1024px) 42vw, 440px"
              className="object-contain drop-shadow-[0_8px_12px_rgba(78,45,29,0.11)]"
              preload
            />
          </Link>
          <div className="flex flex-col gap-5 text-center md:self-start md:text-left">
            <p className="leading-7 text-text-secondary max-md:order-2">{design.description}</p>
            <div>
              <div className="grid grid-cols-2 gap-3">
                <Link href={design.preview} prefetch={false} className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-[#933f56] bg-white px-2 text-sm font-bold text-[#933f56] hover:bg-primary/5">
                  <Smartphone size={16} aria-hidden /> Live preview
                </Link>
                <UseTemplateButton templateId={design.templateId} style={design.designId} className="inline-flex min-h-12 items-center justify-center rounded-full bg-[#933f56] px-2 text-sm font-bold text-white hover:bg-[#783347]" />
              </div>
              <p className="mt-3 text-sm leading-6 text-text-secondary">
                Free to build and preview. Publishing requires <Link href="/#pricing" className="font-bold text-[#933f56] underline underline-offset-4">Pro</Link>.
              </p>
              {design.envelope && (
                <Link href={design.envelope} prefetch={false} className={linkStyle}>
                  Open the envelope <ArrowRight aria-hidden size={15} />
                </Link>
              )}
            </div>
            <section className="order-3 border-t border-border pt-5">
              <h2 className="font-serif text-xl font-bold">Suggested wedding colors</h2>
              <ul className="mt-4 grid grid-cols-3 gap-3">
                {Object.entries(design.colors).map(([name, color]) => (
                  <li key={color}>
                    <div className="mb-2 h-8 rounded-md border border-black/10" style={{ backgroundColor: color }} />
                    <p className="text-sm font-semibold">{name}</p>
                    <span className="text-xs text-text-secondary">{color}</span>
                  </li>
                ))}
              </ul>
              <Link href="/tools/wedding-color-palette" className={linkStyle}>Build a color palette <ArrowRight aria-hidden size={15} /></Link>
            </section>
          </div>
        </section>
        <div className="mt-10 grid gap-6 md:mt-16 md:grid-cols-2 md:gap-10">
          <section className="py-3">
            <h2 className="font-serif text-2xl font-semibold sm:text-3xl">Making it your own</h2>
            <p className="mt-4 leading-7 text-text-secondary">{design.advice}</p>
            <p className="mt-3 leading-7 text-text-secondary">
              Choose <strong>Use Template</strong> to sign in and add your details. Check your names, dates and
              {' '}<Link href="/wedding-rsvp" className="font-bold text-[#933f56] underline underline-offset-4">online RSVP</Link> before sharing.
            </p>
            <Link href="/templates/classic" className={linkStyle}>Try a free-to-publish alternative <ArrowRight aria-hidden size={15} /></Link>
          </section>
          <section className="rounded-3xl border border-border bg-white p-6 sm:p-8">
            <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-[#933f56]">Sample invitation wording</h2>
            <blockquote lang={design.language} className="my-4 font-serif text-xl leading-8 text-pretty">“{design.wording}”</blockquote>
            <p className="text-sm text-text-secondary">Replace the sample details before sending.</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5">
              <CopyText text={design.wording} />
              <Link className={linkStyle} href={rsvpWordingPath}>More RSVP examples</Link>
            </div>
          </section>
        </div>
      </div>
      <section className="mt-12 border-t border-border pt-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="font-serif text-3xl font-semibold">Similar wedding invitations</h2>
          <nav aria-label="Related collections" className="flex flex-wrap gap-x-5">
            {collections.map(item => (
              <Link key={item.path} className={linkStyle} href={item.path}>
                {item.label} <ArrowRight aria-hidden size={15} />
              </Link>
            ))}
          </nav>
        </div>
        <InvitationCards pages={related} />
      </section>
    </>
  );
}
