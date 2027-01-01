import { TIPS_GUIDES } from './seo';
import guides from './planning-guides.json';

export type PlanningGuide = {
  slug: string;
  title: string;
  description: string;
  category: string;
  answer: string;
  sections: {
    heading: string;
    paragraphs?: string[];
    steps?: string[];
    bullets?: string[];
    examples?: string[];
    table?: { headers: string[]; rows: string[][] };
  }[];
  sources?: { label: string; url: string }[];
  cta: { label: string; href: string };
  related: string[];
};

export const GUIDE_UPDATED = '2026-12-18';
export const PLANNING_GUIDES: PlanningGuide[] = guides;

export { LIVE_PHOTO_WALL_GUIDE } from './seo';

// Keep full articles out of the client-side search component.
export const GUIDE_INDEX = [
  ...TIPS_GUIDES,
  ...PLANNING_GUIDES.map(({ slug, title, description, category }) => ({
    slug, path: `/tips/${slug}`, title, description, category, datePublished: GUIDE_UPDATED,
  })),
];
