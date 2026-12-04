import media from './cinematic-world-media.json';

export type WorldProfile = {
  kind: 'film' | 'stationery' | 'vineyard'; prefix: string; classes: string;
  background: string; background2: string; ink: string; muted: string;
  opening?: string; hero?: string; scroll?: string; film?: string; loop?: string;
  corner?: string; cornerBottom?: string; frame?: string; divider?: string; wreath?: string;
  objects?: string[]; openingStyle?: 'curtain' | 'ticket' | 'scroll' | 'doors';
};
const profiles: Record<string, WorldProfile> = {
  'cloud-garden': { kind: 'film', prefix: 'cloud', classes: 'template-cloud-garden-v1 cloud-garden-invitation', background: '#e8d9d0', background2: '#eddcd2', ink: '#542f3b', muted: '#805e63', objects: ['ribbon', 'petals', 'balloon', 'butterfly', 'dove', 'roses'] },
  'petal-paper': { kind: 'film', prefix: 'petal', classes: 'template-petal-paper-v1 petal-paper-invitation', background: '#d8b8b7', background2: '#eddcd6', ink: '#67454c', muted: '#80616a', objects: ['dove', 'butterfly', 'rose'] },
  'enchanted-sketchbook': { kind: 'film', prefix: 'sketchbook', classes: 'template-enchanted-sketchbook-v1 sketchbook-invitation', background: '#e8e2d1', background2: '#f2ecdd', ink: '#424e36', muted: '#6a705d' },
  'dune-and-moon': { kind: 'film', prefix: 'dune', classes: 'template-dune-and-moon-v1 dune-builder-design', background: '#e7d9c6', background2: '#f6efe3', ink: '#4d4035', muted: '#75634f', objects: ['hanging-roses', 'bronze-lantern', 'rose-sprig', 'silk-bow'] },
  'moonlit-rose': { kind: 'film', prefix: 'moonlit-rose', classes: 'template-moonlit-rose-v1 moonlit-rose-invitation', background: '#362b3c', background2: '#514052', ink: '#4e3345', muted: '#816471' },
  'enchanted-forest': { kind: 'film', prefix: 'forest', classes: 'template-enchanted-forest-v1 enchanted-forest-invitation', background: '#142f2c', background2: '#213e36', ink: '#304735', muted: '#68715a', objects: ['lantern', 'blossoms', 'butterfly', 'fern'] },
  'shadowbox-diorama': { kind: 'stationery', prefix: 'diorama', classes: 'theme-golge-kutusu is-dark is-art motion-soft amb-shimmer head-split ds-cinematic dc-frame dv-stars dg-wash', background: '#0e1a22', background2: '#15303a', ink: '#eef2ea', muted: '#c1c9c5', openingStyle: 'curtain' },
  'premiere-night': { kind: 'stationery', prefix: 'ilk-gosterim', classes: 'theme-ilk-gosterim is-dark is-art motion-cinematic amb-breathe head-split ds-cinematic dc-square dv-stars dg-wash', background: '#1a0f0f', background2: '#2a1616', ink: '#f6ead2', muted: '#c6b8a5', openingStyle: 'ticket' },
  'friendsgiving-table': { kind: 'stationery', prefix: 'friends', classes: 'theme-dostluk-sofrasi is-art motion-playful amb-breathe head-ribbon ds-scrapbook dc-round dv-leaf dg-pattern', background: '#faf2e8', background2: '#f1dfca', ink: '#3d2b1f', muted: '#78685a', openingStyle: 'scroll' },
  'wildflower-harvest': { kind: 'stationery', prefix: 'hasat', classes: 'theme-kir-cicegi-hasadi is-art motion-soft amb-drift head-side ds-scrapbook dc-polaroid dv-stitch dg-flat', background: '#f8efe2', background2: '#efdcc4', ink: '#45321f', muted: '#776553', openingStyle: 'doors' },
  'winter-tale': { kind: 'stationery', prefix: 'winter', classes: 'theme-kis-masali is-dark is-art motion-soft amb-drift head-label ds-storybook dc-scallop dv-wave dg-paper', background: '#0f1b2b', background2: '#16253a', ink: '#eef4f8', muted: '#c1d0da', openingStyle: 'doors' },
  vineyard: { kind: 'vineyard', prefix: 'vineyard', classes: 'world-vineyard', background: '#6e1f2b', background2: '#f4ece0', ink: '#2b1a17', muted: '#756153', openingStyle: 'doors' },
};

/** Artwork paths come only from the checked-in decorative-media inventory. */
export function getCinematicWorld(slug: string) {
  const profile = profiles[slug];
  const assets: Record<string, string> = (media as Record<string, Record<string, string>>)[slug] || {};
  const find = (suffix: string) => Object.entries(assets).find(([source]) => source.endsWith(suffix))?.[1];
  return { ...profile,
    opening: find('/opening.webp') || find('/intro-poster.webp'),
    hero: find('/hero.webp') || find('/hero-film-end.webp') || find(`/${profile.prefix}-hero.webp`),
    scroll: find('/scroll.webp') || find('/background-loop-poster.webp') || find('/paper.webp'),
    film: find('/intro.mp4') || find('/opening.mp4'), loop: find('/hero-loop.mp4') || find('/video/hero.mp4'),
    corner: find(`/${profile.prefix}-corner.webp`) || find('/christmas-corner.webp') || find('/rose-corner.webp'),
    cornerBottom: find(`/${profile.prefix}-cornerbr.webp`), frame: find(`/${profile.prefix}-frame.webp`),
    divider: find(`/${profile.prefix}-divider.webp`), wreath: find(`/${profile.prefix}-wreath.webp`),
    objects: profile.objects?.map(name => find(`/objects/${name}.webp`)).filter((value): value is string => Boolean(value)),
    ornament: find('/date-botanical-frame-v1.webp'), butterfly: find('/butterfly-poster.webp'), butterflyFilm: find('/butterfly-packed.mp4'),
    grapeCrest: find('/grapes.svg'), vineCorner: find('/corner.svg'),
    cardTop: find('/card-top.webp'), cardMiddle: find('/card-middle.webp'), cardBottom: find('/card-bottom.webp'),
  };
}
