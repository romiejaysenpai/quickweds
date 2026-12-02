import { DECORATIVE_ACCENT_ASSETS } from '@/lib/decorative-assets';

const heroAsset = (name: string) => `/templates/elements/heroes/${name}-v1.webp`;
const referenceAsset = (name: string) => `/templates/elements/references/${name}-v1.webp`;

/** Canvas ratios keep each ornament in its existing layout before images load. */
export const TEMPLATE_ILLUSTRATIONS = {
    oliveRoses: { src: referenceAsset('olive-roses'), width: 640, height: 420 },
    sageGold: { src: referenceAsset('sage-gold'), width: 640, height: 420 },
    blushCoast: { src: referenceAsset('blush-coast'), width: 640, height: 420 },
    terracottaRoses: { src: referenceAsset('terracotta-roses'), width: 640, height: 420 },
    meadowFlowers: { src: referenceAsset('meadow-flowers'), width: 960, height: 320 },
    autumnDahlias: { src: referenceAsset('autumn-dahlias'), width: 640, height: 420 },
    blueDaisies: { src: referenceAsset('blue-daisies'), width: 640, height: 420 },
    magnolia: { src: referenceAsset('white-magnolia'), width: 640, height: 420 },
    baroqueRoses: { src: referenceAsset('baroque-roses'), width: 640, height: 420 },
    eucalyptus: { src: referenceAsset('sage-eucalyptus'), width: 640, height: 420 },
    forestFerns: { src: referenceAsset('forest-ferns'), width: 640, height: 420 },
    pinkPeonies: { src: referenceAsset('pink-peonies'), width: 640, height: 420 },
    seaGlass: { src: referenceAsset('sea-glass'), width: 640, height: 420 },
    linenLace: { src: referenceAsset('linen-lace'), width: 640, height: 420 },
    navyCompass: { src: '/templates/elements/references/navy-compass-v2.webp', width: 640, height: 520 },
    westernWildflower: { src: '/templates/elements/references/western-wildflower-v2.webp', width: 640, height: 460 },
    champagneSilk: { src: referenceAsset('champagne-silk'), width: 640, height: 420 },
    burgundyRoses: { src: referenceAsset('burgundy-roses'), width: 640, height: 420 },
    bow: { src: heroAsset('silk-bow'), width: 640, height: 280 },
    swallows: { src: heroAsset('swallows'), width: 400, height: 160 },
    pineTreeline: { src: heroAsset('pine-treeline'), width: 1200, height: 180 },
    shell: { src: heroAsset('scallop-shell'), width: 256, height: 256 },
    pearl: { src: heroAsset('single-pearl'), width: 96, height: 96 },
    calla: { src: heroAsset('calla-lily'), width: 300, height: 640 },
    snow: { src: heroAsset('snowflakes'), width: 640, height: 400 },
    lights: { src: heroAsset('string-lights'), width: 900, height: 300 },
    pearlSwag: { src: heroAsset('pearl-swag'), width: 900, height: 300 },
    villa: { src: heroAsset('villa-engraving'), width: 480, height: 260 },
    songbird: { src: heroAsset('songbird-engraving'), width: 480, height: 240 },
    pavilion: { src: heroAsset('pavilion-engraving'), width: 512, height: 380 },
    sun: { src: heroAsset('sun-engraving'), width: 384, height: 384 },
    foliage: { src: DECORATIVE_ACCENT_ASSETS.olive.src, width: 560, height: 400 },
    flowers: { src: DECORATIVE_ACCENT_ASSETS.sakura.src, width: 560, height: 400 },
    sprig: { src: heroAsset('botanical-engraving'), width: 400, height: 160 },
    linework: { src: heroAsset('botanical-engraving'), width: 560, height: 400 },
    floralArch: { src: '/templates/elements/element-meadow-wreath.webp', width: 480, height: 120 },
    arch: { src: DECORATIVE_ACCENT_ASSETS['gold-arch'].src, width: 320, height: 420 },
    stars: { src: DECORATIVE_ACCENT_ASSETS.sparkles.src, width: 400, height: 260 },
} as const;

export type TemplateIllustrationAsset = keyof typeof TEMPLATE_ILLUSTRATIONS;
