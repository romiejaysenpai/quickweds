'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import type { InvitationPage } from '@/lib/invitation-pages';

type DesignCard = Pick<InvitationPage, 'path' | 'name' | 'title' | 'image' | 'alt' | 'colors' | 'tags' | 'format'>;

export default function DesignGrid({ cards, searchable = false }: { cards: DesignCard[]; searchable?: boolean }) {
  const [query, setQuery] = useState('');
  const Heading = searchable ? 'h2' : 'h3';
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = cards.filter(card => {
    const text = [card.name, card.title, card.alt, card.format, ...card.tags, ...Object.keys(card.colors)].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  });

  return (
    <>
      {searchable && (
        <search className="mb-6 flex flex-wrap items-center justify-between gap-3 [@media(scripting:none)]:hidden">
          <label className="flex min-h-12 w-full max-w-md items-center gap-3 rounded-2xl border border-border bg-white px-4 text-text-secondary focus-within:ring-2 focus-within:ring-[#933f56]">
            <Search size={18} aria-hidden className="shrink-0" />
            <span className="sr-only">Search wedding invitations</span>
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="Try sage, envelope or beach"
              className="min-w-0 flex-1 bg-transparent py-3 text-base text-foreground outline-none placeholder:text-text-secondary"
            />
          </label>
          <span role="status" className="text-sm font-medium text-text-secondary">
            {matches.length} {matches.length === 1 ? 'invitation' : 'invitations'}
          </span>
        </search>
      )}

      {!matches.length && (
        <div className="rounded-2xl border border-border bg-white px-4 py-10 text-center">
          <p className="font-serif text-2xl">No invitations match your search.</p>
          <button type="button" onClick={() => setQuery('')} className="mt-2 min-h-11 text-sm font-bold text-[#933f56] underline underline-offset-4">
            Clear search
          </button>
        </div>
      )}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
        {matches.map((card, index) => (
          <li key={card.path} className="min-w-0">
            <Link href={card.path} prefetch={false} className="group block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#933f56]">
              <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-border bg-white">
                <Image
                  src={card.image}
                  alt={card.alt}
                  fill
                  sizes="(max-width: 767px) 46vw, (max-width: 1023px) 31vw, (max-width: 1280px) 24vw, 290px"
                  loading={searchable && index < 2 ? 'eager' : 'lazy'}
                  className="object-cover object-top motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-[1.035]"
                />
              </div>
              <div className="mt-3 flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-text-secondary">{card.format}</span>
                <span className="flex gap-0.5" aria-hidden>
                  {Object.values(card.colors).map(color => (
                    <span key={color} className="size-3 rounded-full border border-black/10 sm:size-4" style={{ backgroundColor: color }} />
                  ))}
                </span>
              </div>
              <div className="mt-1 flex items-start justify-between gap-1.5">
                <Heading className="min-w-0 font-serif text-lg font-semibold leading-tight text-pretty group-hover:text-[#933f56] sm:text-xl">{card.title}</Heading>
                <ArrowUpRight className="mt-1 hidden size-4 shrink-0 text-[#933f56] sm:block" aria-hidden />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
