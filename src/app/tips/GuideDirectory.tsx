'use client';

import Link from 'next/link';
import { ArrowUpRight, Search } from 'lucide-react';
import { useState } from 'react';

type GuideSummary = { title: string; path: string; category: string; description: string };

export default function GuideDirectory({ guides }: { guides: GuideSummary[] }) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const words = query.toLowerCase().trim().split(/\s+/);
  const matches = guides.filter(guide => {
    const text = [guide.title, guide.category, guide.description].join(' ').toLowerCase();
    return (!topic || guide.category === topic) && words.every(word => text.includes(word));
  });
  return (
    <section aria-labelledby="library" className="my-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <h2 id="library" className="font-serif text-3xl font-bold">More Wedding Planning Guides</h2>
        <div role="search" className="[@media(scripting:none)]:hidden flex w-full flex-wrap gap-3 md:w-auto">
          <label className="flex min-h-12 min-w-0 flex-auto items-center gap-2 rounded-xl border border-border bg-white px-4 focus-within:ring-2 focus-within:ring-[#933f56]">
            <span className="sr-only">Search guides</span>
            <Search aria-hidden className="size-5 shrink-0 text-[#933f56]" />
            <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="RSVP, QR, budget" className="w-full min-w-0 outline-none" />
          </label>
          <select aria-label="Choose a topic" className="min-h-12 min-w-0 flex-auto rounded-xl border border-border bg-white px-3" value={topic} onChange={e => setTopic(e.target.value)}>
            <option value="">All topics</option>
            {[...new Set(guides.map(guide => guide.category))].sort().map(category => <option key={category}>{category}</option>)}
          </select>
        </div>
      </div>
      <div className="flex min-h-14 items-center gap-6 text-sm text-text-secondary">
        <p role="status">{matches.length} {matches.length === 1 ? 'guide' : 'guides'}{!matches.length && '. Try a shorter search or a different topic.'}</p>
        {(query || topic) && <button type="button" className="min-h-11 shrink-0 font-bold text-[#933f56] underline" onClick={() => { setQuery(''); setTopic(''); }}>Clear filters</button>}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {matches.map(guide => (
          <li key={guide.path}>
            <Link href={guide.path} prefetch={false} className="group block h-full rounded-2xl border border-border bg-white p-6 transition hover:border-[#933f56] focus-visible:outline-[#933f56]">
              <span className="flex items-center justify-between gap-3 text-xs font-bold tracking-wider text-[#933f56]">
                {guide.category}<ArrowUpRight className="size-5 shrink-0" aria-hidden />
              </span>
              <h3 className="mt-4 font-serif text-[1.4rem] font-bold leading-tight group-hover:text-[#933f56]">{guide.title}</h3>
              <p className="mt-3 text-sm leading-6 text-text-secondary">{guide.description}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
