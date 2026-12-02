const finish = (name: string) => `/templates/elements/finishes/${name}-v1.webp`;

/** Decorative materials only; content, color choices and layout stay in the builder. */
export const TEMPLATE_FINISH_ASSETS = {
    gildedFrame: { src: finish('frame-gilded'), width: 768, height: 768 },
    decoFrame: { src: finish('frame-deco'), width: 768, height: 768 },
    inkFrame: { src: finish('frame-ink'), width: 768, height: 768 },
    silk: { src: finish('silk-texture'), width: 768, height: 768 },
    linen: { src: finish('linen-texture'), width: 512, height: 512 },
    filmGrain: { src: finish('film-grain'), width: 512, height: 512 },
    stripedCotton: { src: finish('striped-cotton'), width: 512, height: 512 },
    decoPattern: { src: finish('deco-pattern'), width: 512, height: 512 },
    filmPerforations: { src: finish('film-perforations'), width: 640, height: 80 },
    tornEdge: { src: finish('torn-edge'), width: 1200, height: 100 },
    tornSheet: { src: finish('torn-sheet'), width: 768, height: 768 },
    scallopEdge: { src: finish('scallop-edge'), width: 768, height: 80 },
    laceEdge: { src: finish('lace-edge'), width: 768, height: 100 },
    envelopeFlap: { src: finish('envelope-flap'), width: 960, height: 400 },
    grid: { src: finish('architectural-grid'), width: 512, height: 512 },
    stars: { src: '/templates/elements/accents/sparkles-v1.webp', width: 512, height: 512 },
    paper: { src: '/templates/elements/texture-paper-deckle.webp', width: 640, height: 640 },
} as const;
