export type CanvaView = 'envelope' | 'invitation' | 'story' | 'details' | 'rsvp';
export type CanvaRegionKind = 'scene' | 'story' | 'details' | 'travel' | 'stay' | 'gift' | 'attire' | 'timeline' | 'faq';
export type CanvaLayer = {
    kind: 'image' | 'text' | 'video' | 'countdown' | 'map' | 'rsvp'; x: number; y: number; w: number; h: number; rotate?: number; flipY?: boolean; opacity?: number;
    leadingLines?: number;
    paletteIndex?: number;
    venueRole?: 'ceremony' | 'reception';
    src?: string; poster?: string; maskSrc?: string; photo?: number; binding?: string; text?: string; href?: string;
    photoFrame?: { src: string; x: number; y: number; w: number; h: number };
    content?: { field: string; range?: [number, number] };
    fit?: 'width' | 'box';
    font?: string; fontSize?: number; lineHeight?: number; color?: string; weight?: string;
    fontStyle?: string; align?: string; letterSpacing?: number; textTransform?: string;
    clip?: { x: number; y: number; w: number; h: number; rotate?: number; flipY?: boolean; radius?: string; clipPath?: string };
    motion?: { duration: number; delay: number; keyframes: { opacity?: number; transform?: string; offset?: number }[] };
};
export type CanvaRegion = {
    id: string; width: number; height: number; background: string; kind: CanvaRegionKind;
    anchor?: string;
    optionalField?: 'faq' | 'timeline';
    heading?: string; headingFont?: string; headingColor?: string; bodyFont?: string; bodyColor?: string; layers: CanvaLayer[];
};
export type CanvaScene = {
    version: 1; id: string; entry: CanvaView; fonts: string; continuous?: boolean;
    presentation?: 'reference';
    navigation?: boolean;
    variants: Record<'desktop' | 'mobile', { view: CanvaView; sections: CanvaRegion[] }[]>;
};

export function canvaViewForHash(hash: string, entry: CanvaView): CanvaView {
    const id = hash.replace(/^#/, '');
    if (['story', 'page-story', 'bio', 'gallery', 'video', 'memories'].includes(id)) return 'story';
    if (['details', 'page-details', 'attire', 'gift', 'timeline', 'faq', 'travel', 'stay', 'venue', 'reception-venue', 'entourage', 'guestbook', 'invitation-images'].includes(id)) return 'details';
    if (id === 'rsvp' || id === 'page-rsvp') return 'rsvp';
    if (['invitation', 'home', 'top'].includes(id)) return 'invitation';
    if (id === 'envelope') return 'envelope';
    return entry;
}

function directCanvaTextHref(
    text: string | undefined,
    view: CanvaView,
    options: { continuous?: boolean; hasEnvelope?: boolean; hasStory?: boolean }
): string | undefined {
    const normalized = (text || '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (!normalized) return undefined;
    if (view === 'envelope') {
        if (/click to open|open|you are invited|special invitation/.test(normalized)) return '#invitation';
        return undefined;
    }
    if (/^rsvp$|^will you join us\??$|^join us$/.test(normalized)) return '#rsvp';
    if (/^(our\s*)?story$/.test(normalized) && view !== 'story' && options.hasStory !== false) return '#story';
    if (/^(finer\s*|the\s*)?details$/.test(normalized) && view !== 'details') {
        return options.continuous ? '#details' : '#page-details';
    }
    if (/^envelope$/.test(normalized) && options.hasEnvelope !== false) return '#envelope';
    if (/^(back to invitation|invitation)$/.test(normalized) && view !== 'invitation') return '#invitation';
    if (/^back to invitation$/.test(normalized) && view === 'invitation' && options.hasEnvelope !== false) return '#envelope';
    return undefined;
}

function layerCenter(layer: CanvaLayer) {
    const box = layer.clip || layer;
    return { cx: box.x + box.w / 2, cy: box.y + box.h / 2 };
}

/**
 * Resolves interactive hrefs for every layer in a Canva scene region.
 * Preserves explicit layer.href values and infers missing links for
 * action labels ("RSVP", "Details", "Our Story", "Click to open…",
 * "Back to invitation", and nearby "Click here" callouts).
 */
export function resolveCanvaRegionHrefs(
    region: CanvaRegion,
    view: CanvaView,
    options: { continuous?: boolean; hasEnvelope?: boolean; hasStory?: boolean } = {}
): (string | undefined)[] {
    if (region.kind !== 'scene') return region.layers.map(layer => layer.href);

    const anchors: { href: string; cx: number; cy: number }[] = [];
    const direct = region.layers.map(layer => {
        const href = layer.href || (layer.kind === 'text' ? directCanvaTextHref(layer.text, view, options) : undefined);
        if (href && layer.kind === 'text') {
            anchors.push({ href, ...layerCenter(layer) });
        }
        return href;
    });

    return region.layers.map((layer, index) => {
        if (direct[index]) return direct[index];
        if (layer.kind !== 'text') return undefined;
        const normalized = (layer.text || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!/^click here$/.test(normalized) || anchors.length === 0) return undefined;

        const center = layerCenter(layer);
        let bestHref: string | undefined;
        let bestDist = Infinity;
        for (const anchor of anchors) {
            const dist = Math.hypot(center.cx - anchor.cx, center.cy - anchor.cy);
            if (dist < bestDist) {
                bestDist = dist;
                bestHref = anchor.href;
            }
        }
        return bestDist < 550 ? bestHref : undefined;
    });
}

export type CanvaMotionSpec = NonNullable<CanvaLayer['motion']>;

/**
 * Generates Canva-style entrance choreography (Rise, Drift, Breathe, Photo Reveal)
 * for layers that do not carry explicit exported motion keyframes, while preserving
 * each layer's original rotation transform.
 */
export function resolveCanvaLayerMotion(
    layer: CanvaLayer,
    region: CanvaRegion,
    view: CanvaView,
    index: number
): CanvaMotionSpec | undefined {
    if (layer.motion) return layer.motion;
    if (region.kind !== 'scene') return undefined;
    if (['countdown', 'map', 'rsvp'].includes(layer.kind)) return undefined;

    const opacity = layer.opacity ?? 1;
    const transformed = layer.clip || layer;
    const baseRotate = `${transformed.rotate ? ` rotate(${transformed.rotate}deg)` : ''}${transformed.flipY ? ' scaleY(-1)' : ''}`;
    const box = layer.clip || layer;
    const widthRatio = box.w / Math.max(region.width, 1);
    const heightRatio = box.h / Math.max(region.height, 1);
    const yProgress = Math.max(0, Math.min(1, box.y / Math.max(region.height, 1)));
    const xCenter = (box.x + box.w / 2) / Math.max(region.width, 1);
    const stagger = Math.min(440, Math.round(yProgress * 300 + (index % 5) * 35));

    // Full-bleed paper / stationery backdrop: gentle Canva "Breathe" settle
    if (layer.kind === 'image' && layer.photo === undefined && widthRatio >= 0.68 && heightRatio >= 0.68) {
        return {
            duration: 900,
            delay: 0,
            keyframes: [
                { opacity: opacity * 0.78, transform: `scale(1.022)${baseRotate}` },
                { opacity, transform: `scale(1)${baseRotate}` },
            ],
        };
    }

    // Envelope view: tactile rise & settle
    if (view === 'envelope') {
        return {
            duration: layer.kind === 'text' ? 680 : 820,
            delay: layer.kind === 'text' ? Math.min(360, 120 + stagger) : 40,
            keyframes: [
                { opacity: 0, transform: `translateY(20px) scale(0.97)${baseRotate}` },
                { opacity, transform: `translateY(0px) scale(1)${baseRotate}` },
            ],
        };
    }

    // Couple photos: smooth scale + rise reveal
    if (layer.photo !== undefined) {
        return {
            duration: 820,
            delay: Math.min(320, 80 + Math.round(yProgress * 180)),
            keyframes: [
                { opacity: 0, transform: `translateY(18px) scale(0.94)${baseRotate}` },
                { opacity, transform: `translateY(0px) scale(1)${baseRotate}` },
            ],
        };
    }

    // Typography: crisp editorial Rise
    if (layer.kind === 'text') {
        const isHeroName = ['bride', 'groom', 'names', 'firstNames', 'brideFirst', 'groomFirst', 'groomAmp', 'groomAmpBreak'].includes(layer.binding || '');
        const shiftY = isHeroName ? 22 : 14;
        return {
            duration: isHeroName ? 760 : 620,
            delay: Math.min(420, 60 + stagger),
            keyframes: [
                { opacity: 0, transform: `translateY(${shiftY}px)${baseRotate}` },
                { opacity, transform: `translateY(0px)${baseRotate}` },
            ],
        };
    }

    // Decorative florals, wax seals, stamps, frames: directional Canva "Drift"
    const driftX = xCenter < 0.32 ? -16 : xCenter > 0.68 ? 16 : 0;
    const driftY = driftX === 0 ? 16 : 8;
    return {
        duration: 780,
        delay: Math.min(380, 40 + stagger),
        keyframes: [
            { opacity: 0, transform: `translate(${driftX}px, ${driftY}px) scale(0.97)${baseRotate}` },
            { opacity, transform: `translate(0px, 0px) scale(1)${baseRotate}` },
        ],
    };
}
