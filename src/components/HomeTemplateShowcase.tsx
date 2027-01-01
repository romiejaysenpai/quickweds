import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Sparkles } from 'lucide-react';
import { CANVA_WEDDING_DESIGNS } from '@/lib/canva-wedding-designs';
import { CINEMATIC_INVITATIONS } from '@/lib/cinematic-invitations';
import { featuredWeddingDesigns } from '@/lib/featured-wedding-designs';
import { landingTemplatePreviews } from '@/lib/landing-templates';

const invitationDesigns = [
  ...featuredWeddingDesigns,
  ...CANVA_WEDDING_DESIGNS.filter(design => ['coastal-shell-lace', 'disco-floral'].includes(design.id)),
];

const featuredCinematicSlugs = ['wisteria', 'siena-script'] as const;

const cinematicShowcaseDesigns = featuredCinematicSlugs
  .map(slug => CINEMATIC_INVITATIONS.find(design => design.slug === slug))
  .filter((design): design is (typeof CINEMATIC_INVITATIONS)[number] => Boolean(design))
  .map(design => ({
    id: design.id,
    name: design.name,
    image: design.preview || `/templates/cinematic/previews/${design.slug}.webp`,
    paper: design.paper,
    category: design.renderer === 'editorial' ? 'Editorial cinema' : 'Cinematic invitation',
    href: `/preview/cinematic/${design.slug}`,
  }));

const showcaseDesigns = [
  ...invitationDesigns.map(design => ({
    id: design.id, name: design.name, image: design.preview, paper: design.paper,
    category: 'Interactive invitation', href: `/preview/canva/${design.id}#invitation`,
  })),
  ...cinematicShowcaseDesigns,
];

export default function HomeTemplateShowcase() {
  return (
    <section id="templates" aria-labelledby="homepage-templates-title" style={{ contentVisibility: 'visible' }} className="relative isolate overflow-hidden bg-gradient-to-b from-white via-[#fff8f5] to-neutral px-4 py-16 sm:px-6 sm:py-20">
      <div className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl">
        <div className="mx-auto mb-8 max-w-3xl text-center sm:mb-10">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-4 py-2 text-[10px] font-black uppercase tracking-[0.2em] text-primary">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />Design Catalog
          </p>
          <h2 id="homepage-templates-title" className="[font-family:var(--font-montserrat)] text-[clamp(2.25rem,5vw,4.25rem)] font-black leading-[0.98] tracking-[-0.045em] text-foreground">
            Find the design that feels <span className="text-primary">like your day.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-[15px] leading-7 text-text-secondary sm:text-lg">
            Choose a look you love, then make it your own with your story, photos and RSVP details.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {showcaseDesigns.map(design => (
            <article key={design.id} data-home-template={design.id}>
              <Link href={design.href} aria-label={`Preview design: ${design.name}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_12px_32px_rgba(87,55,62,.08)] transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:rounded-3xl">
                <div className="relative aspect-[4/5] overflow-hidden" style={{ backgroundColor: design.paper }}>
                  <Image src={design.image} alt={`${design.name} wedding design preview`} fill sizes="(max-width: 639px) calc(50vw - 1.5rem), (max-width: 1023px) calc(50vw - 2rem), 300px" className="object-cover object-top transition-transform duration-300 motion-safe:group-hover:scale-[1.025]" />
                </div>
                <div className="flex flex-1 flex-col p-3 sm:p-4">
                  <p className="text-[9px] font-bold uppercase tracking-[.12em] text-primary sm:text-[10px]">{design.category}</p>
                  <h3 className="mt-1 font-serif text-sm font-bold leading-snug text-foreground sm:text-lg">{design.name}</h3>
                  <span className="mt-auto inline-flex min-h-11 items-center gap-1 pt-2 text-xs font-bold text-primary">Preview design <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></span>
                </div>
              </Link>
            </article>
          ))}
        </div>

        <div className="mt-8 text-center sm:mt-10">
          <Link href="/invitations" className="mx-5 inline-flex min-h-12 items-center font-bold text-[#933f56] underline underline-offset-4">Browse invitations by theme</Link>
          <Link href="/templates" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-lg shadow-primary/20 transition hover:bg-primary-hover">
            Browse all templates <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p className="mt-3 text-xs leading-5 text-text-secondary">Explore {landingTemplatePreviews.length} wedding website designs and {CANVA_WEDDING_DESIGNS.length} invitation suites.</p>
        </div>
      </div>
    </section>
  );
}
