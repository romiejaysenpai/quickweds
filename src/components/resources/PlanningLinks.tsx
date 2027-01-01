import Link from 'next/link';
import { ArrowUpRight, Calculator, Mail, CalendarHeart } from 'lucide-react';

export function PlanningLinks() {
  return (
    <section aria-labelledby="planning-links" className="bg-neutral px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <h2 id="planning-links" className="text-center font-serif text-3xl font-bold sm:text-4xl">What are you planning today?</h2>
        <ul className="mt-7 grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Work out your budget', href: '/tools/wedding-budget-calculator', detail: 'Estimate costs in pesos and see your allowance per guest.', icon: Calculator },
            { label: 'Write your invitations', href: '/tips/wedding-invitation-wording-english-tagalog', detail: 'Choose from 30 examples in English and Tagalog.', icon: Mail },
            { label: 'Plan your wedding day', href: '/tools/wedding-timeline-generator', detail: 'Build a timeline around your ceremony, portraits and travel.', icon: CalendarHeart },
          ].map(({ label, href, detail, icon: Icon }) => (
            <li key={href}>
              <Link href={href} prefetch={false} className="block h-full rounded-2xl border border-border bg-white p-6 hover:border-[#933f56]">
                <span className="flex items-center justify-between text-[#933f56]"><Icon aria-hidden /><ArrowUpRight size={18} aria-hidden /></span>
                <span className="mt-4 block text-lg font-bold">{label}</span>
                <span className="mt-1 block text-sm leading-6 text-text-secondary">{detail}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap justify-center gap-x-6 text-sm font-bold text-[#933f56] underline underline-offset-4">
          <Link className="inline-flex min-h-11 items-center" href="/tips">All planning guides</Link>
          <Link className="inline-flex min-h-11 items-center" href="/tools">All free tools</Link>
          <Link className="inline-flex min-h-11 items-center" href="/invitations">Invitation ideas</Link>
        </div>
      </div>
    </section>
  );
}
