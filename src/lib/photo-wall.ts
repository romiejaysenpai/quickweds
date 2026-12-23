export const wallThemes = {
    rose: { name: 'Dusty rose', colors: ['#512c39', '#f1c8b6'] },
    garden: { name: 'Botanical', colors: ['#154a3b', '#b8d59a'] },
    pearl: { name: 'Pearl', colors: ['#f6ebd9', '#95614d'] },
    midnight: { name: 'Starlight', colors: ['#151d43', '#dbba77'] },
    film: { name: '35mm film', colors: ['#222220', '#efad5b'] },
    pop: { name: 'Confetti', colors: ['#f8c3cd', '#84327a'] },
    coast: { name: 'Riviera', colors: ['#e4f4fa', '#205298'] },
    neon: { name: 'Neon', colors: ['#27144a', '#f87ddb'] },
    deco: { name: 'Art deco', colors: ['#162621', '#e4bf75'] },
    lilac: { name: 'Lilac', colors: ['#ebdefb', '#815391'] },
    editorial: { name: 'Editorial', colors: ['#faf8f1', '#20211f'] },
    sunset: { name: 'Sunset', colors: ['#f69669', '#801248'] },
} as const;

export const wallLayouts = {
    spotlight: 'Spotlight',
    cinema: 'Cinema',
    scrapbook: 'Photo stack',
    heart: 'Heart mosaic',
    arch: 'Wedding arch',
    duet: 'Duet',
    grid: 'Photo grid',
    cover: 'Full bleed',
} as const;

export const wallMotions = {
    fade: 'Fade',
    left: 'Scroll left',
    right: 'Scroll right',
    up: 'Scroll up',
    down: 'Scroll down',
} as const;

export const wallFrames = {
    original: 'Original',
    social: 'Instagram print',
    instant: 'Instant print',
    taped: 'Taped paper',
} as const;

export const wallPrompts = {
    none: '',
    table: 'Gather your table for a selfie',
    smiles: 'Catch the biggest smile',
    dance: 'Show us your best dance moves',
    throwback: 'Share a favorite throwback',
    toast: 'Raise a glass to the couple',
} as const;

export type WallTheme = keyof typeof wallThemes | 'website';
export type WallWebsite = {
    name: string;
    motif: string;
    paper: string;
    ink: string;
    accent: string;
    font: string;
    titleFont: string;
    ornament?: string;
};
export type WallLayout = keyof typeof wallLayouts;
export type WallMotion = keyof typeof wallMotions;
export type WallFrameStyle = keyof typeof wallFrames;
export type WallPrompt = keyof typeof wallPrompts;
export type WallDesign = {
    theme: WallTheme; layout: WallLayout; motion: WallMotion; continuous: boolean;
    frame: WallFrameStyle; prompt: WallPrompt; seconds: number;
};
export const defaultWallDesign: WallDesign = {
    theme: 'rose', layout: 'spotlight', motion: 'fade', continuous: false, frame: 'original', prompt: 'none', seconds: 8,
};
export const wallSpeeds = [5, 8, 12] as const;

// Presets leave the current guest challenge in place.
export const wallPresets = [
    { name: 'Rose prints', theme: 'rose', layout: 'scrapbook', motion: 'left' },
    { name: 'Ocean vows', theme: 'coast', layout: 'arch', motion: 'down' },
    { name: 'After party', theme: 'neon', layout: 'grid', motion: 'up' },
    { name: 'Gilded pair', theme: 'deco', layout: 'duet', motion: 'fade' },
    { name: 'In bloom', theme: 'lilac', layout: 'heart', motion: 'right' },
    { name: 'The cover', theme: 'editorial', layout: 'cover', motion: 'left' },
    { name: 'Golden hour', theme: 'sunset', layout: 'spotlight', motion: 'down' },
    { name: 'Greenhouse', theme: 'garden', layout: 'arch', motion: 'fade' },
    { name: 'Star cinema', theme: 'midnight', layout: 'cinema', motion: 'left' },
    { name: 'Photo booth', theme: 'film', layout: 'grid', motion: 'down' },
    { name: 'First dance', theme: 'pearl', layout: 'duet', motion: 'right' },
    { name: 'Love notes', theme: 'pop', layout: 'scrapbook', motion: 'up' },
] as const satisfies readonly (Pick<WallDesign, 'theme' | 'layout' | 'motion'> & { name: string })[];
