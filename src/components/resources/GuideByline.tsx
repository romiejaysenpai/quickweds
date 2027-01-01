import { GUIDE_UPDATED } from '@/lib/planning-guides';

export function GuideByline() {
  const date = new Date(GUIDE_UPDATED).toLocaleDateString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return <p className="mt-4 text-sm text-text-secondary">By QuickWeds · Updated <time dateTime={GUIDE_UPDATED}>{date}</time></p>;
}
