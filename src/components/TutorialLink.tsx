import Link from 'next/link';
import { CirclePlay } from 'lucide-react';

export default function TutorialLink() {
  return (
    <Link
      href="/demo"
      className="relative mx-auto mt-5 flex min-h-12 w-fit items-center justify-center gap-2 rounded-full border border-border bg-white px-4 py-2 text-sm font-bold text-foreground shadow-sm transition hover:border-primary hover:bg-neutral"
    >
      <CirclePlay aria-hidden="true" className="size-5 text-primary" />
      Watch full tutorial
      <span className="rounded-full bg-neutral px-2 py-1 text-xs tabular-nums text-text-secondary">9:23</span>
    </Link>
  );
}
