import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';

export function ResourceShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral text-foreground">
      <header className="border-b border-border bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 px-4 py-2 sm:px-6 sm:py-3">
          <Link href="/" className="inline-flex min-h-11 items-center">
            <Image src="/logo.png" width={140} height={40} alt="QuickWeds" className="h-8 w-auto object-contain" />
          </Link>
          <nav aria-label="Wedding resources" className="order-last flex w-full items-center justify-between gap-2 text-sm font-semibold text-text-secondary sm:order-none sm:w-auto sm:gap-6">
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/tips">Guides</Link>
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/tools">Free tools</Link>
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/invitations">Invitations</Link>
            <Link className="inline-flex min-h-11 items-center hover:underline" href="/templates">Templates</Link>
          </nav>
          <Link href="/builder" className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[#933f56] px-4 text-sm font-bold text-white hover:bg-[#783347]">
            Start free <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </header>
      {children}
      <footer className="border-t border-border bg-white px-5 py-8">
        <nav aria-label="More from QuickWeds" className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-6 text-sm font-semibold text-text-secondary">
          {[
            ['Planning in the Philippines', '/wedding-planner-philippines'],
            ['Online RSVP', '/wedding-rsvp'], ['Find suppliers', '/suppliers'],
            ['Supplier resources', '/supplier/resources'], ['Couple reviews', '/reviews'],
            ['Help', '/user-guide'], ['Privacy', '/privacy'],
          ].map(([label, href]) => (
            <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:underline">{label}</Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
