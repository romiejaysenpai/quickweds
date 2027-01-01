import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { ResourceShell } from '@/components/resources/ResourceShell';
import { buildBreadcrumbJsonLd, buildFaqJsonLd, publicPageMetadata, serializeJsonLd, siteOrigin } from '@/lib/seo';
import { WEDDING_TOOLS } from '@/lib/wedding-tools';
import ToolEditor from './ToolEditor';

type PageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return WEDDING_TOOLS.map(({ slug }) => ({ slug }));
}

function getTool(slug: string) {
  const tool = WEDDING_TOOLS.find((item) => item.slug === slug);
  if (!tool) notFound();
  return tool;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const tool = getTool((await params).slug);
  return publicPageMetadata(`/tools/${tool.slug}`, `Free ${tool.title}`, tool.description);
}

export default async function ToolPage({ params }: PageProps) {
  const tool = getTool((await params).slug);
  const related = getTool(tool.related);
  const path = `/tools/${tool.slug}`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: tool.title,
        url: `${siteOrigin}${path}`,
        description: tool.description,
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'PHP' },
      },
      buildBreadcrumbJsonLd([
        { name: 'QuickWeds', path: '/' },
        { name: 'Free Wedding Planning Tools', path: '/tools' },
        { name: tool.title, path },
      ]),
      buildFaqJsonLd(tool.faqs),
    ],
  };

  return (
    <ResourceShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <main className="mx-auto max-w-6xl px-4 pb-14 pt-2 sm:px-8 sm:pt-7">
        <Link href="/tools" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-[#933f56] hover:underline">
          <ArrowLeft className="size-4" aria-hidden /> Free wedding tools
        </Link>
        <header className="mb-5 mt-2 sm:my-8">
          <h1 className="text-balance font-serif text-3xl font-bold leading-tight sm:text-5xl">{tool.title}</h1>
          <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-text-secondary sm:mt-3 sm:text-lg">{tool.description}</p>
        </header>
        <noscript>Enable JavaScript to use the interactive tool. You can still read the questions and examples below.</noscript>
        <ToolEditor slug={tool.slug} title={tool.title} key={tool.slug} />
        <div className="mt-10 grid items-start gap-8 lg:grid-cols-[1.75fr_1fr] lg:gap-12">
          <section className="space-y-7">
            {tool.faqs.map(({ question, answer }) => (
              <div key={question}>
                <h2 className="text-pretty font-serif text-2xl font-bold">{question}</h2>
                <p className="mt-2 leading-7 text-text-secondary">{answer}</p>
              </div>
            ))}
          </section>
          <aside className="grid gap-2 rounded-3xl border border-border bg-white p-6">
            <h2 className="font-serif text-2xl font-bold">Keep planning</h2>
            {[[tool.guide, tool.guideLabel], [`/tools/${related.slug}`, related.title], [tool.cta, tool.ctaLabel]].map(([href, text]) => (
              <Link key={href} href={href} className="flex min-h-11 items-center justify-between gap-3 border-t border-border pt-2 text-sm font-semibold text-[#933f56] hover:underline">
                {text}<ArrowRight className="size-4 shrink-0" aria-hidden />
              </Link>
            ))}
          </aside>
        </div>
      </main>
    </ResourceShell>
  );
}
