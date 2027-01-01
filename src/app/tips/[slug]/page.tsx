import Link from 'next/link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { GuideByline } from '@/components/resources/GuideByline';
import CopyText from '@/components/resources/CopyText';
import { GUIDE_INDEX, GUIDE_UPDATED, PLANNING_GUIDES } from '@/lib/planning-guides';
import { buildArticleJsonLd, buildBreadcrumbJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';

type PageProps = { params: Promise<{ slug: string }> };

const screenshots: Record<string, { file: string; label: string }> = {
  'free-wedding-website-philippines': { file: 'wedding-website-builder-dashboard', label: 'The QuickWeds wedding website builder' },
  '200k-wedding-budget-100-guests': { file: 'budget-tracker-dashboard', label: 'Tracking wedding costs in the QuickWeds budget planner' },
  'wedding-seating-plan-150-guests': { file: 'seating-chart-builder-dashboard', label: 'Arranging tables in the QuickWeds seating planner' },
  'wedding-countdown-checklist': { file: 'planner-checklist-dashboard', label: 'Managing tasks in the QuickWeds planner checklist' },
};

function getGuide(slug: string) {
  return PLANNING_GUIDES.find(guide => guide.slug === slug) ?? notFound();
}

export function generateStaticParams() {
  return PLANNING_GUIDES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps) {
  const { slug, title, description } = getGuide((await params).slug);
  const shot = screenshots[slug];
  return publicPageMetadata('/tips/' + slug, title, description, 'article', shot ? {
    image: { url: siteOrigin + '/app-screenshots/' + shot.file + '.png', alt: shot.label },
  } : undefined);
}

export default async function GuidePage({ params }: PageProps) {
  const guide = getGuide((await params).slug);
  const { title, slug, category, description, answer, sections, cta, sources } = guide;
  const path = '/tips/' + slug;
  const shot = screenshots[slug];
  const imagePath = shot && '/app-screenshots/' + shot.file + '.png';
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      buildArticleJsonLd({
        path, headline: title, description, datePublished: GUIDE_UPDATED, dateModified: GUIDE_UPDATED,
        image: imagePath ? siteOrigin + imagePath : undefined,
      }),
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' }, { name: 'Wedding guides', path: '/tips' }, { name: title, path },
      ]),
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
        <Link href="/tips" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#933f56] hover:underline"><ArrowLeft size={16} aria-hidden /> All guides</Link>
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-16">
          <article className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#933f56]">{category}</p>
            <h1 className="mt-3 text-balance font-serif text-4xl font-bold leading-[1.12] sm:text-5xl">{title}</h1>
            <GuideByline />
            <p className="mt-7 text-lg leading-8">{answer}</p>
            <Link href={cta.href} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#933f56] px-5 py-3 text-sm font-semibold text-white hover:bg-[#783347]">{cta.label} <ArrowRight className="size-4 shrink-0" aria-hidden /></Link>
            {sections.map(({ heading, paragraphs, steps, bullets, examples, table }, index) => (
              <section key={heading} id={'section-' + (index + 1)} className="mt-10 scroll-mt-10 space-y-4 leading-7">
                <h2 className="font-serif text-2xl font-bold leading-tight sm:text-3xl">{heading}</h2>
                {paragraphs?.map(text => <p key={text}>{text}</p>)}
                {steps && <ol className="list-decimal space-y-3 pl-6 marker:font-bold marker:text-[#933f56]">{steps.map(text => <li key={text}>{text}</li>)}</ol>}
                {bullets && <ul className="list-disc space-y-3 pl-6 marker:text-[#933f56]">{bullets.map(text => <li key={text}>{text}</li>)}</ul>}
                {table && (
                  <div role="region" aria-label={heading} tabIndex={0} className="overflow-x-auto rounded-xl border border-border bg-white">
                    <table className="w-full text-left text-sm leading-6 [overflow-wrap:normal]">
                      <thead><tr>{table.headers.map(header => <th key={header} scope="col" className="min-w-32 bg-[#f7e7e5] p-4">{header}</th>)}</tr></thead>
                      <tbody>{table.rows.map(row => (
                        <tr key={row.join()} className="border-t border-border align-top">
                          <th scope="row" className="p-4 font-semibold">{row[0]}</th>
                          {row.slice(1).map((cell, i) => <td key={i} className="p-4">{cell}</td>)}
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
                {examples?.map(text => (
                  <div key={text} className="rounded-2xl border border-border bg-white px-5 pt-5 pb-1">
                    <blockquote className="whitespace-pre-line">{text}</blockquote>
                    <CopyText text={text} />
                  </div>
                ))}
                {index === 0 && shot && imagePath && (
                  <figure className="mt-6">
                    <Image src={imagePath} width={1200} height={800} className="h-auto w-full rounded-xl border border-border" sizes="(min-width: 1024px) 720px, 92vw" alt={shot.label} />
                    <figcaption className="mt-2 text-sm text-text-secondary">{shot.label}</figcaption>
                  </figure>
                )}
              </section>
            ))}
            {!!sources?.length && (
              <section className="mt-10 border-t border-border pt-6">
                <h2 className="font-serif text-xl font-bold">Sources and further reading</h2>
                <ul className="mt-3 space-y-2">{sources.map(({ url, label }) => (
                  <li key={url}><a className="text-sm font-semibold text-[#933f56] underline underline-offset-4" href={url}>{label} <ArrowUpRight aria-hidden size={14} className="inline" /></a></li>
                ))}</ul>
              </section>
            )}
          </article>
          <aside className="space-y-6 self-start">
            <nav aria-label="On this page" className="hidden border-l border-border pl-5 lg:block">
              <p className="mb-2 text-xs font-bold uppercase tracking-widest text-text-secondary">On this page</p>
              {sections.map(({ heading }, index) => <a key={heading} href={'#section-' + (index + 1)} className="block py-2 text-sm leading-6 hover:underline">{heading}</a>)}
            </nav>
            <nav aria-label="Related guides" className="rounded-2xl border border-border bg-white p-5">
              <h2 className="mb-3 font-serif text-xl font-bold">Keep planning</h2>
              {GUIDE_INDEX.filter(item => guide.related.includes(item.slug)).map(item => (
                <Link key={item.slug} href={item.path} className="block border-t border-border py-3 text-sm font-semibold leading-6 text-[#933f56] hover:underline">{item.title}</Link>
              ))}
              <Link href={cta.href} className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-bold underline underline-offset-4">{cta.label} <ArrowRight className="size-4 shrink-0" aria-hidden /></Link>
            </nav>
          </aside>
        </div>
      </main>
    </>
  );
}
